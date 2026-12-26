import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { gregorianToEthiopian, ethiopianMonthLabel, getSettlementPeriod } from "@/lib/ethiopian-calendar";

export const dynamic = "force-dynamic";

export default async function TherapistDashboard() {
  const session = await getSession();
  requireRole(session, ["THERAPIST", "MANAGER"]);

  // Managers can view but this page is designed for therapist; for manager just show their own if any (none) - but better show message.
  const therapistId = session.id;
  const now = new Date();
  const et = gregorianToEthiopian(now);
  const period = getSettlementPeriod(et.year, et.month);

  const [logs, monthAgg, upcomingBookings, calendarEvents] = await Promise.all([
    prisma.serviceWorkLog.findMany({
      where: { therapistId, status: "COMPLETED" },
      include: { service: true, branch: true },
      orderBy: { performedAt: "desc" },
      take: 50,
    }),
    prisma.serviceWorkLog.aggregate({
      where: { therapistId, status: "COMPLETED", ethiopianYear: et.year, ethiopianMonth: et.month },
      _sum: { commissionAmount: true, priceEtb: true },
      _count: true,
    }),
    prisma.booking.findMany({
      where: {
        therapistId,
        startAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
      },
      include: { service: true, branch: true },
      orderBy: { startAt: "asc" },
      take: 20,
    }),
    prisma.staffCalendarEvent.findMany({
      where: { staffUserId: therapistId, endAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
      orderBy: { startAt: "asc" },
      take: 30,
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Therapist portal</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">My work & earnings</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Read-only view. {ethiopianMonthLabel(et.month, "en")} {et.year} (ET) · Settlement cutoff: {period.periodEndEt}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="stat-card">
          <p className="label">Estimated commission (this ET month)</p>
          <p className="mt-3 font-display text-3xl text-[var(--moss)]">{formatETB(monthAgg._sum.commissionAmount?.toString() ?? 0)}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">From {monthAgg._count} completed work logs · not final until payroll is locked.</p>
        </div>
        <div className="stat-card">
          <p className="label">Revenue generated (this ET month)</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{formatETB(monthAgg._sum.priceEtb?.toString() ?? 0)}</p>
        </div>
        <div className="stat-card">
          <p className="label">Upcoming bookings</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{upcomingBookings.length}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">Confirmed/pending assigned to you.</p>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--ink)]">Completed work logs</h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">Your recorded services. If something looks wrong, contact the accountant to submit a correction request.</p>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Service</th>
                  <th>Branch</th>
                  <th>Price</th>
                  <th>Commission</th>
                  <th>ET month</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-sm">{formatDateTime(l.performedAt)}</td>
                    <td>{l.service.nameEn}</td>
                    <td className="text-sm text-[var(--ink-muted)]">{l.branch.nameEn}</td>
                    <td>{formatETB(l.priceEtb.toString())}</td>
                    <td className="font-medium text-[var(--moss)]">{formatETB(l.commissionAmount.toString())} <span className="text-[var(--ink-muted)] font-normal">({Number(l.commissionPct)}%)</span></td>
                    <td className="whitespace-nowrap text-sm">{ethiopianMonthLabel(l.ethiopianMonth, "en")} {l.ethiopianYear}</td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No work logs yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl text-[var(--ink)]">My calendar</h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">Upcoming bookings, personal blocks, and day-off entries.</p>
          </div>

          <div className="border border-[var(--line)] bg-[#fffdfa]">
            <div className="border-b border-[var(--line)] px-5 py-4">
              <p className="label mb-0">Upcoming bookings</p>
            </div>
            <div className="divide-y divide-[#ece7df]">
              {upcomingBookings.map((b) => (
                <div key={b.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[var(--ink)]">{b.service.nameEn}</p>
                      <p className="mt-1 text-sm text-[var(--ink-muted)]">{b.customerName} · {b.branch.nameEn}</p>
                    </div>
                    <span className="pill pill-blue">{b.status}</span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--ink-muted)]">{formatDateTime(b.startAt)} – {formatDateTime(b.endAt)}</p>
                </div>
              ))}
              {upcomingBookings.length === 0 && <p className="px-5 py-6 text-sm text-[var(--ink-muted)]">No upcoming bookings.</p>}
            </div>
          </div>

          <div className="border border-[var(--line)] bg-[#fffdfa]">
            <div className="border-b border-[var(--line)] px-5 py-4">
              <p className="label mb-0">Personal blocks & days off</p>
            </div>
            <div className="divide-y divide-[#ece7df]">
              {calendarEvents.map((e) => (
                <div key={e.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[var(--ink)]">{e.title}</p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">{formatDateTime(e.startAt)} – {formatDateTime(e.endAt)}</p>
                    </div>
                    <span className={`pill ${e.type === "DAY_OFF" ? "pill-gold" : "pill-gray"}`}>{e.type}</span>
                  </div>
                </div>
              ))}
              {calendarEvents.length === 0 && <p className="px-5 py-6 text-sm text-[var(--ink-muted)]">No calendar blocks.</p>}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}