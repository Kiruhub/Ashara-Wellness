"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager, HttpError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { getSettlementPeriod } from "@/lib/ethiopian-calendar";

export async function verifyPaymentAction(paymentId: string, action: "VERIFY" | "FLAG") {
  const session = await getSession();
  requireManager(session);

  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw new HttpError(404, "Payment not found");
  if (payment.method !== "TRANSFER") throw new HttpError(400, "Only transfer payments can be verified");

  const status = action === "VERIFY" ? "VERIFIED" : "FLAGGED";
  const updated = await prisma.payment.update({
    where: { id: paymentId },
    data: {
      verificationStatus: status,
      verifiedAt: new Date(),
      verifiedByUserId: session.id,
    },
  });

  await logAudit({
    branchId: updated.branchId,
    actorUserId: session.id,
    action: action === "VERIFY" ? "PAYMENT_VERIFIED" : "PAYMENT_FLAGGED",
    entityType: "Payment",
    entityId: updated.id,
    summary: `Transfer payment ${status.toLowerCase()} (${updated.amountEtb.toString()} ETB)`,
    beforeJson: { verificationStatus: payment.verificationStatus },
    afterJson: { verificationStatus: status, verifiedByUserId: session.id },
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/payments");
}

export async function reviewEditRequestAction(requestId: string, action: "APPROVE" | "REJECT", reviewNote?: string) {
  const session = await getSession();
  requireManager(session);

  const request = await prisma.workLogEditRequest.findUnique({
    where: { id: requestId },
    include: { workLog: true },
  });
  if (!request) throw new HttpError(404, "Edit request not found");
  if (request.status !== "PENDING_MANAGER_APPROVAL") throw new HttpError(400, "This request has already been reviewed");

  // Prevent edits to locked payroll work logs
  if (request.workLog.payrollRunId) {
    const run = await prisma.payrollRun.findUnique({ where: { id: request.workLog.payrollRunId } });
    if (run?.status === "LOCKED") {
      throw new HttpError(400, "This work log belongs to a locked payroll run and cannot be changed.");
    }
  }

  if (action === "REJECT") {
    await prisma.workLogEditRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        reviewedById: session.id,
        reviewedAt: new Date(),
        reviewNote: reviewNote ?? null,
      },
    });
    await logAudit({
      branchId: request.workLog.branchId,
      actorUserId: session.id,
      action: "WORKLOG_EDIT_REJECTED",
      entityType: "WorkLogEditRequest",
      entityId: request.id,
      summary: `Work log edit request rejected for work log ${request.workLogId}`,
      beforeJson: request.oldDataJson as any,
      afterJson: request.newDataJson as any,
      metaJson: { reason: request.reason, reviewNote: reviewNote ?? null },
    });
    revalidatePath("/dashboard/manager");
    revalidatePath("/dashboard/manager/edit-requests");
    return;
  }

  // APPROVE: apply diff
  const newData = request.newDataJson as any;
  const oldData = request.oldDataJson as any;

  const performedAt = new Date(newData.performedAt);
  if (Number.isNaN(performedAt.getTime())) throw new HttpError(400, "Invalid performedAt in edit request");

  // recompute commission
  const priceEtb = Number(newData.priceEtb);
  const commissionPct = Number(newData.commissionPct);
  const commissionAmount = Number(((priceEtb * commissionPct) / 100).toFixed(2));

  // derive Ethiopian date for the new performedAt
  const { gregorianToEthiopian } = await import("@/lib/ethiopian-calendar");
  const et = gregorianToEthiopian(performedAt);

  await prisma.$transaction(async (tx) => {
    await tx.serviceWorkLog.update({
      where: { id: request.workLogId },
      data: {
        serviceId: newData.serviceId,
        therapistId: newData.therapistId,
        performedAt,
        priceEtb,
        commissionPct,
        commissionAmount,
        notes: newData.notes ?? null,
        ethiopianYear: et.year,
        ethiopianMonth: et.month,
        ethiopianDay: et.day,
      },
    });

    await tx.workLogEditRequest.update({
      where: { id: requestId },
      data: {
        status: "APPROVED",
        reviewedById: session.id,
        reviewedAt: new Date(),
        reviewNote: reviewNote ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        branchId: request.workLog.branchId,
        actorUserId: session.id,
        action: "WORKLOG_EDIT_APPROVED",
        entityType: "ServiceWorkLog",
        entityId: request.workLogId,
        summary: `Work log edit approved and applied (request ${request.id})`,
        beforeJson: oldData,
        afterJson: { ...newData, commissionAmount, ethiopianYear: et.year, ethiopianMonth: et.month, ethiopianDay: et.day },
        metaJson: { reason: request.reason, requestId: request.id, reviewNote: reviewNote ?? null },
      },
    });
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/edit-requests");
  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/worklogs");
}

export async function runPayrollAction(branchId: string, ethiopianYear: number, ethiopianMonth: number) {
  const session = await getSession();
  requireManager(session);

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) throw new HttpError(404, "Branch not found");

  const period = getSettlementPeriod(ethiopianYear, ethiopianMonth);

  // Gather completed logs in this ET month for branch that are not in a locked run.
  const logs = await prisma.serviceWorkLog.findMany({
    where: {
      branchId,
      ethiopianYear,
      ethiopianMonth,
      status: "COMPLETED",
      OR: [
        { payrollRunId: null },
        { payrollRun: { status: "DRAFT" } },
      ],
    },
    select: { id: true, commissionAmount: true, priceEtb: true },
  });

  // Also include logs already attached to an existing DRAFT run for this period (recalc case)
  const existing = await prisma.payrollRun.findUnique({
    where: { branchId_ethiopianYear_ethiopianMonth: { branchId, ethiopianYear, ethiopianMonth } },
  });
  if (existing?.status === "LOCKED") {
    throw new HttpError(400, "This payroll run is already locked.");
  }

  const allLogIds = logs.map((l) => l.id);
  // If recalculating a draft, include its existing logs too
  if (existing) {
    const existingLogs = await prisma.serviceWorkLog.findMany({
      where: { payrollRunId: existing.id },
      select: { id: true },
    });
    for (const l of existingLogs) if (!allLogIds.includes(l.id)) allLogIds.push(l.id);
  }

  const fullLogs = await prisma.serviceWorkLog.findMany({
    where: { id: { in: allLogIds } },
    select: { id: true, commissionAmount: true, priceEtb: true },
  });

  const totalCommission = fullLogs.reduce((s, l) => s + Number(l.commissionAmount), 0);
  const totalRevenue = fullLogs.reduce((s, l) => s + Number(l.priceEtb), 0);

  await prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.upsert({
      where: { branchId_ethiopianYear_ethiopianMonth: { branchId, ethiopianYear, ethiopianMonth } },
      update: {
        label: period.label,
        periodStartEt: period.periodStartEt,
        periodEndEt: period.periodEndEt,
        status: "LOCKED",
        totalCommission,
        totalRevenue,
        lockedAt: new Date(),
        lockedByUserId: session.id,
      },
      create: {
        branchId,
        ethiopianYear,
        ethiopianMonth,
        label: period.label,
        periodStartEt: period.periodStartEt,
        periodEndEt: period.periodEndEt,
        status: "LOCKED",
        totalCommission,
        totalRevenue,
        lockedAt: new Date(),
        lockedByUserId: session.id,
      },
    });

    if (fullLogs.length > 0) {
      await tx.serviceWorkLog.updateMany({
        where: { id: { in: fullLogs.map((l) => l.id) } },
        data: { payrollRunId: run.id },
      });
    }

    await tx.auditLog.create({
      data: {
        branchId,
        actorUserId: session.id,
        action: "PAYROLL_RUN_LOCKED",
        entityType: "PayrollRun",
        entityId: run.id,
        summary: `Payroll locked for ${branch.nameEn} ${period.label} (${fullLogs.length} logs, commission ${totalCommission.toFixed(2)} ETB)`,
        afterJson: {
          branchId,
          ethiopianYear,
          ethiopianMonth,
          periodEndEt: period.periodEndEt,
          totalCommission,
          totalRevenue,
          logCount: fullLogs.length,
        } as any,
      },
    });
  });

  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/payroll");
}