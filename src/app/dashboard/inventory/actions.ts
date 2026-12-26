"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole, assertBranchScope, HttpError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { inventoryItemSchema, inventoryLogSchema } from "@/lib/validators";

export async function createInventoryItemAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["MANAGER"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    nameEn: String(formData.get("nameEn") ?? ""),
    nameAm: (formData.get("nameAm") as string) || null,
    sku: (formData.get("sku") as string) || null,
    type: String(formData.get("type") ?? "CONSUMABLE"),
    unit: String(formData.get("unit") ?? "unit"),
    quantity: String(formData.get("quantity") ?? "0"),
    reorderLevel: String(formData.get("reorderLevel") ?? "0"),
  };
  const parsed = inventoryItemSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid item");

  const item = await prisma.inventoryItem.create({
    data: {
      branchId: parsed.data.branchId,
      nameEn: parsed.data.nameEn,
      nameAm: parsed.data.nameAm ?? null,
      sku: parsed.data.sku ?? null,
      type: parsed.data.type,
      unit: parsed.data.unit,
      quantity: parsed.data.quantity,
      reorderLevel: parsed.data.reorderLevel,
    },
  });

  await logAudit({
    branchId: item.branchId,
    actorUserId: session.id,
    action: "INVENTORY_ITEM_CREATED",
    entityType: "InventoryItem",
    entityId: item.id,
    summary: `Inventory item created: ${item.nameEn}`,
    afterJson: raw as any,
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
  const branchId = assertBranchScope(session, data.branchId);

  const item = await prisma.inventoryItem.findUnique({ where: { id: data.itemId } });
  if (!item || item.branchId !== branchId) throw new HttpError(400, "Item not found in this branch.");

  const qty = Number(data.quantity);
  if (qty <= 0) throw new HttpError(400, "Quantity must be positive");

  const current = Number(item.quantity);
  let next = current;
  switch (data.type) {
    case "RESTOCK":
    case "TRANSFER_IN":
    case "ADJUSTMENT":
      next = current + qty;
      break;
    case "USED_FINISHED":
    case "TRANSFER_OUT":
      next = current - qty;
      break;
  }
  if (next < 0) throw new HttpError(400, "Insufficient stock for this movement.");

  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: next } });
    await tx.inventoryLog.create({
      data: {
        branchId,
        itemId: item.id,
        actorUserId: session.id,
        type: data.type,
        quantity: qty,
        balanceAfter: next,
        note: data.note ?? null,
      },
    });
    await tx.auditLog.create({
      data: {
        branchId,
        actorUserId: session.id,
        action: "INVENTORY_MOVEMENT",
        entityType: "InventoryItem",
        entityId: item.id,
        summary: `${data.type} ${qty} ${item.unit} for ${item.nameEn} (balance ${next})`,
        beforeJson: { quantity: current } as any,
        afterJson: { quantity: next, type: data.type, movementQty: qty } as any,
      },
    });
  });

  revalidatePath("/dashboard/inventory");
}