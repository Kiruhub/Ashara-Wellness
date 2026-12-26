"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireAuth, requireManager, assertBranchScope, HttpError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { calendarEventSchema } from "@/lib/validators";

export async function createCalendarEventAction(formData: FormData) {
  const session = await getSession();
  requireAuth(session);

  const raw = {
    branchId: String(formData.get("branchId") ?? ""),
    staffUserId: String(formData.get("staffUserId") ?? ""),
    type: String(formData.get("type") ?? ""),
    title: String(formData.get("title") ?? ""),
    notes: (formData.get("notes") as string) || null,
    startAt: String(formData.get("startAt") ?? ""),
    endAt: String(formData.get("endAt") ?? ""),
  };
  const parsed = calendarEventSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid calendar event");
  const data = parsed.data;

  // Non-managers can only create for themselves
  if (session.role !== "MANAGER" && data.staffUserId !== session.id) {
    throw new HttpError(403, "You can only create calendar entries for yourself.");
  }
  const branchId = assertBranchScope(session, data.branchId);

  const staff = await prisma.user.findUnique({ where: { id: data.staffUserId } });
  if (!staff || staff.branchId !== branchId) throw new HttpError(400, "Staff member must belong to the branch.");

  const startAt = new Date(data.startAt);
  const endAt = new Date(data.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
    throw new HttpError(400, "Invalid start/end time.");
  }

  // Day-off from non-manager is PENDING (manager approval if required). Personal blocks active immediately.
  const status = data.type === "DAY_OFF" && session.role !== "MANAGER" ? "PENDING" : "ACTIVE";

  const event = await prisma.staffCalendarEvent.create({
    data: {
      branchId,
      staffUserId: data.staffUserId,
      type: data.type,
      status,
      title: data.title,
      notes: data.notes ?? null,
      startAt,
      endAt,
    },
  });

  await logAudit({
    branchId,
    actorUserId: session.id,
    action: "CALENDAR_EVENT_CREATED",
    entityType: "StaffCalendarEvent",
    entityId: event.id,
    summary: `Calendar event created (${data.type}) for ${staff.fullName}`,
    afterJson: { type: data.type, status, startAt: startAt.toISOString(), endAt: endAt.toISOString() } as any,
  });

  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard/therapist");
}

export async function updateCalendarEventStatusAction(eventId: string, status: "APPROVED" | "CANCELLED" | "ACTIVE") {
  const session = await getSession();
  requireManager(session);

  const event = await prisma.staffCalendarEvent.findUnique({ where: { id: eventId } });
  if (!event) throw new HttpError(404, "Event not found");

  await prisma.staffCalendarEvent.update({ where: { id: eventId }, data: { status } });
  await logAudit({
    branchId: event.branchId,
    actorUserId: session.id,
    action: "CALENDAR_EVENT_STATUS_UPDATED",
    entityType: "StaffCalendarEvent",
    entityId: eventId,
    summary: `Calendar event status updated to ${status}`,
    beforeJson: { status: event.status },
    afterJson: { status },
  });

  revalidatePath("/dashboard/calendar");
}