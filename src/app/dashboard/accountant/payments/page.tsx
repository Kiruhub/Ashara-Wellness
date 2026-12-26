import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { recordPaymentAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AccountantPaymentsPage() {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);
  const branchId = session.role === "MANAGER" ? undefined : session.branchId!;

  const [branch, workLogs, payments, branches] = await Promise.all([
    branchId ? prisma.branch.findUnique({ where: { id: branchId } }) : null,
    prisma.serviceWorkLog.findMany({
      where: { ...(branchId ? { branchId } : {}), status: "COMPLETED" },
      include: { service: true, therapist: { select: { fullName: true } } },
      orderBy: { performedAt: "desc" },
      take: 50,
    }),
    prisma.payment.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      include: { workLog: { include: { service: true } }, recordedBy: { select: { fullName: true } }, verifiedBy: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.branch.findMany({ orderBy: { nameEn: "asc" } }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Payments</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Record payments</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          {branch ? branch.nameEn : "All branches"} · Transfer payments require a screenshot upload and remain <span className="font-medium">UNVERIFIED</span> until a manager reviews them.
        </p>
      </div>

      <div className="grid gap-8 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="border border-[var(--line)] bg-[#fffdfa] p-6">
          <h2 className="font-display text-2xl text-[var(--ink)]">New payment</h2>
          <form action={recordPaymentAction} className="mt-6 space-y-4" encType="multipart/form-data">
            {branchId ? <input type="hidden" name="branchId" value={branchId} /> : (
              <div>
                <label className="label">Branch</label>
                <select name="branchId" className="input" required>
                  <option value="">Select branch</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.nameEn}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Related work log (optional)</label>
              <select name="workLogId" className="input">
                <option value="">None</option>
                {workLogs.map((wl) => (
                  <option key={wl.id} value={wl.id}>
                    {new Date(wl.performedAt).toLocaleDateString()} · {wl.service.nameEn} · {wl.therapist.fullName} ({formatETB(wl.priceEtb.toString())})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Amount (ETB)</label>
                <input name="amountEtb" type="number" step="0.01" className="input" required />
              </div>
              <div>
                <label className="label">Method</label>
                <select name="method" className="input" required defaultValue="CASH">
                  <option value="CASH">Cash</option>
                  <option value="TRANSFER">Bank transfer</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Paid at</label>
                <input name="paidAt" type="datetime-local" className="input" defaultValue={new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)} />
              </div>
              <div>
                <label className="label">Reference (optional)</label>
                <input name="reference" className="input" placeholder="Txn ref / receipt #" />
              </div>
            </div>
            <div>
              <label className="label">Transfer screenshot (required for TRANSFER)</label>
              <input name="screenshot" type="file" accept="image/*,application/pdf" className="input !py-2.5" />
              <p className="mt-2 text-xs text-[var(--ink-muted)]">Accepted: JPG, PNG, WebP, GIF, PDF. Max 10MB. Stored via the configured storage adapter (R2 or local in dev).</p>
            </div>
            <div>
              <label className="label">Notes</label>
              <input name="notes" className="input" placeholder="Optional note" />
            </div>
            <button type="submit" className="btn-primary w-full">Record payment</button>
          </form>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--ink)]">Recent payments</h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">Transfer payments show verification status for manager reconciliation.</p>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th>Screenshot</th>
                  <th>Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-sm">{formatDateTime(p.paidAt)}</td>
                    <td className="font-medium">{formatETB(p.amountEtb.toString())}</td>
                    <td>{p.method}</td>
                    <td>
                      <span className={`pill ${
                        p.verificationStatus === "VERIFIED" ? "pill-green" :
                        p.verificationStatus === "UNVERIFIED" ? "pill-gold" :
                        p.verificationStatus === "FLAGGED" ? "pill-red" : "pill-gray"
                      }`}>{p.verificationStatus}</span>
                    </td>
                    <td>
                      {p.screenshotPath ? <a className="underline underline-offset-4" href={p.screenshotPath} target="_blank" rel="noreferrer">View</a> : <span className="text-[var(--ink-muted)]">—</span>}
                    </td>
                    <td className="text-sm">{p.recordedBy.fullName}</td>
                  </tr>
                ))}
                {payments.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No payments recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}