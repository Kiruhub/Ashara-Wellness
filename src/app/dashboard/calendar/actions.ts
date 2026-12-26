"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchScope, HttpError, requireAuth, requireManager } from "@/lib/rbac";
import { calendarEventSchema } from "@/lib/validation";

export async function createCalendarEventAction(formData: FormData) {
  const session = await getSession();
  requireAuth(session);

  const raw = {
    userId: (formData.get("userId") as string) || (formData.get("staffUserId") as string) || "",
    branchId: String(formData.get("branchId") ?? ""),
    type: String(formData.get("type") ?? ""),
    title: (formData.get("title") as string) || null,
    notes: (formData.get("notes") as string) || null,
    startAt: String(formData.get("startAt") ?? ""),
    endAt: String(formData.get("endAt") ?? ""),
  };
  const parsed = calendarEventSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid calendar event");
  const data = parsed.data;

  const isManager = session.role === "MANAGER";
  const targetUserId = isManager ? data.userId ?? session.id : session.id;
  if (!isManager && data.userId && data.userId !== session.id) {
    throw new HttpError(403, "You can only create calendar entries for yourself.");
  }
  const branchId = assertBranchScope(session, data.branchId ?? session.branchId ?? "");

  const staff = await prisma.user.findFirst({
    where: { id: targetUserId, branchId, isActive: true },
  });
  if (!staff) throw new HttpError(400, "Staff member must belong to the branch.");

  const startAt = new Date(data.startAt);
  const endAt = new Date(data.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
    throw new HttpError(400, "Invalid start/end time.");
  }

  // Day-off from non-managers awaits manager approval; personal blocks are active immediately.
  const approvalStatus =
    data.type === "DAY_OFF" && !isManager ? "PENDING_APPROVAL" : "APPROVED";

  const event = await prisma.staffCalendarEvent.create({
    data: {
      branchId,
      userId: targetUserId,
      type: data.type,
      approvalStatus,
      title: data.title ?? null,
      notes: data.notes ?? null,
      startAt,
      endAt,
      approvedById: approvalStatus === "APPROVED" ? session.id : null,
      approvedAt: approvalStatus === "APPROVED" ? new Date() : null,
      createdById: session.id,
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "CALENDAR.CREATE",
    entityType: "StaffCalendarEvent",
    entityId: event.id,
    summary: `Calendar event created (${data.type}) for ${staff.fullNameEn}`,
    afterJson: { type: data.type, approvalStatus, startAt: startAt.toISOString(), endAt: endAt.toISOString() },
  });

  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard/therapist");
}

export async function updateCalendarEventStatusAction(eventId: string, status: "APPROVED" | "REJECTED") {
  const session = await getSession();
  requireManager(session);

  const event = await prisma.staffCalendarEvent.findUnique({ where: { id: eventId } });
  if (!event) throw new HttpError(404, "Event not found");

  await prisma.staffCalendarEvent.update({
    where: { id: eventId },
    data: {
      approvalStatus: status,
      approvedById: status === "APPROVED" ? session.id : null,
      approvedAt: status === "APPROVED" ? new Date() : null,
    },
  });
  await logAudit({
    branchId: event.branchId,
    actorUserId: session.id,
    action: "CALENDAR.APPROVAL",
    entityType: "StaffCalendarEvent",
    entityId: eventId,
    summary: `Calendar event ${status.toLowerCase()}`,
    beforeJson: { approvalStatus: event.approvalStatus },
    afterJson: { approvalStatus: status },
  });

  revalidatePath("/dashboard/calendar");
}
