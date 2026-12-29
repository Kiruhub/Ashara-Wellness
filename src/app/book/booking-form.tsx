"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPublicBookingAction, getAvailableSlotsAction, type Slot } from "./actions";
import { t, type Locale } from "@/lib/i18n";
import { formatETB, formatHourRange } from "@/lib/format";

type BranchOpt = {
  id: string;
  code: "FULL_SPA" | "REFLEXOLOGY_ONLY";
  nameEn: string;
  nameAm: string;
  addressEn: string;
  addressAm: string;
  openHour: number;
  closeHour: number;
};

type BSOpt = {
  id: string;
  branchId: string;
  serviceId: string;
  priceEtb: number;
  durationMinutes: number;
  serviceNameEn: string;
  serviceNameAm: string;
  category: string;
  isApprovedAddOn: boolean;
};

type TherapistOpt = { id: string; fullNameEn: string; fullNameAm: string; branchId: string | null };

type Confirmed = {
  reference: string;
  guestName: string;
  startAt: string;
  endAt: string;
};

export function BookingForm({
  locale,
  branches,
  branchServices,
  therapists,
  initialBranchId,
  initialServiceId,
  todayEAT,
}: {
  locale: Locale;
  branches: BranchOpt[];
  branchServices: BSOpt[];
  therapists: TherapistOpt[];
  initialBranchId: string;
  initialServiceId: string;
  todayEAT: string;
}) {
  const [branchId, setBranchId] = useState(initialBranchId);
  const [serviceId, setServiceId] = useState(initialServiceId);
  const [therapistId, setTherapistId] = useState<string>("");
  const [date, setDate] = useState(todayEAT);
  const [startAt, setStartAt] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const [loadingSlots, startSlotTransition] = useTransition();
  const [submitting, startSubmitTransition] = useTransition();

  const nameOf = (en: string, am: string) => (locale === "am" ? am : en);
  const selectedBranch = branches.find((b) => b.id === branchId);
  const servicesForBranch = useMemo(
    () => branchServices.filter((bs) => bs.branchId === branchId),
    [branchServices, branchId],
  );
  const therapistsForBranch = useMemo(
    () => therapists.filter((th) => th.branchId === branchId),
    [therapists, branchId],
  );
  const selectedService = servicesForBranch.find((bs) => bs.serviceId === serviceId);

  useEffect(() => {
    if (!branchId || !serviceId || !date) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    startSlotTransition(async () => {
      const res = await getAvailableSlotsAction({
        branchId,
        serviceId,
        date,
        therapistId: therapistId || null,
      });
      if (cancelled) return;
      if (res.ok) {
        setSlots(res.slots);
        setSlotError(null);
      } else {
        setSlots([]);
        setSlotError(res.error);
      }
      setStartAt("");
    });
    return () => {
      cancelled = true;
    };
  }, [branchId, serviceId, date, therapistId]);

  function handleBranchChange(next: string) {
    setBranchId(next);
    setServiceId("");
    setTherapistId("");
    setStartAt("");
    setConfirmed(null);
    setFormError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!startAt) {
      setFormError(locale === "am" ? "እባክዎ ሰዓት ይምረጡ።" : "Please select an available time slot.");
      return;
    }
    startSubmitTransition(async () => {
      const res = await createPublicBookingAction({
        branchId,
        serviceId,
        therapistId: therapistId || null,
        startAt,
        guestName,
        guestPhone,
        guestEmail: guestEmail || null,
        notes: notes || null,
      });
      if (res.ok) {
        setConfirmed(res.booking);
        setStartAt("");
        setSlots([]);
        setGuestName("");
        setGuestPhone("");
        setGuestEmail("");
        setNotes("");
      } else {
        setFormError(res.error);
        const refreshed = await getAvailableSlotsAction({
          branchId,
          serviceId,
          date,
          therapistId: therapistId || null,
        });
        if (refreshed.ok) setSlots(refreshed.slots);
      }
    });
  }

  if (confirmed) {
    return (
      <div className="py-8">
        <p className="section-kicker !text-[var(--gold)]">{t("bookingConfirmed", locale)}</p>
        <h2 className="font-display mt-5 text-3xl text-[var(--ink)]">
          {locale === "am" ? "ቀጠሮዎ ተመዝግቧል" : "Your request is in."}
        </h2>
        <p className="ethiopic mt-4 max-w-xl text-sm leading-7 text-[var(--ink-muted)]">
          {t("bookingConfirmedBody", locale)}
        </p>
        <div className="mt-8 border border-[var(--line)] bg-[#fbf9f5] p-6 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-[var(--ink-muted)]">{locale === "am" ? "የማጣቀሻ ቁጥር" : "Reference"}</span>
            <span className="font-semibold text-[var(--ink)]">{confirmed.reference}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[var(--ink-muted)]">{t("fullName", locale)}</span>
            <span className="text-[var(--ink)]">{confirmed.guestName}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[var(--ink-muted)]">{t("date", locale)} / {t("time", locale)}</span>
            <span className="text-[var(--ink)]">
              {new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en-GB", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Addis_Ababa",
              }).format(new Date(confirmed.startAt))} EAT
            </span>
          </div>
        </div>
        <button type="button" className="btn-outline mt-8" onClick={() => setConfirmed(null)}>
          {locale === "am" ? "ሌላ ቀጠሮ ይያዙ" : "Make another booking"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-9">
      {/* 1. Branch first */}
      <section>
        <p className="section-kicker">1 · {t("selectBranch", locale)}</p>
        <div className="mt-4 grid gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2">
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => handleBranchChange(b.id)}
              className={`p-5 text-left transition-colors ${branchId === b.id ? "bg-[#095d40] text-white" : "bg-white text-[var(--ink)] hover:bg-[#f2efe8]"}`}
            >
              <span className={`pill ${branchId === b.id ? "pill-gold" : "pill-gray"}`}>
                {b.code === "FULL_SPA" ? t("fullSpa", locale) : t("reflexologyOnly", locale)}
              </span>
              <p className="font-display mt-3 text-xl">{nameOf(b.nameEn, b.nameAm)}</p>
              <p className={`mt-1 text-xs ${branchId === b.id ? "text-[#dcebe3]" : "text-[var(--ink-muted)]"}`}>
                {nameOf(b.addressEn, b.addressAm)} · {formatHourRange(b.openHour, b.closeHour)}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 2. Service and therapist */}
      <section className="grid gap-6 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="service">2 · {t("selectService", locale)}</label>
          <select
            id="service"
            className="input mt-2"
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setStartAt(""); }}
            required
          >
            <option value="">{t("selectService", locale)}</option>
            {servicesForBranch.map((bs) => (
              <option key={bs.serviceId} value={bs.serviceId}>
                {nameOf(bs.serviceNameEn, bs.serviceNameAm)} — {bs.durationMinutes} {t("minutes", locale)} · {formatETB(bs.priceEtb)}
              </option>
            ))}
          </select>
          {selectedBranch?.code === "REFLEXOLOGY_ONLY" && (
            <p className="mt-2 text-xs text-[var(--ink-muted)]">
              {locale === "am" ? "ይህ ቅርንጫፍ ሪፍሌክሶሎጂና የጸደቁ ተጨማሪዎችን ብቻ ያቀርባል።" : "Reflexology and approved branch add-ons only."}
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="therapist">{t("therapist", locale)}</label>
          <select
            id="therapist"
            className="input mt-2"
            value={therapistId}
            onChange={(e) => { setTherapistId(e.target.value); setStartAt(""); }}
          >
            <option value="">{t("anyTherapist", locale)}</option>
            {therapistsForBranch.map((th) => (
              <option key={th.id} value={th.id}>{nameOf(th.fullNameEn, th.fullNameAm)}</option>
            ))}
          </select>
        </div>
      </section>

      {/* 3. Date and time */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label className="label" htmlFor="date">3 · {t("date", locale)} (EAT)</label>
            <input
              id="date"
              type="date"
              className="input mt-2 w-auto"
              min={todayEAT}
              value={date}
              onChange={(e) => { setDate(e.target.value); setStartAt(""); }}
              required
            />
          </div>
          {selectedService && (
            <p className="text-sm text-[var(--ink-muted)]">
              {selectedService.durationMinutes} {t("minutes", locale)} · {formatETB(selectedService.priceEtb)}
            </p>
          )}
        </div>

        <div className="mt-6">
          <p className="label">{t("time", locale)} (EAT)</p>
          {loadingSlots && <p className="mt-3 text-xs text-[var(--ink-muted)]">{locale === "am" ? "ሰዓቶችን በመፈለግ ላይ..." : "Checking availability..."}</p>}
          {slotError && <div className="notice-error mt-3">{slotError}</div>}
          {!loadingSlots && !slotError && serviceId && slots.length === 0 && (
            <p className="mt-3 text-sm text-[var(--ink-muted)]">{t("noSlots", locale)}</p>
          )}
          {slots.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {slots.map((slot) => (
                <button
                  key={slot.startAt}
                  type="button"
                  onClick={() => setStartAt(slot.startAt)}
                  className={`border px-3 py-3 text-xs font-semibold tracking-wide transition-colors ${startAt === slot.startAt ? "border-[var(--ink)] bg-[var(--ink)] text-[#f8f6f2]" : "border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:border-[var(--gold)]"}`}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Guest details */}
      <section>
        <p className="section-kicker">4 · {t("yourDetails", locale)}</p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="guestName">{t("fullName", locale)}</label>
            <input id="guestName" className="input mt-2" value={guestName} onChange={(e) => setGuestName(e.target.value)} required minLength={2} maxLength={120} />
          </div>
          <div>
            <label className="label" htmlFor="guestPhone">{t("phone", locale)}</label>
            <input id="guestPhone" className="input mt-2" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} required minLength={6} maxLength={40} />
          </div>
          <div>
            <label className="label" htmlFor="guestEmail">{t("email", locale)}</label>
            <input id="guestEmail" type="email" className="input mt-2" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="notes">{t("notes", locale)}</label>
            <input id="notes" className="input mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
          </div>
        </div>
      </section>

      {formError && <div className="notice-error">{formError}</div>}
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submitting || !startAt}>
        {submitting ? (locale === "am" ? "በመመዝገብ ላይ..." : "Submitting...") : t("confirmBooking", locale)}
      </button>
    </form>
  );
}
