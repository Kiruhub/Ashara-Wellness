import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { reviewEditRequestAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ManagerEditRequestsPage() {
  const session = await getSession();
  requireManager(session);
  const requests = await prisma.workLogEditRequest.findMany({
    include: { workLog: { include: { service: true, therapist: { select: { fullNameEn: true } }, branch: true } }, submittedBy: { select: { fullNameEn: true } }, reviewedBy: { select: { fullNameEn: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="section-kicker">Manager</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Work log edit requests</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Approve to apply the diff, or reject to keep the original record.</p>
      </div>
      <div className="space-y-4">
        {requests.map((r) => {
          const oldData = r.oldDataJson as any;
          const newData = r.newDataJson as any;
          return (
            <div key={r.id} className="border border-[var(--line)] bg-[#fffdfa] p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`pill ${r.status === "PENDING_MANAGER_APPROVAL" ? "pill-gold" : r.status === "APPROVED" ? "pill-green" : "pill-red"}`}>{r.status}</span>
                    <span className="text-sm font-medium text-[var(--ink)]">{r.workLog.service.nameEn} · {r.workLog.therapist.fullNameEn}</span>
                    <span className="text-sm text-[var(--ink-muted)]">({r.workLog.branch.nameEn})</span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-muted)]">Requested by {r.submittedBy.fullNameEn} · {formatDateTime(r.createdAt)}</p>
                  <p className="mt-2 text-sm"><span className="font-semibold">Reason:</span> {r.reason}</p>
                  {r.reviewedBy && <p className="mt-1 text-xs text-[var(--ink-muted)]">Reviewed by {r.reviewedBy.fullNameEn} {r.reviewedAt ? `on ${formatDateTime(r.reviewedAt)}` : ""}</p>}
                </div>
                {r.status === "PENDING_MANAGER_APPROVAL" && (
                  <div className="flex gap-2">
                    <form action={async () => { "use server"; await reviewEditRequestAction(r.id, "APPROVE"); }}><button className="btn-primary !py-2 !px-4 !text-[0.68rem]">Approve</button></form>
                    <form action={async () => { "use server"; await reviewEditRequestAction(r.id, "REJECT"); }}><button className="btn-outline !py-2 !px-4 !text-[0.68rem]">Reject</button></form>
                  </div>
                )}
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm">
                <div className="border border-[var(--line)] bg-[#fbf9f5] p-4"><p className="label">Before</p><pre className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[var(--ink-muted)] font-sans">{JSON.stringify(oldData, null, 2)}</pre></div>
                <div className="border border-[#dbe7df] bg-[#f6faf7] p-4"><p className="label">Proposed</p><pre className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[var(--ink-muted)] font-sans">{JSON.stringify(newData, null, 2)}</pre></div>
              </div>
            </div>
          );
        })}
        {requests.length === 0 && <div className="border border-[var(--line)] bg-[#fffdfa] p-8 text-center text-sm text-[var(--ink-muted)]">No edit requests.</div>}
      </div>
    </div>
  );
}