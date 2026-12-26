"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { assertBranchServiceEligible } from "@/lib/availability";
import { computeCommission } from "@/lib/commission";
import { decimalToNumber } from "@/lib/audit";
import { getEthiopianCycleAtEat } from "@/lib/ethiopian";
import { prisma } from "@/lib/prisma";
import { assertBranchScope, HttpError, requireRole } from "@/lib/rbac";
import { getStorage, makeTransferProofKey, validateTransferProof } from "@/lib/storage";
import { editRequestCreateSchema, paymentCreateSchema, workLogCreateSchema } from "@/lib/validation";

export async function recordWorkLogAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    bookingId: (formData.get("bookingId") as string) || null,
    serviceId: String(formData.get("serviceId") ?? ""),
    therapistId: String(formData.get("therapistId") ?? ""),
    completedAt: (formData.get("completedAt") as string) || null,
    priceEtb: String(formData.get("priceEtb") ?? ""),
    commissionPct: (formData.get("commissionPct") as string) || null,
    notes: (formData.get("notes") as string) || null,
  };
  const parsed = workLogCreateSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid work log data");
  const data = parsed.data;
  const branchId = assertBranchScope(session, data.branchId);

  const [branch, service, therapist, branchService] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId } }),
    prisma.service.findUnique({ where: { id: data.serviceId } }),
    prisma.user.findFirst({
      where: { id: data.therapistId, role: "THERAPIST", isActive: true, branchId },
    }),
    prisma.branchService.findUnique({ where: { branchId_serviceId: { branchId, serviceId: data.serviceId } } }),
  ]);
  if (!branch || !service || !therapist) {
    throw new HttpError(400, "Branch, service, or therapist not found in this branch.");
  }
  if (!branchService?.isAvailable) {
    throw new HttpError(400, "Service is not available at this branch.");
  }
  assertBranchServiceEligible(branch.code, service.category, branchService.isApprovedAddOn);

  const completedAt = data.completedAt ? new Date(data.completedAt) : new Date();
  if (Number.isNaN(completedAt.getTime())) throw new HttpError(400, "Invalid completedAt date");
  const cycle = getEthiopianCycleAtEat(completedAt);

  const locked = await prisma.payrollRun.findFirst({
    where: { branchId, ethiopianYear: cycle.year, ethiopianMonth: cycle.month, status: "LOCKED" },
  });
  if (locked) throw new HttpError(400, "Payroll for this Ethiopian month is locked; no new work logs allowed.");

  if (data.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: data.bookingId } });
    if (!booking || booking.branchId !== branchId) throw new HttpError(400, "Booking not found in this branch.");
  }

  const commissionPct = data.commissionPct ?? decimalToNumber(branchService.commissionPct ?? service.defaultCommissionPct);
  const commissionAmount = computeCommission(data.priceEtb, commissionPct);

  const workLog = await prisma.serviceWorkLog.create({
    data: {
      branchId,
      bookingId: data.bookingId ?? null,
      serviceId: data.serviceId,
      therapistId: data.therapistId,
      accountantId: session.id,
      completedAt,
      ethiopianYear: cycle.year,
      ethiopianMonth: cycle.month,
      priceEtb: new Prisma.Decimal(data.priceEtb),
      commissionPct: new Prisma.Decimal(commissionPct),
      commissionAmount: new Prisma.Decimal(commissionAmount),
      notes: data.notes ?? null,
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "WORKLOG.CREATE",
    entityType: "ServiceWorkLog",
    entityId: workLog.id,
    summary: `Work log recorded for ${therapist.fullNameEn} (${service.nameEn}, ${commissionAmount} ETB commission)`,
    afterJson: { ...raw, commissionPct, commissionAmount, ethiopianCycle: cycle.key },
  });

  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/worklogs");
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/therapist");
}

export async function recordPaymentAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    bookingId: (formData.get("bookingId") as string) || null,
    workLogId: (formData.get("workLogId") as string) || null,
    amountEtb: String(formData.get("amountEtb") ?? ""),
    method: String(formData.get("method") ?? ""),
    reference: (formData.get("reference") as string) || null,
    paidAt: (formData.get("paidAt") as string) || null,
  };
  const branchId = assertBranchScope(session, raw.branchId);
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) throw new HttpError(404, "Branch not found");

  const screenshot = formData.get("screenshot");
  const file = screenshot instanceof File && screenshot.size > 0 ? screenshot : null;
  let screenshotKey: string | null = null;
  let screenshotMime: string | null = null;
  let screenshotSize = 0;

  if (raw.method === "TRANSFER") {
    if (!file) throw new HttpError(400, "A transfer screenshot is required when payment method is TRANSFER.");
    const validated = await validateTransferProof(file);
    const key = makeTransferProofKey(branch.code, validated.extension);
    await getStorage().put(key, validated.buffer, validated.contentType);
    screenshotKey = key;
    screenshotMime = validated.contentType;
    screenshotSize = validated.buffer.length;
  } else if (file) {
    const validated = await validateTransferProof(file);
    const key = makeTransferProofKey(branch.code, validated.extension);
    await getStorage().put(key, validated.buffer, validated.contentType);
    screenshotKey = key;
    screenshotMime = validated.contentType;
    screenshotSize = validated.buffer.length;
  }

  const parsed = paymentCreateSchema.safeParse({
    ...raw,
    screenshotKey,
    paidAt: raw.paidAt || undefined,
  });
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid payment data");
  const data = parsed.data;

  const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) throw new HttpError(400, "Invalid paidAt date");

  if (data.workLogId) {
    const wl = await prisma.serviceWorkLog.findUnique({ where: { id: data.workLogId } });
    if (!wl || wl.branchId !== branchId) throw new HttpError(400, "Work log not found in this branch.");
  }
  if (data.bookingId) {
    const b = await prisma.booking.findUnique({ where: { id: data.bookingId } });
    if (!b || b.branchId !== branchId) throw new HttpError(400, "Booking not found in this branch.");
  }

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        branchId,
        bookingId: data.bookingId ?? null,
        workLogId: data.workLogId ?? null,
        recordedById: session.id,
        amountEtb: new Prisma.Decimal(data.amountEtb),
        method: data.method,
        screenshotKey,
        screenshotMimeType: screenshotMime,
        verificationStatus: data.method === "TRANSFER" ? "UNVERIFIED" : "NOT_APPLICABLE",
        reference: raw.reference,
        paidAt,
      },
    });
    if (screenshotKey) {
      await tx.uploadedProof.create({
        data: {
          key: screenshotKey,
          originalName: (file?.name ?? "transfer-proof").slice(0, 200),
          mimeType: screenshotMime ?? "application/octet-stream",
          sizeBytes: screenshotSize,
          branchId,
          uploadedById: session.id,
          paymentId: created.id,
        },
      });
    }
    return created;
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "PAYMENT.RECORD",
    entityType: "Payment",
    entityId: payment.id,
    summary: `${data.method} payment recorded (${data.amountEtb} ETB)${data.method === "TRANSFER" ? " - awaiting manager verification" : ""}`,
    afterJson: {
      amountEtb: data.amountEtb,
      method: data.method,
      verificationStatus: payment.verificationStatus,
      screenshotKey,
      workLogId: data.workLogId ?? null,
      reference: raw.reference,
    },
  });

  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/payments");
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/payments");
}

export async function submitWorkLogEditRequestAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);

  const workLogId = String(formData.get("workLogId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const proposed = {
    serviceId: String(formData.get("serviceId") ?? ""),
    therapistId: String(formData.get("therapistId") ?? ""),
    completedAt: String(formData.get("completedAt") ?? ""),
    priceEtb: String(formData.get("priceEtb") ?? ""),
    commissionPct: String(formData.get("commissionPct") ?? ""),
    notes: (formData.get("notes") as string) || null,
  };

  const workLog = await prisma.serviceWorkLog.findUnique({
    where: { id: workLogId },
    include: { payrollRun: true },
  });
  if (!workLog) throw new HttpError(404, "Work log not found");
  const branchId = assertBranchScope(session, workLog.branchId);

  if (workLog.payrollRun?.status === "LOCKED") {
    throw new HttpError(400, "Cannot edit a work log that belongs to a locked payroll run.");
  }

  const oldData = {
    serviceId: workLog.serviceId,
    therapistId: workLog.therapistId,
    completedAt: workLog.completedAt.toISOString(),
    priceEtb: decimalToNumber(workLog.priceEtb),
    commissionPct: decimalToNumber(workLog.commissionPct),
    notes: workLog.notes,
  };

  // Only submit fields that actually changed.
  const changes: Record<string, unknown> = {};
  if (proposed.serviceId && proposed.serviceId !== oldData.serviceId) changes.serviceId = proposed.serviceId;
  if (proposed.therapistId && proposed.therapistId !== oldData.therapistId) changes.therapistId = proposed.therapistId;
  if (proposed.priceEtb && Number(proposed.priceEtb) !== oldData.priceEtb) changes.priceEtb = proposed.priceEtb;
  if (proposed.commissionPct && Number(proposed.commissionPct) !== oldData.commissionPct) changes.commissionPct = proposed.commissionPct;
  if ((proposed.notes ?? null) !== (oldData.notes ?? null)) changes.notes = proposed.notes;

  const parsed = editRequestCreateSchema.safeParse({ workLogId, reason, changes });
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid edit request");
  const newData = { ...oldData, ...parsed.data.changes };

  const [therapist, bs] = await Promise.all([
    prisma.user.findFirst({ where: { id: newData.therapistId, role: "THERAPIST", isActive: true, branchId } }),
    prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId, serviceId: newData.serviceId } },
      include: { branch: true, service: true },
    }),
  ]);
  if (!therapist) throw new HttpError(400, "Therapist must belong to the work log branch.");
  if (!bs?.isAvailable) throw new HttpError(400, "Service is not available for this branch.");
  assertBranchServiceEligible(bs.branch.code, bs.service.category, bs.isApprovedAddOn);

  const req = await prisma.workLogEditRequest.create({
    data: {
      workLogId,
      submittedById: session.id,
      reason: parsed.data.reason,
      oldDataJson: oldData as any,
      newDataJson: newData as any,
      status: "PENDING_MANAGER_APPROVAL",
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "EDIT_REQUEST.SUBMIT",
    entityType: "WorkLogEditRequest",
    entityId: req.id,
    summary: `Edit requested for work log ${workLogId}`,
    beforeJson: oldData as any,
    afterJson: newData as any,
    metaJson: { reason: parsed.data.reason },
  });

  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/worklogs");
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/edit-requests");
}
