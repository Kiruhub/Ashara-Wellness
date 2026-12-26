"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchScope, HttpError, requireRole } from "@/lib/rbac";
import { inventoryItemCreateSchema, inventoryLogSchema } from "@/lib/validation";

export async function createInventoryItemAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["MANAGER"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    sku: String(formData.get("sku") ?? ""),
    nameEn: String(formData.get("nameEn") ?? ""),
    nameAm: String(formData.get("nameAm") ?? ""),
    category: String(formData.get("category") ?? "CONSUMABLE"),
    unit: String(formData.get("unit") ?? "pcs"),
    quantityOnHand: String(formData.get("quantityOnHand") ?? "0"),
    reorderLevel: String(formData.get("reorderLevel") ?? "5"),
    unitCostEtb: String(formData.get("unitCostEtb") ?? "0"),
  };
  const parsed = inventoryItemCreateSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid item");

  const item = await prisma.inventoryItem.create({
    data: {
      branchId: parsed.data.branchId,
      sku: parsed.data.sku,
      nameEn: parsed.data.nameEn,
      nameAm: parsed.data.nameAm,
      category: parsed.data.category,
      unit: parsed.data.unit,
      quantityOnHand: parsed.data.quantityOnHand,
      reorderLevel: parsed.data.reorderLevel,
      unitCostEtb: parsed.data.unitCostEtb,
    },
  });

  await logAudit({
    branchId: item.branchId,
    actorUserId: session.id,
    action: "INVENTORY.ITEM_CREATE",
    entityType: "InventoryItem",
    entityId: item.id,
    summary: `Inventory item created: ${item.nameEn}`,
    afterJson: parsed.data,
  });

  revalidatePath("/dashboard/inventory");
}

export async function recordInventoryLogAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["MANAGER", "ACCOUNTANT", "RECEPTIONIST"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    itemId: String(formData.get("itemId") ?? ""),
    type: String(formData.get("type") ?? ""),
    quantity: String(formData.get("quantity") ?? ""),
    note: (formData.get("note") as string) || null,
  };
  const parsed = inventoryLogSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid inventory log");
  const data = parsed.data;
  const branchId = assertBranchScope(session, raw.branchId);

  const item = await prisma.inventoryItem.findUnique({ where: { id: data.itemId } });
  if (!item || item.branchId !== branchId) throw new HttpError(400, "Item not found in this branch.");

  const qty = data.quantity;
  const current = Number(item.quantityOnHand);
  let next = current;
  switch (data.type) {
    case "RESTOCK":
    case "TRANSFER_IN":
      next = current + qty;
      break;
    case "USED_FINISHED":
    case "TRANSFER_OUT":
      next = current - qty;
      break;
  }
  if (next < 0) throw new HttpError(400, "Insufficient stock for this movement.");

  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({ where: { id: item.id }, data: { quantityOnHand: next } });
    await tx.inventoryLog.create({
      data: {
        branchId,
        itemId: item.id,
        recordedById: session.id,
        type: data.type,
        quantity: qty,
        balanceAfter: next,
        bookingId: data.bookingId ?? null,
        note: data.note ?? null,
      },
    });
    await tx.auditLog.create({
      data: {
        branchId,
        actorId: session.id,
        actorRole: session.role,
        action: "INVENTORY.MOVEMENT",
        entityType: "InventoryItem",
        entityId: item.id,
        summary: `${data.type} ${qty} ${item.unit} for ${item.nameEn} (balance ${next})`,
        beforeJson: { quantityOnHand: current },
        afterJson: { quantityOnHand: next, type: data.type, movementQty: qty },
      },
    });
  });

  revalidatePath("/dashboard/inventory");
}
