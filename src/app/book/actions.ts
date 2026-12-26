"use server";

import { createBooking, getSlotsForBranch, type PublicBookingInput } from "@/lib/booking";
import { HttpError } from "@/lib/rbac";

export type Slot = {
  startAt: string;
  endAt: string;
  label: string;
  therapistIds: string[];
};

export type TherapistOption = {
  id: string;
  fullNameEn: string;
  fullNameAm: string;
};

export async function getAvailableSlotsAction(input: {
  branchId: string;
  serviceId: string;
  date: string; // EAT YYYY-MM-DD
  therapistId?: string | null;
}): Promise<
  | { ok: true; slots: Slot[]; therapists: TherapistOption[] }
  | { ok: false; error: string; slots: Slot[]; therapists: TherapistOption[] }
> {
  try {
    if (!input.branchId || !input.serviceId || !input.date) {
      return { ok: true, slots: [], therapists: [] };
    }
    const result = await getSlotsForBranch(input);
    return { ok: true, ...result };
  } catch (error) {
    const message = error instanceof HttpError ? error.message : "Unable to load time slots.";
    return { ok: false, error: message, slots: [], therapists: [] };
  }
}

export async function createPublicBookingAction(
  input: Omit<PublicBookingInput, "source">,
): Promise<
  | { ok: true; booking: { id: string; reference: string; guestName: string; startAt: string; endAt: string } }
  | { ok: false; error: string; code?: string }
> {
  try {
    const booking = await createBooking({ ...input, source: "ONLINE" }, null);
    return {
      ok: true,
      booking: {
        id: booking.id,
        reference: booking.reference,
        guestName: booking.guestName,
        startAt: booking.startAt.toISOString(),
        endAt: booking.endAt.toISOString(),
      },
    };
  } catch (error) {
    if (error instanceof HttpError) {
      return { ok: false, error: error.message, code: error.code };
    }
    console.error("[booking]", error);
    return { ok: false, error: "We could not complete your booking. Please try again." };
  }
}
