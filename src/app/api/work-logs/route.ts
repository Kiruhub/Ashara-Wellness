import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { decimalToNumber, writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { assertBranchServiceEligible } from "@/lib/availability";
import { computeCommission, groupCommissionByCycle } from "@/lib/commission";
import { getEthiopianCycleAtEat } from "@/lib/ethiopian";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError, type SessionUser } from "@/lib/rbac";
import { workLogCreateSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

function visibleWorkLogWhere(user: SessionUser, branchId?: string) {
  if (user.role === "THERAPIST") return { therapistId: user.id }; // strict own-record isolation
  return {
    ...(branchId ? { branchId } : {}),
    ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
  };
}

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("worklog:read_own");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);
    const year = url.searchParams.get("year");
    const month = url.searchParams.get("month");

    const logs = await prisma.serviceWorkLog.findMany({
      where: {
        ...visibleWorkLogWhere(user, branchId),
        ...(year ? { ethiopianYear: Number(year) } : {}),
        ...(month ? { ethiopianMonth: Number(month) } : {}),
      },
      include: {
        branch: { select: { id: true, code: true, nameEn: true, nameAm: true } },
        service: { select: { id: true, slug: true, nameEn: true, nameAm: true } },
        therapist: { select: { id: true, fullNameEn: true, fullNameAm: true } },
        accountant: { select: { id: true, fullNameEn: true } },
        editRequests: { select: { id: true, status: true, reason: true } },
      },
      orderBy: { completedAt: "desc" },
      take: 300,
    });
    const serialized = logs.map((l) => ({
      ...l,
      priceEtb: decimalToNumber(l.priceEtb),
      commissionPct: decimalToNumber(l.commissionPct),
      commissionAmount: decimalToNumber(l.commissionAmount),
      therapistName: l.therapist.fullNameEn,
    }));
    return NextResponse.json({
      workLogs: serialized,
      cycles: groupCommissionByCycle(serialized),
    });
  });
}

/** ACCOUNTANT / MANAGER only. Approved payroll is never mutated directly. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("worklog:create");
    const input = await parseJson(request, workLogCreateSchema);
    assertBranchAccess(user, input.branchId);

    const [branch, service, therapist] = await Promise.all([
      prisma.branch.findUnique({ where: { id: input.branchId } }),
      prisma.service.findUnique({ where: { id: input.serviceId } }),
      prisma.user.findFirst({
        where: { id: input.therapistId, role: "THERAPIST", isActive: true, branchId: input.branchId },
      }),
    ]);
    if (!branch || !service || !therapist) throw new HttpError(404, "Branch, service or therapist not found");

    const branchService = await prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId: branch.id, serviceId: service.id } },
    });
    assertBranchServiceEligible(branch.code, service.category, branchService?.isApprovedAddOn ?? false);
    const commissionPct = input.commissionPct ?? decimalToNumber(branchService?.commissionPct ?? service.defaultCommissionPct);
    const commissionAmount = computeCommission(input.priceEtb, commissionPct);
    const completedAt = input.completedAt ? new Date(input.completedAt) : new Date();
    const cycle = getEthiopianCycleAtEat(completedAt);

    if (input.bookingId) {
      const booking = await prisma.booking.findUnique({ where: { id: input.bookingId } });
      if (!booking || booking.branchId !== branch.id) throw new HttpError(400, "Booking not found in this branch");
    }
    const locked = await prisma.payrollRun.findFirst({
      where: {
        branchId: branch.id,
        ethiopianYear: cycle.year,
        ethiopianMonth: cycle.month,
        status: "LOCKED",
      },
    });
    if (locked) {
      throw new HttpError(409, `Payroll cycle ${cycle.key} is locked; no new work logs allowed`);
    }

    const workLog = await prisma.serviceWorkLog.create({
      data: {
        bookingId: input.bookingId ?? null,
        branchId: branch.id,
        serviceId: service.id,
        therapistId: therapist.id,
        accountantId: user.id,
        priceEtb: new Prisma.Decimal(input.priceEtb),
        commissionPct: new Prisma.Decimal(commissionPct),
        commissionAmount: new Prisma.Decimal(commissionAmount),
        completedAt,
        ethiopianYear: cycle.year,
        ethiopianMonth: cycle.month,
        notes: input.notes ?? null,
      },
    });

    await writeAuditLog({
      actor: user,
      action: "WORKLOG.CREATE",
      entityType: "ServiceWorkLog",
      entityId: workLog.id,
      branchId: branch.id,
      after: {
        therapistId: therapist.id,
        serviceId: service.id,
        priceEtb: input.priceEtb,
        commissionPct,
        commissionAmount,
        ethiopianCycle: cycle.key,
      },
    });
    return NextResponse.json({ workLog: { ...workLog, commissionAmount } }, { status: 201 });
  });
}
