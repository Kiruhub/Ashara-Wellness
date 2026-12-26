import { randomBytes } from "node:crypto";
import type { SessionUser } from "./rbac";
import { assertBranchAccess, assertPermission, HttpError } from "./rbac";
import { assertBranchServiceEligible, assertSlotFree, getAvailableSlots } from "./availability";
import { writeAuditLog } from "./audit";
import { utcToEatSlots } from "./ethiopian";
import { prisma } from "./prisma";
import { publicBookingSchema } from "./validation";

export interface PublicBookingInput {
  branchId: string;
  serviceId: string;
  therapistId?: string | null;
  startAt: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  notes?: string | null;
  source?: "ONLINE" | "WALK_IN";
}

export interface SlotOption {
  startAt: string;
  endAt: string;
  label: string;
  therapistIds: string[];
}

function bookingReference(): string {
  return `ASH-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
}

/** Slots displayed to guests or staff with EAT labels. */
export async function getSlotsForBranch(params: {
  branchId: string;
  serviceId: string;
  date: string; // EAT Gregorian YYYY-MM-DD
  therapistId?: string | null;
  now?: Date;
}): Promise<{ slots: SlotOption[]; therapists: Array<{ id: string; fullNameEn: string; fullNameAm: string }> }> {
  const { branchId, serviceId, date, therapistId, now = new Date() } = params;
  const [branch, branchService] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId } }),
    prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId, serviceId } },
      include: { service: true },
    }),
  ]);
  if (!branch || !branchService || !branchService.isAvailable || !branchService.service.isActive) {
    throw new HttpError(404, "Service is not available at this branch");
  }
  assertBranchServiceEligible(branch.code, branchService.service.category, branchService.isApprovedAddOn);

  const [slots, therapists] = await Promise.all([
    getAvailableSlots({
      db: prisma,
      branchId,
      serviceId,
      durationMinutes: branchService.service.durationMinutes,
      openHour: branch.openHour,
      closeHour: branch.closeHour,
      ymd: date,
      therapistId,
      now,
    }),
    prisma.user.findMany({
      where: {
        role: "THERAPIST",
        branchId,
        isActive: true,
        OR: [{ services: { none: {} } }, { services: { some: { id: serviceId } } }],
      },
      select: { id: true, fullNameEn: true, fullNameAm: true },
      orderBy: { fullNameEn: "asc" },
    }),
  ]);

  return {
    slots: slots.map((slot) => {
      const s = utcToEatSlots(new Date(slot.startAt));
      const e = utcToEatSlots(new Date(slot.endAt));
      return { ...slot, label: `${s.hhmm} – ${e.hhmm} EAT` };
    }),
    therapists,
  };
}

/** Shared authoritative booking creation used by both REST and public Server Action. */
export async function createBooking(raw: unknown, actor: SessionUser | null) {
  const input = publicBookingSchema.parse(raw);
  const isStaffBooking = input.source === "WALK_IN";
  if (isStaffBooking) {
    if (!actor) throw new HttpError(401, "Authentication required for walk-in bookings");
    assertPermission(actor, "booking:create");
    assertBranchAccess(actor, input.branchId);
  }

  const [branch, branchService] = await Promise.all([
    prisma.branch.findUnique({ where: { id: input.branchId } }),
    prisma.branchService.findUnique({
      where: { branchId_serviceId: { branchId: input.branchId, serviceId: input.serviceId } },
      include: { service: true },
    }),
  ]);
  if (!branch || !branchService || !branchService.isAvailable || !branchService.service.isActive) {
    throw new HttpError(404, "Service is not available at this branch");
  }
  assertBranchServiceEligible(branch.code, branchService.service.category, branchService.isApprovedAddOn);

  const startAt = new Date(input.startAt);
  if (Number.isNaN(startAt.getTime())) throw new HttpError(400, "Invalid startAt");
  const { ymd } = utcToEatSlots(startAt);
  // Walk-in bypass: reception may book up to 2 hours earlier, online bookings need 1-hour lead time.
  const effectiveNow = isStaffBooking ? new Date(Date.now() - 2 * 3600_000) : new Date();

  const booking = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${branch.id + ":" + ymd}))`;

    let therapistId = input.therapistId ?? null;
    if (!therapistId) {
      const slots = await getAvailableSlots({
        db: tx,
        branchId: branch.id,
        serviceId: branchService.serviceId,
        durationMinutes: branchService.service.durationMinutes,
        openHour: branch.openHour,
        closeHour: branch.closeHour,
        ymd,
        now: effectiveNow,
      });
      const matching = slots.find((s) => s.startAt === startAt.toISOString());
      if (!matching) throw new HttpError(409, "Selected time slot is unavailable", "SLOT_UNAVAILABLE");
      therapistId = matching.therapistIds[0];
    }

    await assertSlotFree(tx, {
      branchId: branch.id,
      serviceId: branchService.serviceId,
      therapistId,
      startAt,
      durationMinutes: branchService.service.durationMinutes,
      now: effectiveNow,
    });

    return tx.booking.create({
      data: {
        reference: bookingReference(),
        branchId: branch.id,
        serviceId: branchService.serviceId,
        therapistId,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        guestEmail: input.guestEmail ?? null,
        notes: input.notes ?? null,
        startAt,
        endAt: new Date(startAt.getTime() + branchService.service.durationMinutes * 60_000),
        source: isStaffBooking ? "WALK_IN" : "ONLINE",
        status: isStaffBooking ? "CHECKED_IN" : "PENDING_PAYMENT",
        createdById: actor?.id ?? null,
      },
      include: {
        branch: { select: { code: true, nameEn: true, nameAm: true } },
        service: { select: { nameEn: true, nameAm: true, durationMinutes: true } },
        therapist: { select: { fullNameEn: true, fullNameAm: true } },
      },
    });
  });

  await writeAuditLog({
    actor,
    action: isStaffBooking ? "BOOKING.WALK_IN_CREATE" : "BOOKING.ONLINE_CREATE",
    entityType: "Booking",
    entityId: booking.id,
    branchId: booking.branchId,
    after: { reference: booking.reference, startAt: booking.startAt.toISOString(), therapistId: booking.therapistId },
  });
  return booking;
}
