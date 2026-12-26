"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { decimalToNumber, logAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { computeCommission, etbToCents, centsToEtb } from "@/lib/commission";
import { getSettlementDate, isSettlementDue, getSettlementPeriod } from "@/lib/ethiopian";
import { prisma } from "@/lib/prisma";
import { HttpError, requireManager } from "@/lib/rbac";

export async function verifyPaymentAction(paymentId: string, action: "VERIFY" | "FLAG") {
  const session = await getSession();
  requireManager(session);

  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw new HttpError(404, "Payment not found");
  if (payment.method !== "TRANSFER") throw new HttpError(400, "Only transfer payments require verification.");

  const status = action === "VERIFY" ? "VERIFIED" : "FLAGGED";
  const updated = await prisma.payment.update({
    where: { id: paymentId },
    data: {
      verificationStatus: status,
      verifiedById: session.id,
      verifiedAt: new Date(),
    },
  });

  await logAudit({
    branchId: updated.branchId,
    actorUserId: session.id,
    action: `PAYMENT.${status}`,
    entityType: "Payment",
    entityId: updated.id,
    summary: `Transfer payment ${status.toLowerCase()} (${updated.amountEtb.toString()} ETB)`,
    beforeJson: { verificationStatus: payment.verificationStatus },
    afterJson: { verificationStatus: status },
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/payments");
  revalidatePath("/dashboard/accountant/payments");
}

interface ProposedData {
  priceEtb: number;
  commissionPct: number;
  therapistId: string;
  serviceId: string;
  notes: string | null;
}

export async function reviewEditRequestAction(requestId: string, action: "APPROVE" | "REJECT") {
  const session = await getSession();
  requireManager(session);

  const result = await prisma.$transaction(async (tx) => {
    const req = await tx.workLogEditRequest.findUnique({ where: { id: requestId } });
    if (!req) throw new HttpError(404, "Edit request not found");
    if (req.status !== "PENDING_MANAGER_APPROVAL") {
      throw new HttpError(400, "Edit request has already been reviewed.");
    }
    const log = await tx.serviceWorkLog.findUnique({ where: { id: req.workLogId } });
    if (!log) throw new HttpError(404, "Work log not found");

    const locked = await tx.payrollRun.findFirst({
      where: {
        branchId: log.branchId,
        ethiopianYear: log.ethiopianYear,
        ethiopianMonth: log.ethiopianMonth,
        status: "LOCKED",
      },
    });
    if (locked) throw new HttpError(400, "Cannot edit a work log in a locked payroll cycle.");

    if (action === "REJECT") {
      const rejected = await tx.workLogEditRequest.update({
        where: { id: requestId },
        data: {
          status: "REJECTED",
          reviewedById: session.id,
          reviewedAt: new Date(),
        },
      });
      return { request: rejected, workLog: log, before: null, after: null };
    }

    const afterData = req.newDataJson as unknown as ProposedData;
    const recomputedCommission = computeCommission(afterData.priceEtb, afterData.commissionPct);
    const before = {
      priceEtb: decimalToNumber(log.priceEtb),
      commissionPct: decimalToNumber(log.commissionPct),
      commissionAmount: decimalToNumber(log.commissionAmount),
      therapistId: log.therapistId,
      serviceId: log.serviceId,
      notes: log.notes,
    };
    const after = { ...afterData, commissionAmount: recomputedCommission };
    const updatedLog = await tx.serviceWorkLog.update({
      where: { id: log.id },
      data: {
        priceEtb: new Prisma.Decimal(after.priceEtb),
        commissionPct: new Prisma.Decimal(after.commissionPct),
        commissionAmount: new Prisma.Decimal(recomputedCommission),
        therapistId: after.therapistId,
        serviceId: after.serviceId,
        notes: after.notes,
      },
    });
    const approved = await tx.workLogEditRequest.update({
      where: { id: requestId },
      data: {
        status: "APPROVED",
        reviewedById: session.id,
        reviewedAt: new Date(),
      },
    });
    return { request: approved, workLog: updatedLog, before, after };
  });

  await logAudit({
    branchId: result.workLog.branchId,
    actorUserId: session.id,
    action: action === "APPROVE" ? "EDIT_REQUEST.APPROVED" : "EDIT_REQUEST.REJECTED",
    entityType: "WorkLogEditRequest",
    entityId: requestId,
    summary: `Work log edit request ${action === "APPROVE" ? "approved and applied" : "rejected"}`,
    beforeJson: (result.before ?? undefined) as any,
    afterJson: (result.after ?? undefined) as any,
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/edit-requests");
  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/worklogs");
  revalidatePath("/dashboard/therapist");
}

export async function runPayrollAction(branchId: string, ethiopianYear: number, ethiopianMonth: number) {
  const session = await getSession();
  requireManager(session);

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) throw new HttpError(404, "Branch not found");

  const now = new Date();
  if (!isSettlementDue(ethiopianYear, ethiopianMonth, now)) {
    throw new HttpError(
      400,
      ethiopianMonth === 13
        ? "Pagume settles on 1 Meskerem of the following Ethiopian year"
        : "Settlement can only be locked on or after the 30th of the Ethiopian month",
    );
  }
  const period = getSettlementPeriod(ethiopianYear, ethiopianMonth);
  const cutoffDate = getSettlementDate(ethiopianYear, ethiopianMonth);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.payrollRun.findUnique({
      where: {
        ethiopianYear_ethiopianMonth_branchId: { ethiopianYear, ethiopianMonth, branchId },
      },
    });
    if (existing?.status === "LOCKED") throw new HttpError(400, "This payroll run is already locked.");

    const logs = await tx.serviceWorkLog.findMany({
      where: { branchId, ethiopianYear, ethiopianMonth },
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
            lockedById: session.id,
            lockedAt: now,
          },
        })
      : await tx.payrollRun.create({
          data: {
            branchId,
            ethiopianYear,
            ethiopianMonth,
            status: "LOCKED",
            cutoffDate,
            totalCommissionEtb: new Prisma.Decimal(totalCommissionEtb),
            totalServices: logs.length,
            lockedById: session.id,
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

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "PAYROLL.LOCK_SETTLEMENT",
    entityType: "PayrollRun",
    entityId: result.run.id,
    summary: `Payroll locked for ${branch.nameEn} ${period.label} (${result.serviceCount} logs, commission ${result.totalCommissionEtb.toFixed(2)} ETB)`,
    afterJson: {
      branchId,
      ethiopianYear,
      ethiopianMonth,
      periodEndEt: period.periodEndEt,
      cutoffDate: cutoffDate.toISOString(),
      totalCommissionEtb: result.totalCommissionEtb,
      serviceCount: result.serviceCount,
    },
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/payroll");
  revalidatePath("/dashboard/therapist");
}
