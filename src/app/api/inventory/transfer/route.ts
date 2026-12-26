import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { stockTransferSchema } from "@/lib/validation";

/** MANAGER only: atomic TRANSFER_OUT + TRANSFER_IN between branches. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("inventory:transfer");
    const input = await parseJson(request, stockTransferSchema);
    if (input.toBranchId === undefined) throw new HttpError(400, "toBranchId is required");
    const [item, toBranch] = await Promise.all([
      prisma.inventoryItem.findUnique({ where: { id: input.itemId } }),
      prisma.branch.findUnique({ where: { id: input.toBranchId } }),
    ]);
    if (!item || !toBranch) throw new HttpError(404, "Item or destination branch not found");
    if (item.branchId === toBranch.id) throw new HttpError(400, "Source and destination branches must differ");
    const counterpart = await prisma.inventoryItem.findUnique({
      where: { branchId_sku: { branchId: toBranch.id, sku: item.sku } },
    });

    const result = await prisma.$transaction(async (tx) => {
      const out = await tx.inventoryItem.updateMany({
        where: { id: item.id, quantityOnHand: { gte: input.quantity } },
        data: { quantityOnHand: { decrement: input.quantity } },
      });
      if (out.count === 0) throw new HttpError(409, "Insufficient stock to transfer", "INSUFFICIENT_STOCK");
      const fromCurrent = await tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
      const inItem =
        counterpart ??
        (await tx.inventoryItem.create({
          data: {
            branchId: toBranch.id,
            sku: item.sku,
            nameEn: item.nameEn,
            nameAm: item.nameAm,
            category: item.category,
            unit: item.unit,
            reorderLevel: item.reorderLevel,
            unitCostEtb: item.unitCostEtb,
            quantityOnHand: 0,
          },
        }));
      const toCurrent = await tx.inventoryItem.update({
        where: { id: inItem.id },
        data: { quantityOnHand: { increment: input.quantity } },
      });
      const outLog = await tx.inventoryLog.create({
        data: {
          itemId: item.id,
          branchId: item.branchId,
          type: "TRANSFER_OUT",
          quantity: input.quantity,
          balanceAfter: fromCurrent.quantityOnHand,
          counterpartyBranchId: toBranch.id,
          recordedById: user.id,
          note: input.note ?? null,
        },
      });
      const inLog = await tx.inventoryLog.create({
        data: {
          itemId: toCurrent.id,
          branchId: toBranch.id,
          type: "TRANSFER_IN",
          quantity: input.quantity,
          balanceAfter: toCurrent.quantityOnHand,
          counterpartyBranchId: item.branchId,
          recordedById: user.id,
          note: input.note ?? null,
        },
      });
      return { outLog, inLog };
    });

    await writeAuditLog({
      actor: user,
      action: "INVENTORY.TRANSFER",
      entityType: "InventoryItem",
      entityId: item.id,
      branchId: item.branchId,
      after: {
        fromBranchId: item.branchId,
        toBranchId: toBranch.id,
        quantity: input.quantity,
        outLogId: result.outLog.id,
        inLogId: result.inLog.id,
        note: input.note ?? null,
      },
    });
    return NextResponse.json({ transfer: result }, { status: 201 });
  });
}
