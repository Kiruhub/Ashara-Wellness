import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatETB, formatDateTime } from "@/lib/format";
import { verifyPaymentAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ManagerPaymentsPage() {
  const session = await getSession();
  requireManager(session);

  const payments = await prisma.payment.findMany({
    include: { branch: true, recordedBy: { select: { fullNameEn: true } }, verifiedBy: { select: { fullNameEn: true } }, workLog: { include: { service: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="section-kicker">Manager</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Payments & transfer verification</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Review transfer screenshots and verify or flag payments.</p>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Date</th><th>Branch</th><th>Amount</th><th>Method</th><th>Status</th><th>Screenshot</th><th>Recorded by</th><th>Action</th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap text-sm">{formatDateTime(p.paidAt)}</td>
                <td className="text-sm">{p.branch.nameEn}</td>
                <td className="font-medium">{formatETB(p.amountEtb.toString())}</td>
                <td>{p.method}</td>
                <td><span className={`pill ${p.verificationStatus === "VERIFIED" ? "pill-green" : p.verificationStatus === "UNVERIFIED" ? "pill-gold" : p.verificationStatus === "FLAGGED" ? "pill-red" : "pill-gray"}`}>{p.verificationStatus}</span></td>
                <td>{p.screenshotKey ? <a className="underline underline-offset-4" href={`/api/uploads/${p.screenshotKey}`} target="_blank" rel="noreferrer">View</a> : <span className="text-[var(--ink-muted)]">—</span>}</td>
                <td className="text-sm">{p.recordedBy.fullNameEn}</td>
                <td>
                  {p.method === "TRANSFER" && p.verificationStatus === "UNVERIFIED" ? (
                    <div className="flex gap-2">
                      <form action={async () => { "use server"; await verifyPaymentAction(p.id, "VERIFY"); }}><button className="border border-[#cfe0d5] bg-[#f2f8f4] px-2 py-1.5 text-[0.65rem] font-bold uppercase">Verify</button></form>
                      <form action={async () => { "use server"; await verifyPaymentAction(p.id, "FLAG"); }}><button className="border border-[#f0d8d4] bg-[#fbf3f2] px-2 py-1.5 text-[0.65rem] font-bold uppercase">Flag</button></form>
                    </div>
                  ) : <span className="text-xs text-[var(--ink-muted)]">{p.verifiedBy ? `By ${p.verifiedBy.fullNameEn}` : "—"}</span>}
                </td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan={8} className="text-center text-sm text-[var(--ink-muted)] py-8">No payments.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}