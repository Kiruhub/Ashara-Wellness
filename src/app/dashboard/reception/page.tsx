import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { updateBookingStatusAction, assignBookingTherapistAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ReceptionDashboard() {
  const session = await getSession();
  requireRole(session, ["RECEPTIONIST", "MANAGER"]);
  const branchId = session.role === "MANAGER" ? undefined : session.branchId!;

  const [bookings, therapists] = await Promise.all([
    prisma.booking.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      include: { service: true, therapist: { select: { id: true, fullNameEn: true } }, branch: true },
      orderBy: { startAt: "desc" },
      take: 50,
    }),
    prisma.user.findMany({
      where: { role: "THERAPIST", isActive: true, ...(branchId ? { branchId } : {}) },
      select: { id: true, fullNameEn: true, branchId: true },
      orderBy: { fullNameEn: "asc" },
    }),
  ]);

  const now = new Date();
  const upcoming = bookings.filter((b) => b.startAt >= new Date(now.getTime() - 2 * 60 * 60 * 1000) && !["CANCELLED", "COMPLETED", "NO_SHOW"].includes(b.status));

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Reception</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Bookings & arrivals</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Manage online and walk-in bookings, check guests in, and assign therapists. Assignments are blocked automatically when a therapist has a conflict or day off.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="stat-card"><p className="label">Upcoming / active</p><p className="mt-3 font-display text-3xl">{upcoming.length}</p></div>
        <div className="stat-card"><p className="label">Pending payment</p><p className="mt-3 font-display text-3xl">{bookings.filter(b=>b.status==="PENDING_PAYMENT").length}</p></div>
        <div className="stat-card"><p className="label">Checked in</p><p className="mt-3 font-display text-3xl">{bookings.filter(b=>b.status==="CHECKED_IN").length}</p></div>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-[var(--ink)]">Booking queue</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">Most recent bookings first.</p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Customer</th>
                <th>Service</th>
                <th>Therapist</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap text-sm">
                    <div>{formatDateTime(b.startAt)}</div>
                    <div className="text-xs text-[var(--ink-muted)]">{b.branch.nameEn}</div>
                  </td>
                  <td>
                    <div className="font-medium text-[var(--ink)]">{b.guestName}</div>
                    <div className="text-xs text-[var(--ink-muted)]">{b.guestPhone}</div>
                  </td>
                  <td className="text-sm">{b.service.nameEn}</td>
                  <td className="text-sm">
                    <form action={assignBookingTherapistAction} className="flex items-center gap-2">
                      <input type="hidden" name="bookingId" value={b.id} />
                      <select name="therapistId" className="input !py-2 !text-sm min-w-[180px]" defaultValue={b.therapistId ?? ""}>
                        <option value="">Unassigned</option>
                        {therapists.filter(t => t.branchId === b.branchId).map((t) => (
                          <option key={t.id} value={t.id}>{t.fullNameEn}</option>
                        ))}
                      </select>
                      <button className="border border-[var(--line)] px-3 py-2 text-[0.66rem] font-bold uppercase tracking-[0.08em] hover:bg-[#f5f2ec]">Assign</button>
                    </form>
                  </td>
                  <td>
                    <span className={`pill ${
                      b.status === "CONFIRMED" ? "pill-green" :
                      b.status === "CHECKED_IN" ? "pill-blue" :
                      b.status === "PENDING_PAYMENT" ? "pill-gold" :
                      b.status === "CANCELLED" ? "pill-red" : "pill-gray"
                    }`}>{b.status}</span>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {b.status === "PENDING_PAYMENT" && (
                        <form action={async () => { "use server"; await updateBookingStatusAction(b.id, "CONFIRMED"); }}>
                          <button className="border border-[var(--line)] px-3 py-2 text-[0.66rem] font-bold uppercase tracking-[0.08em] hover:bg-[#f5f2ec]">Confirm</button>
                        </form>
                      )}
                      {(b.status === "PENDING_PAYMENT" || b.status === "CONFIRMED") && (
                        <form action={async () => { "use server"; await updateBookingStatusAction(b.id, "CHECKED_IN"); }}>
                          <button className="border border-[#cfe0d5] bg-[#f2f8f4] px-3 py-2 text-[0.66rem] font-bold uppercase tracking-[0.08em] text-[#24513b]">Check in</button>
                        </form>
                      )}
                      {b.status === "CHECKED_IN" && (
                        <form action={async () => { "use server"; await updateBookingStatusAction(b.id, "COMPLETED"); }}>
                          <button className="border border-[var(--line)] px-3 py-2 text-[0.66rem] font-bold uppercase tracking-[0.08em] hover:bg-[#f5f2ec]">Complete</button>
                        </form>
                      )}
                      {!["CANCELLED","COMPLETED","NO_SHOW"].includes(b.status) && (
                        <form action={async () => { "use server"; await updateBookingStatusAction(b.id, "CANCELLED"); }}>
                          <button className="border border-[#f0d8d4] bg-[#fbf3f2] px-3 py-2 text-[0.66rem] font-bold uppercase tracking-[0.08em] text-[#8d3328]">Cancel</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {bookings.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No bookings found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}