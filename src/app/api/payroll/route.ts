import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { decimalToNumber } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { groupCommissionByCycle } from "@/lib/commission";
import {
  getCycleBounds,
  getEthiopianCycleAtEat,
  formatEthiopianCycle,
} from "@/lib/ethiopian";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("payroll:read");
    const url = new URL(request.url);
    const now = new Date();
    const active = getEthiopianCycleAtEat(now);
    const year = Number(url.searchParams.get("year") ?? active.year);
    const month = Number(url.searchParams.get("month") ?? active.month);
    const branchId = url.searchParams.get("branchId") ?? user.branchId ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 13) {
      throw new HttpError(400, "Invalid Ethiopian year/month");
    }

    const logs = await prisma.serviceWorkLog.findMany({
      where: {
        ethiopianYear: year,
        ethiopianMonth: month,
        ...(user.role === "THERAPIST" ? { therapistId: user.id } : {}),
        ...(branchId ? { branchId } : {}),
        ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
      },
      include: {
        therapist: { select: { id: true, fullNameEn: true, fullNameAm: true } },
        branch: { select: { id: true, code: true, nameEn: true, nameAm: true } },
      },
    });
    const bounds = getCycleBounds(year, month);
    const serialized = logs.map((l) => ({
      id: l.id,
      therapistId: l.therapistId,
      therapistName: l.therapist.fullNameEn,
      branchId: l.branchId,
      priceEtb: decimalToNumber(l.priceEtb),
      commissionPct: decimalToNumber(l.commissionPct),
      commissionAmount: decimalToNumber(l.commissionAmount),
      completedAt: l.completedAt,
      ethiopianYear: l.ethiopianYear,
      ethiopianMonth: l.ethiopianMonth,
    }));
    const cycles = groupCommissionByCycle(serialized, now);
    const payrollRuns = await prisma.payrollRun.findMany({
      where: { ethiopianYear: year, ethiopianMonth: month, ...(branchId ? { branchId } : {}) },
      include: { branch: { select: { code: true, nameEn: true } }, lockedBy: { select: { fullNameEn: true } } },
    });

    return NextResponse.json({
      activeCycle: active,
      selectedCycle: {
        year,
        month,
        key: `${year}-${String(month).padStart(2, "0")}`,
        labelEn: formatEthiopianCycle(year, month, "en"),
        labelAm: formatEthiopianCycle(year, month, "am"),
        ...bounds,
        isPagume: month === 13,
      },
      cycles,
      payrollRuns,
      workLogs: serialized,
    });
  });
}
