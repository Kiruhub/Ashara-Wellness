import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { assertBranchServiceEligible } from "@/lib/availability";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { branchServiceSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

/** Public catalog: branch-first filtering; REFLEXOLOGY_ONLY never exposes massage/holistic. */
export async function GET(request: Request) {
  return withApiError(async () => {
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId");
    const branch = branchId
      ? await prisma.branch.findUnique({ where: { id: branchId } })
      : null;
    if (branchId && !branch) throw new HttpError(404, "Branch not found");

    const branchServices = await prisma.branchService.findMany({
      where: {
        isAvailable: true,
        ...(branchId ? { branchId } : {}),
        ...(branch ? { service: { isActive: true } } : {}),
      },
      include: { service: true, branch: { select: { id: true, code: true, nameEn: true, nameAm: true } } },
      orderBy: { service: { sortOrder: "asc" } },
    });

    const services = branchServices
      .filter((bs) =>
        branch
          ? bs.service.isActive &&
            (branch.code === "FULL_SPA" ||
              bs.service.category === "REFLEXOLOGY" ||
              bs.isApprovedAddOn)
          : true,
      )
      .map((bs) => ({
        id: bs.service.id,
        slug: bs.service.slug,
        nameEn: bs.service.nameEn,
        nameAm: bs.service.nameAm,
        descriptionEn: bs.service.descriptionEn,
        descriptionAm: bs.service.descriptionAm,
        category: bs.service.category,
        durationMinutes: bs.service.durationMinutes,
        priceEtb: Number(bs.priceEtb.toString()),
        commissionPct: Number(bs.commissionPct.toString()),
        isApprovedAddOn: bs.isApprovedAddOn,
        branchId: bs.branchId,
        branchCode: bs.branch.code,
      }));

    return NextResponse.json({ services });
  });
}

/** MANAGER only: update per-branch price, commission % or availability. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await getSessionUser();
    if (!user || user.role !== "MANAGER") throw new HttpError(403, "Manager role required");
    const input = await parseJson(request, branchServiceSchema);
    const [branch, service] = await Promise.all([
      prisma.branch.findUnique({ where: { id: input.branchId } }),
      prisma.service.findUnique({ where: { id: input.serviceId } }),
    ]);
    if (!branch || !service) throw new HttpError(404, "Branch or service not found");
    assertBranchServiceEligible(branch.code, service.category, input.isApprovedAddOn);

    const before = await prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId: input.branchId, serviceId: input.serviceId } },
    });
    const data = {
      priceEtb: new Prisma.Decimal(input.priceEtb),
      commissionPct: new Prisma.Decimal(input.commissionPct),
      isAvailable: input.isAvailable,
      isApprovedAddOn: input.isApprovedAddOn,
    };
    const after = await prisma.branchService.upsert({
      where: { branchId_serviceId: { branchId: input.branchId, serviceId: input.serviceId } },
      create: { branchId: input.branchId, serviceId: input.serviceId, ...data },
      update: data,
    });
    await writeAuditLog({
      actor: user,
      action: "SERVICE.PRICE_UPDATE",
      entityType: "BranchService",
      entityId: after.id,
      branchId: input.branchId,
      before: before ? {
        priceEtb: before.priceEtb.toString(),
        commissionPct: before.commissionPct.toString(),
        isAvailable: before.isAvailable,
        isApprovedAddOn: before.isApprovedAddOn,
      } : undefined,
      after: {
        priceEtb: after.priceEtb.toString(),
        commissionPct: after.commissionPct.toString(),
        isAvailable: after.isAvailable,
        isApprovedAddOn: after.isApprovedAddOn,
      },
    });
    return NextResponse.json({ branchService: after });
  });
}
