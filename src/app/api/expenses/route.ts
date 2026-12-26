import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { expenseSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

/** Accountant branch expense / restock expenditure (immutable audit entry). */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("expense:create");
    const input = await parseJson(request, expenseSchema);
    assertBranchAccess(user, input.branchId);

    if (input.inventoryItemId && input.category === "RESTOCK") {
      if (!input.quantity) throw new HttpError(400, "quantity is required for an inventory restock");
      const item = await prisma.inventoryItem.findUnique({ where: { id: input.inventoryItemId } });
      if (!item || item.branchId !== input.branchId) {
        throw new HttpError(404, "Inventory item not found in this branch");
      }
      await prisma.$transaction(async (tx) => {
        const updated = await tx.inventoryItem.update({
          where: { id: item.id },
          data: { quantityOnHand: { increment: input.quantity! } },
        });
        await tx.inventoryLog.create({
          data: {
            itemId: item.id,
            branchId: input.branchId,
            type: "RESTOCK",
            quantity: input.quantity!,
            balanceAfter: updated.quantityOnHand,
            recordedById: user.id,
            note: input.description,
          },
        });
      });
    }

    const audit = await writeAuditLog({
      actor: user,
      action: `EXPENSE.${input.category}`,
      entityType: "Expense",
      branchId: input.branchId,
      after: {
        amountEtb: input.amountEtb,
        category: input.category,
        description: input.description,
        inventoryItemId: input.inventoryItemId ?? null,
        quantity: input.quantity ?? null,
      },
    });
    return NextResponse.json({ expense: audit }, { status: 201 });
  });
}
