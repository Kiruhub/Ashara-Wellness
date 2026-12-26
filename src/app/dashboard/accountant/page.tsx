import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { gregorianToEthiopian, ethiopianMonthLabel } from "@/lib/ethiopian-calendar";
import { recordWorkLogAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AccountantDashboard() {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);
  const branchId = session.role === "MANAGER" ? undefined : session.branchId!;

  const now = new Date();
  const et = gregorianToEthiopian(now);

  const [branch, therapists, services, recentLogs] = await Promise.all([
    branchId ? prisma.branch.findUnique({ where: { id: branchId } }) : null,
    prisma.user.findMany({
      where: { role: "THERAPIST", isActive: true, ...(branchId ? { branchId } : {}) },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
    prisma.branchService.findMany({
      where: { isActive: true, service: { isActive: true }, ...(branchId ? { branchId } : {}) },
      include: { service: true, branch: true },
      orderBy: { service: { nameEn: "asc" } },
    }),
    prisma.serviceWorkLog.findMany({
      where: { ...(branchId ? { branchId } : {}), status: "COMPLETED" },
      include: { service: true, therapist: { select: { fullName: true } }, branch: true },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  // de-dupe services by serviceId for the form (branch-scoped accountant sees one branch)
  const serviceOptions = branchId
    ? services.filter((s) => s.branchId === branchId)
    : services;

  const monthTotals = recentLogs
    .filter((l) => l.ethiopianYear === et.year && l.ethiopianMonth === et.month)
    .reduce(
      (acc, l) => {
        acc.revenue += Number(l.priceEtb);
        acc.commission += Number(l.commissionAmount);
        return acc;
      },
      { revenue: 0, commission: 0 },
    );

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Accountant workspace</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Record & reconcile</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          {branch ? `${branch.nameEn}` : "All branches"} · {ethiopianMonthLabel(et.month, "en")} {et.year} (ET)
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="stat-card">
          <p className="label">This month revenue (recent)</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{formatETB(monthTotals.revenue)}</p>
        </div>
        <div className="stat-card">
          <p className="label">This month commissions</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{formatETB(monthTotals.commission)}</p>
        </div>
        <div className="stat-card">
          <p className="label">Branch</p>
          <p className="mt-3 text-lg font-medium text-[var(--ink)]">{branch?.nameEn ?? "Manager view"}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">Accountants are branch-scoped.</p>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="border border-[var(--line)] bg-[#fffdfa] p-6">
          <h2 className="font-display text-2xl text-[var(--ink)]">Record completed service</h2>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">Log a completed service and assign a therapist. Commission is calculated automatically from the branch service percentage.</p>
          <form action={recordWorkLogAction} className="mt-6 space-y-4">
            {branchId ? <input type="hidden" name="branchId" value={branchId} /> : (
              <div>
                <label className="label">Branch</label>
                <select name="branchId" className="input" required>
                  <option value="">Select branch</option>
                  {[...new Map(serviceOptions.map(s => [s.branchId, s.branch])).values()].map((b: any) => (
                    <option key={b.id} value={b.id}>{b.nameEn}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="label">Service</label>
              <select name="serviceId" className="input" required>
                <option value="">Select service</option>
                {serviceOptions.map((s) => (
                  <option key={s.id} value={s.serviceId}>
                    {s.service.nameEn} — {formatETB(Number(s.priceEtb))} ({Number(s.commissionPct)}%)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Therapist</label>
              <select name="therapistId" className="input" required>
                <option value="">Select therapist</option>
                {therapists.map((t) => (
                  <option key={t.id} value={t.id}>{t.fullName}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Performed at</label>
                <input type="datetime-local" name="performedAt" className="input" required defaultValue={new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)} />
              </div>
              <div>
                <label className="label">Price (ETB)</label>
                <input type="number" step="0.01" name="priceEtb" className="input" required placeholder="e.g. 2500" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Commission %</label>
                <input type="number" step="0.01" name="commissionPct" className="input" required placeholder="e.g. 30" />
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input type="text" name="notes" className="input" placeholder="Optional note" />
              </div>
            </div>
            <button type="submit" className="btn-primary w-full">Save work log</button>
            <p className="text-xs leading-6 text-[var(--ink-muted)]">Commission is calculated as price × (percentage / 100) and assigned to the Ethiopian month of the performed date.</p>
          </form>
        </section>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-[var(--ink)]">Recent work logs</h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">To correct a log, submit an edit request (manager approval required).</p>
            </div>
            <a href="/dashboard/accountant/worklogs" className="text-sm font-semibold underline underline-offset-4 decoration-[var(--gold)]">All logs</a>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Therapist</th>
                  <th>Service</th>
                  <th>Price</th>
                  <th>Commission</th>
                  <th>ET Month</th>
                </tr>
              </thead>
              <tbody>
                {recentLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-sm">{formatDateTime(l.performedAt)}</td>
                    <td>{l.therapist.fullName}</td>
                    <td>{l.service.nameEn}</td>
                    <td>{formatETB(l.priceEtb.toString())}</td>
                    <td className="font-medium text-[var(--moss)]">{formatETB(l.commissionAmount.toString())} <span className="text-[var(--ink-muted)] font-normal">({Number(l.commissionPct)}%)</span></td>
                    <td className="whitespace-nowrap text-sm">{ethiopianMonthLabel(l.ethiopianMonth, "en")} {l.ethiopianYear}</td>
                  </tr>
                ))}
                {recentLogs.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No work logs yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}