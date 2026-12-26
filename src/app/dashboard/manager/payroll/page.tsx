import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { gregorianToEthiopian, ethiopianMonthLabel, getSettlementPeriod } from "@/lib/ethiopian-calendar";
import { runPayrollAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ManagerPayrollPage() {
  const session = await getSession();
  requireManager(session);
  const now = new Date();
  const et = gregorianToEthiopian(now);
  const period = getSettlementPeriod(et.year, et.month);

  const [branches, runs, logs] = await Promise.all([
    prisma.branch.findMany({ orderBy: { nameEn: "asc" } }),
    prisma.payrollRun.findMany({ include: { branch: true, lockedBy: { select: { fullName: true } } }, orderBy: [{ ethiopianYear: "desc" }, { ethiopianMonth: "desc" }, { branch: { nameEn: "asc" } }], take: 50 }),
    prisma.serviceWorkLog.findMany({
      where: { ethiopianYear: et.year, ethiopianMonth: et.month, status: "COMPLETED" },
      include: { therapist: { select: { fullName: true } }, branch: true, service: true },
      orderBy: [{ branch: { nameEn: "asc" } }, { therapist: { fullName: "asc" } }],
    }),
  ]);

  // Per-therapist summary for current month
  const summary = new Map<string, { therapist: string; branch: string; revenue: number; commission: number; count: number }>();
  for (const l of logs) {
    const k = `${l.branchId}:${l.therapistId}`;
    const row = summary.get(k) ?? { therapist: l.therapist.fullName, branch: l.branch.nameEn, revenue: 0, commission: 0, count: 0 };
    row.revenue += Number(l.priceEtb);
    row.commission += Number(l.commissionAmount);
    row.count += 1;
    summary.set(k, row);
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Manager</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Payroll & commissions</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Active Ethiopian month: <span className="font-medium text-[var(--ink)]">{period.label}</span> · Settlement cutoff: {period.periodEndEt} ({period.isPagume ? "Pagume end" : "30th"}).</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {branches.map((b) => {
          const run = runs.find((r) => r.branchId === b.id && r.ethiopianYear === et.year && r.ethiopianMonth === et.month);
          return (
            <div key={b.id} className="border border-[var(--line)] bg-[#fffdfa] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-[var(--ink)]">{b.nameEn}</p>
                  <p className="mt-1 text-sm text-[var(--ink-muted)]">{period.label}</p>
                </div>
                {run ? <span className={`pill ${run.status === "LOCKED" ? "pill-green" : "pill-gold"}`}>{run.status}</span> : <span className="pill pill-gray">Not run</span>}
              </div>
              {run && (
                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-[var(--ink-muted)]">Revenue</p><p className="font-medium">{formatETB(run.totalRevenue.toString())}</p></div>
                  <div><p className="text-[var(--ink-muted)]">Commission</p><p className="font-medium">{formatETB(run.totalCommission.toString())}</p></div>
                </div>
              )}
              {run?.lockedAt && <p className="mt-3 text-xs text-[var(--ink-muted)]">Locked {formatDateTime(run.lockedAt)} by {run.lockedBy?.fullName ?? "—"}</p>}
              <div className="mt-5">
                {(!run || run.status !== "LOCKED") && (
                  <form action={async () => { "use server"; await runPayrollAction(b.id, et.year, et.month); }}>
                    <button className="btn-primary !py-2.5 !px-4 !text-[0.68rem]">{run ? "Recalculate & lock" : "Run & lock settlement"}</button>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-2xl text-[var(--ink)]">Current month therapist totals (all branches)</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Therapist</th><th>Branch</th><th>Completed services</th><th>Revenue</th><th>Commission owed</th></tr></thead>
            <tbody>
              {[...summary.values()].map((r, i) => (
                <tr key={i}>
                  <td className="font-medium">{r.therapist}</td>
                  <td className="text-sm">{r.branch}</td>
                  <td>{r.count}</td>
                  <td>{formatETB(r.revenue)}</td>
                  <td className="font-medium text-[var(--moss)]">{formatETB(r.commission)}</td>
                </tr>
              ))}
              {summary.size === 0 && <tr><td colSpan={5} className="text-center text-sm text-[var(--ink-muted)] py-8">No completed work logs for this Ethiopian month.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl text-[var(--ink)]">Payroll run history</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Period</th><th>Branch</th><th>Status</th><th>Revenue</th><th>Commission</th><th>Locked</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="text-sm">{r.label}</td>
                  <td className="text-sm">{r.branch.nameEn}</td>
                  <td><span className={`pill ${r.status === "LOCKED" ? "pill-green" : "pill-gold"}`}>{r.status}</span></td>
                  <td>{formatETB(r.totalRevenue.toString())}</td>
                  <td className="font-medium">{formatETB(r.totalCommission.toString())}</td>
                  <td className="text-sm text-[var(--ink-muted)]">{r.lockedAt ? `${formatDateTime(r.lockedAt)} by ${r.lockedBy?.fullName ?? "—"}` : "—"}</td>
                </tr>
              ))}
              {runs.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No payroll runs yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}