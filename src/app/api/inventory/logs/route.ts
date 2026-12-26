import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { inventoryLogSchema } from "@/lib/validation";

/** RESTOCK / USED_FINISHED logging. Cross-branch transfers use /api/inventory/transfer. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const input = await parseJson(request, inventoryLogSchema);
    if (input.type === "TRANSFER_OUT" || input.type === "TRANSFER_IN") {
      throw new HttpError(400, "Use the stock transfer endpoint for cross-branch transfers");
    }
    const permission = input.type === "RESTOCK" ? "inventory:restock" : "inventory:consume";
    const user = await requireApiPermission(permission);
    const item = await prisma.inventoryItem.findUnique({ where: { id: input.itemId } });
    if (!item) throw new HttpError(404, "Inventory item not found");
    assertBranchAccess(user, item.branchId);

    if (input.bookingId) {
      const booking = await prisma.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking || booking.branchId !== item.branchId) {
        throw new HttpError(400, "Booking not found in this branch");
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.inventoryItem.updateMany({
        where:
          input.type === "USED_FINISHED"
            ? { id: item.id, quantityOnHand: { gte: input.quantity } }
            : { id: item.id },
        data: {
          quantityOnHand:
            input.type === "RESTOCK"
              ? { increment: input.quantity }
              : { decrement: input.quantity },
        },
      });
      if (updated.count === 0) {
        throw new HttpError(409, "Insufficient stock on hand", "INSUFFICIENT_STOCK");
      }
      const current = await tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
      const log = await tx.inventoryLog.create({
        data: {
          itemId: item.id,
          branchId: item.branchId,
          type: input.type,
          quantity: input.quantity,
          balanceAfter: current.quantityOnHand,
          bookingId: input.bookingId ?? null,
          recordedById: user.id,
          note: input.note ?? null,
        },
      });
      return { log, balanceAfter: current.quantityOnHand };
    });

    await writeAuditLog({
      actor: user,
      action: `INVENTORY.${input.type}`,
      entityType: "InventoryLog",
      entityId: result.log.id,
      branchId: item.branchId,
      after: { itemId: item.id, quantity: input.quantity, balanceAfter: result.balanceAfter, note: input.note ?? null },
    });
    return NextResponse.json({ log: result.log }, { status: 201 });
  });
}
