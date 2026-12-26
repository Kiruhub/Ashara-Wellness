import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { inventoryItemCreateSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("inventory:read");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? user.branchId ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);

    const [items, logs] = await Promise.all([
      prisma.inventoryItem.findMany({
        where: {
          ...(branchId ? { branchId } : {}),
          ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
        },
        include: { branch: { select: { id: true, code: true, nameEn: true, nameAm: true } } },
        orderBy: [{ category: "asc" }, { nameEn: "asc" }],
      }),
      prisma.inventoryLog.findMany({
        where: {
          ...(branchId ? { branchId } : {}),
          ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
        },
        include: {
          item: { select: { sku: true, nameEn: true, nameAm: true } },
          recordedBy: { select: { fullNameEn: true } },
          booking: { select: { reference: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return NextResponse.json({
      items,
      logs,
      lowStockCount: items.filter((i) => i.quantityOnHand <= i.reorderLevel).length,
    });
  });
}

export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("inventory:restock");
    const input = await parseJson(request, inventoryItemCreateSchema);
    assertBranchAccess(user, input.branchId);
    const item = await prisma.inventoryItem.upsert({
      where: { branchId_sku: { branchId: input.branchId, sku: input.sku } },
      create: {
        branchId: input.branchId,
        sku: input.sku,
        nameEn: input.nameEn,
        nameAm: input.nameAm,
        category: input.category,
        unit: input.unit,
        quantityOnHand: input.quantityOnHand,
        reorderLevel: input.reorderLevel,
        unitCostEtb: new Prisma.Decimal(input.unitCostEtb),
      },
      update: {
        nameEn: input.nameEn,
        nameAm: input.nameAm,
        category: input.category,
        unit: input.unit,
        reorderLevel: input.reorderLevel,
        unitCostEtb: new Prisma.Decimal(input.unitCostEtb),
      },
    });
    await writeAuditLog({
      actor: user,
      action: "INVENTORY.ITEM_UPSERT",
      entityType: "InventoryItem",
      entityId: item.id,
      branchId: item.branchId,
      after: { sku: item.sku, category: item.category, reorderLevel: item.reorderLevel },
    });
    return NextResponse.json({ item }, { status: 201 });
  });
}
