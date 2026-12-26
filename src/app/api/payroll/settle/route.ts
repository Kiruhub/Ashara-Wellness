import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { decimalToNumber, writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { etbToCents, centsToEtb } from "@/lib/commission";
import { getSettlementDate, isSettlementDue } from "@/lib/ethiopian";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { payrollSettleSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

/** MANAGER only. Locks commission payout for one Ethiopian month on its 30th-day cutoff. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("payroll:settle");
    const input = await parseJson(request, payrollSettleSchema);
    const now = new Date();
    if (!isSettlementDue(input.ethiopianYear, input.ethiopianMonth, now)) {
      throw new HttpError(
        409,
        input.ethiopianMonth === 13
          ? "Pagume settles on 1 Meskerem of the following Ethiopian year"
          : "Settlement can only be locked on or after the 30th of the Ethiopian month",
        "SETTLEMENT_NOT_DUE",
      );
    }
    const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
    if (!branch) throw new HttpError(404, "Branch not found");

    const cutoffDate = getSettlementDate(input.ethiopianYear, input.ethiopianMonth);
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.payrollRun.findUnique({
        where: {
          ethiopianYear_ethiopianMonth_branchId: {
            ethiopianYear: input.ethiopianYear,
            ethiopianMonth: input.ethiopianMonth,
            branchId: input.branchId,
          },
        },
      });
      if (existing?.status === "LOCKED") {
        throw new HttpError(409, "Payroll run is already locked", "PAYROLL_ALREADY_LOCKED");
      }
      const logs = await tx.serviceWorkLog.findMany({
        where: {
          branchId: input.branchId,
          ethiopianYear: input.ethiopianYear,
          ethiopianMonth: input.ethiopianMonth,
        },
      });
      const totalCents = logs.reduce((acc, l) => acc + etbToCents(decimalToNumber(l.commissionAmount)), 0);
      const totalCommissionEtb = centsToEtb(totalCents);

      const run = existing
        ? await tx.payrollRun.update({
            where: { id: existing.id },
            data: {
              status: "LOCKED",
              cutoffDate,
              totalCommissionEtb: new Prisma.Decimal(totalCommissionEtb),
              totalServices: logs.length,
              lockedById: user.id,
              lockedAt: now,
            },
          })
        : await tx.payrollRun.create({
            data: {
              ethiopianYear: input.ethiopianYear,
              ethiopianMonth: input.ethiopianMonth,
              branchId: input.branchId,
              status: "LOCKED",
              cutoffDate,
              totalCommissionEtb: new Prisma.Decimal(totalCommissionEtb),
              totalServices: logs.length,
              lockedById: user.id,
              lockedAt: now,
            },
          });

      if (logs.length > 0) {
        await tx.serviceWorkLog.updateMany({
          where: { id: { in: logs.map((l) => l.id) } },
          data: { payrollRunId: run.id },
        });
      }
      return { run, totalCommissionEtb, serviceCount: logs.length };
    });

    await writeAuditLog({
      actor: user,
      action: "PAYROLL.LOCK_SETTLEMENT",
      entityType: "PayrollRun",
      entityId: result.run.id,
      branchId: input.branchId,
      after: {
        ethiopianCycle: `${input.ethiopianYear}-${String(input.ethiopianMonth).padStart(2, "0")}`,
        cutoffDate: cutoffDate.toISOString(),
        totalCommissionEtb: result.totalCommissionEtb,
        serviceCount: result.serviceCount,
      },
    });
    return NextResponse.json({ payrollRun: result.run });
  });
}
