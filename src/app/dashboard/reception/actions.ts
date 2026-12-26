"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchScope, HttpError, requireRole } from "@/lib/rbac";

type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

export async function updateBookingStatusAction(bookingId: string, status: BookingStatus) {
  const session = await getSession();
  requireRole(session, ["RECEPTIONIST", "MANAGER", "ACCOUNTANT"]);

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new HttpError(404, "Booking not found");
  assertBranchScope(session, booking.branchId);

  await prisma.booking.update({ where: { id: bookingId }, data: { status } });
  await logAudit({
    branchId: booking.branchId,
    actorUserId: session.id,
    action: "BOOKING.STATUS_UPDATE",
    entityType: "Booking",
    entityId: bookingId,
    summary: `Booking status changed to ${status}`,
    beforeJson: { status: booking.status },
    afterJson: { status },
  });

  revalidatePath("/dashboard/reception");
  revalidatePath("/dashboard/reception/bookings");
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/manager/bookings");
}

export async function assignBookingTherapistAction(formData: FormData) {
  const session = await getSession();
  requireRole(session, ["RECEPTIONIST", "MANAGER", "ACCOUNTANT"]);

  const bookingId = String(formData.get("bookingId") ?? "");
  const therapistId = String(formData.get("therapistId") ?? "");

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new HttpError(404, "Booking not found");
  assertBranchScope(session, booking.branchId);

  if (!therapistId) {
    await prisma.booking.update({ where: { id: bookingId }, data: { therapistId: null } });
    await logAudit({
      branchId: booking.branchId,
      actorUserId: session.id,
      action: "BOOKING.THERAPIST_UNASSIGNED",
      entityType: "Booking",
      entityId: bookingId,
      summary: "Booking therapist unassigned",
      beforeJson: { therapistId: booking.therapistId },
      afterJson: { therapistId: null },
    });
    revalidatePath("/dashboard/reception");
    revalidatePath("/dashboard/reception/bookings");
    return;
  }

  const therapist = await prisma.user.findFirst({
    where: { id: therapistId, role: "THERAPIST", branchId: booking.branchId, isActive: true },
  });
  if (!therapist) throw new HttpError(400, "Therapist must be an active therapist in this branch.");

  const [conflicts, blocks] = await Promise.all([
    prisma.booking.findMany({
      where: {
        id: { not: bookingId },
        branchId: booking.branchId,
        therapistId,
        status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] },
        startAt: { lt: booking.endAt },
        endAt: { gt: booking.startAt },
      },
      select: { id: true },
    }),
    prisma.staffCalendarEvent.findMany({
      where: {
        userId: therapistId,
        approvalStatus: { in: ["APPROVED", "PENDING_APPROVAL"] },
        startAt: { lt: booking.endAt },
        endAt: { gt: booking.startAt },
      },
      select: { id: true, type: true },
    }),
  ]);

  if (conflicts.length > 0) throw new HttpError(400, "Cannot assign therapist: booking time conflicts with another booking.");
  if (blocks.length > 0) throw new HttpError(400, "Cannot assign therapist: therapist has a day off or personal block at this time.");

  await prisma.booking.update({ where: { id: bookingId }, data: { therapistId } });
  await logAudit({
    branchId: booking.branchId,
    actorUserId: session.id,
    action: "BOOKING.THERAPIST_ASSIGNED",
    entityType: "Booking",
    entityId: bookingId,
    summary: `Therapist assigned to booking (${therapist.fullNameEn})`,
    beforeJson: { therapistId: booking.therapistId },
    afterJson: { therapistId },
  });

  revalidatePath("/dashboard/reception");
  revalidatePath("/dashboard/reception/bookings");
  revalidatePath("/dashboard/manager");
}
