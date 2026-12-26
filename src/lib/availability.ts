import type { BranchCode, Prisma, PrismaClient, ServiceCategory } from "@prisma/client";
import { eatSlotToUtc, utcToEatSlots } from "./ethiopian";
import { HttpError } from "./rbac";

export interface Slot {
  startAt: string; // ISO UTC
  endAt: string; // ISO UTC
  label: string; // EAT HH:MM
  therapistIds: string[];
}

const ACTIVE_BOOKING_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "COMPLETED"];

/** Strict branch service policy enforced on both public reads and staff writes. */
export function assertBranchServiceEligible(
  branchCode: BranchCode,
  category: ServiceCategory,
  isApprovedAddOn: boolean,
): void {
  if (branchCode === "REFLEXOLOGY_ONLY" && category !== "REFLEXOLOGY" && !isApprovedAddOn) {
    throw new HttpError(
      400,
      "Reflexology-only branch offers strictly reflexology services and approved branch add-ons",
      "BRANCH_SERVICE_NOT_ALLOWED",
    );
  }
}

export function generateEatSlots(
  ymd: string,
  durationMinutes: number,
  openHour: number,
  closeHour: number,
  now = new Date(),
): Array<{ start: Date; end: Date; label: string }> {
  const slots: Array<{ start: Date; end: Date; label: string }> = [];
  const minStart = now.getTime() + 60 * 60 * 1000; // 1-hour lead time
  for (let minutes = openHour * 60; minutes + durationMinutes <= closeHour * 60; minutes += 30) {
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    const label = `${hh}:${mm}`;
    const start = eatSlotToUtc(ymd, label);
    if (start.getTime() < minStart) continue;
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    slots.push({ start, end, label });
  }
  return slots;
}

type DbLike = Prisma.TransactionClient | PrismaClient;

export interface ConflictCheckParams {
  db: DbLike;
  branchId: string;
  serviceId: string;
  durationMinutes: number;
  openHour: number;
  closeHour: number;
  ymd: string; // EAT Gregorian date YYYY-MM-DD
  therapistId?: string | null;
  now?: Date;
}

/**
 * Returns available slots with eligible, conflict-free therapist IDs for a branch/date.
 * Hides slots overlapping approved DAY_OFF / PERSONAL_BOOKING events or active bookings.
 */
export async function getAvailableSlots(params: ConflictCheckParams): Promise<Slot[]> {
  const {
    db,
    branchId,
    serviceId,
    durationMinutes,
    openHour,
    closeHour,
    ymd,
    therapistId,
    now = new Date(),
  } = params;

  const candidates = generateEatSlots(ymd, durationMinutes, openHour, closeHour, now);
  if (candidates.length === 0) return [];

  const windowStart = candidates[0].start;
  const windowEnd = candidates[candidates.length - 1].end;

  const [branch, eligibleTherapists, bookings, events] = await Promise.all([
    db.branch.findUnique({ where: { id: branchId }, select: { code: true } }),
    db.user.findMany({
      where: {
        role: "THERAPIST",
        branchId,
        isActive: true,
        ...(therapistId ? { id: therapistId } : {}),
        OR: [{ services: { none: {} } }, { services: { some: { id: serviceId } } }],
      },
      select: { id: true },
    }),
    db.booking.findMany({
      where: {
        status: { in: ACTIVE_BOOKING_STATUSES },
        startAt: { lt: windowEnd },
        endAt: { gt: windowStart },
        OR: [{ branchId }, ...(therapistId ? [{ therapistId }] : [])],
      },
      select: { startAt: true, endAt: true, therapistId: true },
    }),
    db.staffCalendarEvent.findMany({
      where: {
        approvalStatus: "APPROVED",
        type: { in: ["DAY_OFF", "PERSONAL_BOOKING"] },
        branchId,
        startAt: { lt: windowEnd },
        endAt: { gt: windowStart },
        ...(therapistId ? { userId: therapistId } : {}),
      },
      select: { userId: true, startAt: true, endAt: true },
    }),
  ]);

  if (!branch) throw new HttpError(404, "Branch not found");
  const eligibleIds = new Set(eligibleTherapists.map((t) => t.id));

  return candidates
    .map((slot): Slot | null => {
      const freeTherapists = [...eligibleIds].filter((id) => {
        const bookingConflict = bookings.some(
          (b) =>
            b.therapistId === id &&
            b.startAt < slot.end &&
            b.endAt > slot.start,
        );
        const eventConflict = events.some(
          (e) =>
            e.userId === id &&
            e.startAt < slot.end &&
            e.endAt > slot.start,
        );
        return !bookingConflict && !eventConflict;
      });
      // An unassigned active booking at this branch blocks the slot for everyone.
      const unassignedConflict = bookings.some(
        (b) => !b.therapistId && b.startAt < slot.end && b.endAt > slot.start,
      );
      if (unassignedConflict || freeTherapists.length === 0) return null;
      return {
        startAt: slot.start.toISOString(),
        endAt: slot.end.toISOString(),
        label: slot.label,
        therapistIds: freeTherapists,
      };
    })
    .filter((slot): slot is Slot => slot !== null);
}

/** Authoritative conflict check used inside a transaction before persisting a booking. */
export async function assertSlotFree(
  tx: DbLike,
  params: {
    branchId: string;
    serviceId: string;
    therapistId: string;
    startAt: Date;
    durationMinutes: number;
    now?: Date;
  },
): Promise<void> {
  const { branchId, serviceId, therapistId, startAt, durationMinutes, now = new Date() } = params;
  const endAt = new Date(startAt.getTime() + durationMinutes * 60_000);
  const { ymd, hhmm } = utcToEatSlots(startAt);
  const hhmmMin = startAt.getUTCHours() * 60 + startAt.getUTCMinutes();
  if (hhmmMin % 30 !== 0) throw new HttpError(400, "Slots start on 30-minute boundaries");
  const branch = await tx.branch.findUnique({ where: { id: branchId } });
  if (!branch) throw new HttpError(404, "Branch not found");

  const valid = generateEatSlots(ymd, durationMinutes, branch.openHour, branch.closeHour, now);
  if (!valid.some((s) => s.start.getTime() === startAt.getTime())) {
    throw new HttpError(400, `Requested ${hhmm} EAT slot is outside branch hours or lead time`);
  }

  const therapist = await tx.user.findFirst({
    where: { id: therapistId, role: "THERAPIST", branchId, isActive: true },
    include: { services: { select: { id: true } } },
  });
  if (!therapist) throw new HttpError(400, "Therapist is not active at this branch");
  if (therapist.services.length > 0 && !therapist.services.some((s) => s.id === serviceId)) {
    throw new HttpError(400, "Therapist is not qualified for this service");
  }

  const [bookingConflict, eventConflict] = await Promise.all([
    tx.booking.count({
      where: {
        status: { in: ACTIVE_BOOKING_STATUSES },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        OR: [{ therapistId }, { therapistId: null, branchId }],
      },
    }),
    tx.staffCalendarEvent.count({
      where: {
        userId: therapistId,
        approvalStatus: "APPROVED",
        type: { in: ["DAY_OFF", "PERSONAL_BOOKING"] },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
    }),
  ]);
  if (bookingConflict > 0 || eventConflict > 0) {
    throw new HttpError(409, "Time slot conflicts with a booking, day off, or personal block", "SLOT_CONFLICT");
  }
}
