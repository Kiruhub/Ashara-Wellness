"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole, assertBranchScope, HttpError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { workLogSchema, paymentSchema, workLogEditRequestSchema } from "@/lib/validators";
import { gregorianToEthiopian } from "@/lib/ethiopian-calendar";
import { getStorage, isAllowedScreenshot } from "@/lib/storage";

export async function recordWorkLogAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    bookingId: (formData.get("bookingId") as string) || null,
    serviceId: String(formData.get("serviceId") ?? ""),
    therapistId: String(formData.get("therapistId") ?? ""),
    performedAt: String(formData.get("performedAt") ?? ""),
    priceEtb: String(formData.get("priceEtb") ?? ""),
    commissionPct: String(formData.get("commissionPct") ?? ""),
    notes: (formData.get("notes") as string) || null,
  };
  const parsed = workLogSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid work log data");

  const data = parsed.data;
  const branchId = assertBranchScope(session, data.branchId);

  // Ensure therapist belongs to branch and is a therapist
  const therapist = await prisma.user.findUnique({ where: { id: data.therapistId } });
  if (!therapist || therapist.role !== "THERAPIST" || therapist.branchId !== branchId) {
    throw new HttpError(400, "Therapist must belong to the selected branch.");
  }

  // Ensure service is available at branch (and branch type rule)
  const bs = await prisma.branchService.findUnique({
    where: { branchId_serviceId: { branchId, serviceId: data.serviceId } },
    include: { branch: true, service: true },
  });
  if (!bs || !bs.isActive) throw new HttpError(400, "Service is not available for this branch.");
  if (bs.branch.type === "REFLEXOLOGY_ONLY" && !bs.service.isReflexology) {
    throw new HttpError(400, "Reflexology-only branch cannot record non-reflexology services.");
  }

  const performedAt = new Date(data.performedAt);
  if (Number.isNaN(performedAt.getTime())) throw new HttpError(400, "Invalid performedAt date");

  const commissionAmount = Number(((data.priceEtb * data.commissionPct) / 100).toFixed(2));
  const et = gregorianToEthiopian(performedAt);

  const workLog = await prisma.serviceWorkLog.create({
    data: {
      branchId,
      bookingId: data.bookingId || null,
      serviceId: data.serviceId,
      therapistId: data.therapistId,
      recordedByUserId: session.id,
      performedAt,
      ethiopianYear: et.year,
      ethiopianMonth: et.month,
      ethiopianDay: et.day,
      priceEtb: data.priceEtb,
      commissionPct: data.commissionPct,
      commissionAmount,
      status: "COMPLETED",
      notes: data.notes ?? null,
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "WORKLOG_CREATED",
    entityType: "ServiceWorkLog",
    entityId: workLog.id,
    summary: `Work log recorded for therapist ${therapist.fullName} (${bs.service.nameEn}, ${commissionAmount} ETB commission)`,
    afterJson: {
      ...raw,
      commissionAmount,
      ethiopianYear: et.year,
      ethiopianMonth: et.month,
      ethiopianDay: et.day,
    } as any,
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
    notes: (formData.get("notes") as string) || null,
    paidAt: (formData.get("paidAt") as string) || null,
  };

  const parsed = paymentSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid payment data");
  const data = parsed.data;
  const branchId = assertBranchScope(session, data.branchId);

  const screenshot = formData.get("screenshot");
  const file = screenshot instanceof File && screenshot.size > 0 ? screenshot : null;

  if (data.method === "TRANSFER") {
    if (!file) throw new HttpError(400, "A transfer screenshot is required when payment method is TRANSFER.");
    if (!isAllowedScreenshot(file.type)) {
      throw new HttpError(400, "Screenshot must be an image (JPG/PNG/WebP/GIF) or PDF.");
    }
    if (file.size > 10 * 1024 * 1024) throw new HttpError(400, "Screenshot file is too large (max 10MB).");
  }

  let screenshotPath: string | null = null;
  let screenshotMime: string | null = null;
  if (file) {
    const storage = getStorage();
    const stored = await storage.put(file, `payments/${branchId}`);
    screenshotPath = stored.path;
    screenshotMime = stored.mime;
  }

  const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) throw new HttpError(400, "Invalid paidAt date");

  // Optional: validate workLog belongs to branch
  if (data.workLogId) {
    const wl = await prisma.serviceWorkLog.findUnique({ where: { id: data.workLogId } });
    if (!wl || wl.branchId !== branchId) throw new HttpError(400, "Work log not found in this branch.");
  }

  const payment = await prisma.payment.create({
    data: {
      branchId,
      bookingId: data.bookingId || null,
      workLogId: data.workLogId || null,
      recordedByUserId: session.id,
      amountEtb: data.amountEtb,
      method: data.method,
      verificationStatus: data.method === "TRANSFER" ? "UNVERIFIED" : "NOT_APPLICABLE",
      screenshotPath,
      screenshotMime,
      reference: data.reference ?? null,
      notes: data.notes ?? null,
      paidAt,
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "PAYMENT_RECORDED",
    entityType: "Payment",
    entityId: payment.id,
    summary: `${data.method} payment recorded (${data.amountEtb} ETB)${data.method === "TRANSFER" ? " - awaiting verification" : ""}`,
    afterJson: {
      amountEtb: data.amountEtb,
      method: data.method,
      verificationStatus: payment.verificationStatus,
      screenshotPath,
      workLogId: data.workLogId ?? null,
    } as any,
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
  const newData = {
    serviceId: String(formData.get("serviceId") ?? ""),
    therapistId: String(formData.get("therapistId") ?? ""),
    performedAt: String(formData.get("performedAt") ?? ""),
    priceEtb: String(formData.get("priceEtb") ?? ""),
    commissionPct: String(formData.get("commissionPct") ?? ""),
    notes: (formData.get("notes") as string) || null,
  };

  const parsed = workLogEditRequestSchema.safeParse({ workLogId, reason, newData });
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid edit request");

  const workLog = await prisma.serviceWorkLog.findUnique({
    where: { id: workLogId },
    include: { payrollRun: true },
  });
  if (!workLog) throw new HttpError(404, "Work log not found");
  assertBranchScope(session, workLog.branchId);

  if (workLog.payrollRun?.status === "LOCKED") {
    throw new HttpError(400, "Cannot edit a work log that belongs to a locked payroll run.");
  }

  // Validate new therapist/service belong to branch
  const [therapist, bs] = await Promise.all([
    prisma.user.findUnique({ where: { id: newData.therapistId } }),
    prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId: workLog.branchId, serviceId: newData.serviceId } },
      include: { branch: true, service: true },
    }),
  ]);
  if (!therapist || therapist.role !== "THERAPIST" || therapist.branchId !== workLog.branchId) {
    throw new HttpError(400, "Therapist must belong to the work log branch.");
  }
  if (!bs || !bs.isActive) throw new HttpError(400, "Service is not available for this branch.");
  if (bs.branch.type === "REFLEXOLOGY_ONLY" && !bs.service.isReflexology) {
    throw new HttpError(400, "Reflexology-only branch cannot use non-reflexology services.");
  }

  const oldData = {
    serviceId: workLog.serviceId,
    therapistId: workLog.therapistId,
    performedAt: workLog.performedAt.toISOString(),
    priceEtb: Number(workLog.priceEtb),
    commissionPct: Number(workLog.commissionPct),
    notes: workLog.notes,
  };

  const req = await prisma.workLogEditRequest.create({
    data: {
      workLogId,
      requestedById: session.id,
      reason: parsed.data.reason,
      oldDataJson: oldData as any,
      newDataJson: parsed.data.newData as any,
      status: "PENDING_MANAGER_APPROVAL",
    },
  });

  await logAudit({
    branchId: workLog.branchId,
    actorUserId: session.id,
    action: "WORKLOG_EDIT_REQUESTED",
    entityType: "WorkLogEditRequest",
    entityId: req.id,
    summary: `Edit requested for work log ${workLogId}`,
    beforeJson: oldData as any,
    afterJson: parsed.data.newData as any,
    metaJson: { reason: parsed.data.reason },
  });

  revalidatePath("/dashboard/accountant");
  revalidatePath("/dashboard/accountant/worklogs");
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/edit-requests");
}