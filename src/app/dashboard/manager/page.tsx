import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { gregorianToEthiopian, ethiopianMonthLabel, getSettlementPeriod, formatEthiopianCycle } from "@/lib/ethiopian";
import { verifyPaymentAction, reviewEditRequestAction, runPayrollAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ManagerDashboard() {
  const session = await getSession();
  requireManager(session);

  const now = new Date();
  const etToday = gregorianToEthiopian(now);
  const period = getSettlementPeriod(etToday.year, etToday.month);

  const [branches, pendingTransfers, pendingEdits, recentAudits, monthStats, payrollRuns] = await Promise.all([
    prisma.branch.findMany({ orderBy: { nameEn: "asc" } }),
    prisma.payment.findMany({
      where: { method: "TRANSFER", verificationStatus: "UNVERIFIED" },
      include: { branch: true, recordedBy: { select: { fullNameEn: true } }, workLog: { include: { service: true, therapist: { select: { fullNameEn: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.workLogEditRequest.findMany({
      where: { status: "PENDING_MANAGER_APPROVAL" },
      include: {
        workLog: { include: { service: true, therapist: { select: { fullNameEn: true } }, branch: true } },
        submittedBy: { select: { fullNameEn: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.auditLog.findMany({
      include: { actor: { select: { fullNameEn: true } }, branch: { select: { nameEn: true } } },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.serviceWorkLog.aggregate({
      where: { ethiopianYear: etToday.year, ethiopianMonth: etToday.month, status: "COMPLETED" },
      _sum: { commissionAmount: true, priceEtb: true },
      _count: true,
    }),
    prisma.payrollRun.findMany({
      where: { ethiopianYear: etToday.year, ethiopianMonth: etToday.month },
      include: { branch: true, lockedBy: { select: { fullNameEn: true } } },
      orderBy: { branch: { nameEn: "asc" } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="section-kicker">Manager overview</p>
          <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Operations control</h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            Ethiopian month: <span className="font-semibold text-[var(--ink)]">{ethiopianMonthLabel(etToday.month, "en")} {etToday.year}</span> ({period.periodStartEt} to {period.periodEndEt}) · Settlement day: {period.periodEndEt.split("-")[2]}
          </p>
        </div>
        <div className="text-sm text-[var(--ink-muted)]">
          Today (ET): <span className="font-medium text-[var(--ink)]">{etToday.year}-{String(etToday.month).padStart(2,"0")}-{String(etToday.day).padStart(2,"0")}</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="stat-card">
          <p className="label">Active month revenue</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{formatETB(monthStats._sum.priceEtb?.toString() ?? 0)}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">{monthStats._count} completed work logs</p>
        </div>
        <div className="stat-card">
          <p className="label">Active month commissions</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{formatETB(monthStats._sum.commissionAmount?.toString() ?? 0)}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">Based on completed logs</p>
        </div>
        <div className="stat-card">
          <p className="label">Unverified transfers</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{pendingTransfers.length}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">Require screenshot verification</p>
        </div>
        <div className="stat-card">
          <p className="label">Pending edit requests</p>
          <p className="mt-3 font-display text-3xl text-[var(--ink)]">{pendingEdits.length}</p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">Work log changes awaiting approval</p>
        </div>
      </div>

      {/* Transfer verification queue */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--ink)]">Transfer verification queue</h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">Bank transfers must include a screenshot. Verify or flag each payment.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Branch</th>
                <th>Amount</th>
                <th>Recorded by</th>
                <th>Work log</th>
                <th>Screenshot</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pendingTransfers.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{formatDateTime(p.paidAt)}</td>
                  <td>{p.branch.nameEn}</td>
                  <td className="font-medium">{formatETB(p.amountEtb.toString())}</td>
                  <td>{p.recordedBy.fullNameEn}</td>
                  <td className="text-sm text-[var(--ink-muted)]">
                    {p.workLog ? `${p.workLog.service.nameEn} · ${p.workLog.therapist.fullNameEn}` : "—"}
                  </td>
                  <td>
                    {p.screenshotKey ? (
                      <a href={`/api/uploads/${p.screenshotKey}`} target="_blank" rel="noreferrer" className="underline underline-offset-4 text-[var(--ink)]">View proof</a>
                    ) : (
                      <span className="pill pill-red">Missing</span>
                    )}
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <form action={async () => { "use server"; await verifyPaymentAction(p.id, "VERIFY"); }}>
                        <button className="border border-[#cfe0d5] bg-[#f2f8f4] px-3 py-2 text-[0.68rem] font-bold tracking-[0.08em] uppercase text-[#24513b] hover:bg-[#e8f2ec]">Verify</button>
                      </form>
                      <form action={async () => { "use server"; await verifyPaymentAction(p.id, "FLAG"); }}>
                        <button className="border border-[#f0d8d4] bg-[#fbf3f2] px-3 py-2 text-[0.68rem] font-bold tracking-[0.08em] uppercase text-[#8d3328] hover:bg-[#f8ecea]">Flag</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {pendingTransfers.length === 0 && (
                <tr><td colSpan={7} className="text-sm text-[var(--ink-muted)] py-8 text-center">No unverified transfers.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit requests */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-[var(--ink)]">Work log edit requests</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">Review diffs submitted by accountants. Approval applies the change and logs an audit entry.</p>
        </div>
        <div className="space-y-4">
          {pendingEdits.map((r) => {
            const oldData = r.oldDataJson as any;
            const newData = r.newDataJson as any;
            return (
              <div key={r.id} className="border border-[var(--line)] bg-[#fffdfa] p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="pill pill-gold">Pending</span>
                      <span className="text-sm font-medium text-[var(--ink)]">{r.workLog.service.nameEn} · {r.workLog.therapist.fullNameEn}</span>
                      <span className="text-sm text-[var(--ink-muted)]">({r.workLog.branch.nameEn})</span>
                    </div>
                    <p className="mt-2 text-sm text-[var(--ink-muted)]">Requested by {r.submittedBy.fullNameEn} on {formatDateTime(r.createdAt)}</p>
                    <p className="mt-2 text-sm"><span className="font-semibold text-[var(--ink)]">Reason:</span> {r.reason}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={async () => { "use server"; await reviewEditRequestAction(r.id, "APPROVE"); }}>
                      <button className="btn-primary !py-2 !px-4 !text-[0.68rem]">Approve & apply</button>
                    </form>
                    <form action={async () => { "use server"; await reviewEditRequestAction(r.id, "REJECT"); }}>
                      <button className="btn-outline !py-2 !px-4 !text-[0.68rem]">Reject</button>
                    </form>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm">
                  <div className="border border-[var(--line)] bg-[#fbf9f5] p-4">
                    <p className="label">Before</p>
                    <pre className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[var(--ink-muted)] font-sans">{JSON.stringify(oldData, null, 2)}</pre>
                  </div>
                  <div className="border border-[#dbe7df] bg-[#f6faf7] p-4">
                    <p className="label">After (proposed)</p>
                    <pre className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[var(--ink-muted)] font-sans">{JSON.stringify(newData, null, 2)}</pre>
                  </div>
                </div>
              </div>
            );
          })}
          {pendingEdits.length === 0 && (
            <div className="border border-[var(--line)] bg-[#fffdfa] p-8 text-center text-sm text-[var(--ink-muted)]">No pending edit requests.</div>
          )}
        </div>
      </section>

      {/* Payroll */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-[var(--ink)]">Monthly payroll (Ethiopian calendar)</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Run and lock commission settlements on the 30th of each Ethiopian month (or the last day of Pagume). Locking prevents further edits to included work logs.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {branches.map((b) => {
            const run = payrollRuns.find((r) => r.branchId === b.id);
            return (
              <div key={b.id} className="border border-[var(--line)] bg-[#fffdfa] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium text-[var(--ink)]">{b.nameEn}</p>
                    <p className="mt-1 text-sm text-[var(--ink-muted)]">{formatEthiopianCycle(etToday.year, etToday.month)}</p>
                  </div>
                  {run ? (
                    <span className={`pill ${run.status === "LOCKED" ? "pill-green" : "pill-gold"}`}>{run.status}</span>
                  ) : (
                    <span className="pill pill-gray">Not run</span>
                  )}
                </div>
                {run && (
                  <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                    <div><p className="text-[var(--ink-muted)]">Services</p><p className="font-medium text-[var(--ink)]">{run.totalServices}</p></div>
                    <div><p className="text-[var(--ink-muted)]">Commission</p><p className="font-medium text-[var(--ink)]">{formatETB(run.totalCommissionEtb.toString())}</p></div>
                  </div>
                )}
                {run?.lockedAt && <p className="mt-3 text-xs text-[var(--ink-muted)]">Locked {formatDateTime(run.lockedAt)} by {run.lockedBy?.fullNameEn ?? "—"}</p>}
                <div className="mt-5">
                  {(!run || run.status !== "LOCKED") && (
                    <form action={async () => { "use server"; await runPayrollAction(b.id, etToday.year, etToday.month); }}>
                      <button className="btn-primary !py-2.5 !px-4 !text-[0.68rem]">
                        {run ? "Recalculate & lock (30th settlement)" : "Run & lock settlement"}
                      </button>
                    </form>
                  )}
                  {run?.status === "LOCKED" && (
                    <p className="text-xs text-[var(--ink-muted)]">This settlement is locked. Included work logs are immutable.</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Audit */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-[var(--ink)]">Recent audit log</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">Immutable record of sensitive actions.</p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Time</th><th>Actor</th><th>Branch</th><th>Action</th><th>Summary</th></tr>
            </thead>
            <tbody>
              {recentAudits.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-sm">{formatDateTime(a.createdAt)}</td>
                  <td>{a.actor?.fullNameEn ?? "System"}</td>
                  <td>{a.branch?.nameEn ?? "—"}</td>
                  <td><span className="pill pill-gray">{a.action}</span></td>
                  <td className="text-sm text-[var(--ink-muted)]">{a.summary}</td>
                </tr>
              ))}
              {recentAudits.length === 0 && <tr><td colSpan={5} className="text-center text-sm text-[var(--ink-muted)] py-8">No audit entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}