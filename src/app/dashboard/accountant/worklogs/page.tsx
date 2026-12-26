import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatETB, formatDateTime, toDateTimeLocalValue } from "@/lib/format";
import { ethiopianMonthLabel } from "@/lib/ethiopian";
import { submitWorkLogEditRequestAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AccountantWorkLogsPage() {
  const session = await getSession();
  requireRole(session, ["ACCOUNTANT", "MANAGER"]);
  const branchId = session.role === "MANAGER" ? undefined : session.branchId!;

  const [logs, services, therapists] = await Promise.all([
    prisma.serviceWorkLog.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      include: {
        service: true,
        therapist: { select: { id: true, fullNameEn: true } },
        branch: true,
        payrollRun: { select: { status: true, ethiopianYear: true, ethiopianMonth: true } },
        editRequests: { where: { status: "PENDING_MANAGER_APPROVAL" }, select: { id: true } },
      },
      orderBy: { completedAt: "desc" },
      take: 100,
    }),
    prisma.branchService.findMany({
      where: { isAvailable: true, ...(branchId ? { branchId } : {}) },
      include: { service: true },
      orderBy: { service: { nameEn: "asc" } },
    }),
    prisma.user.findMany({
      where: { role: "THERAPIST", isActive: true, ...(branchId ? { branchId } : {}) },
      select: { id: true, fullNameEn: true },
      orderBy: { fullNameEn: "asc" },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Work logs</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Completed services & corrections</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Corrections do not overwrite payroll history. Submitting an edit creates a request for manager approval with before/after diff and a mandatory reason.
        </p>
      </div>

      <div className="space-y-4">
        {logs.map((l) => {
          const locked = l.payrollRun?.status === "LOCKED";
          const hasPending = l.editRequests.length > 0;
          const periodLabel = l.payrollRun
            ? `${ethiopianMonthLabel(l.payrollRun.ethiopianMonth, "en")} ${l.payrollRun.ethiopianYear}`
            : `${ethiopianMonthLabel(l.ethiopianMonth, "en")} ${l.ethiopianYear}`;
          return (
            <details key={l.id} className="border border-[var(--line)] bg-[#fffdfa] group">
              <summary className="list-none cursor-pointer p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-sm font-medium text-[var(--ink)]">{l.service.nameEn}</span>
                  <span className="text-sm text-[var(--ink-muted)]">{l.therapist.fullNameEn}</span>
                  <span className="text-sm text-[var(--ink-muted)]">{formatDateTime(l.completedAt)}</span>
                  <span className="text-sm font-medium text-[var(--moss)]">{formatETB(l.commissionAmount.toString())}</span>
                  <span className="text-xs text-[var(--ink-muted)]">{periodLabel}</span>
                  {locked && <span className="pill pill-green">Payroll locked</span>}
                  {hasPending && <span className="pill pill-gold">Edit pending</span>}
                </div>
                <span className="text-xs font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)] group-open:hidden">Request edit</span>
                <span className="text-xs font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)] hidden group-open:inline">Close</span>
              </summary>
              <div className="border-t border-[var(--line)] p-5 bg-[#fbf9f5]">
                {locked ? (
                  <p className="text-sm text-[var(--ink-muted)]">This work log is part of a locked payroll run ({periodLabel}). It cannot be edited.</p>
                ) : hasPending ? (
                  <p className="text-sm text-[var(--ink-muted)]">An edit request is already pending manager approval for this log.</p>
                ) : (
                  <form action={submitWorkLogEditRequestAction} className="grid gap-4 lg:grid-cols-2">
                    <input type="hidden" name="workLogId" value={l.id} />
                    <div>
                      <label className="label">Service</label>
                      <select name="serviceId" className="input" defaultValue={l.serviceId}>
                        {services.filter((s) => s.branchId === l.branchId).map((s) => (
                          <option key={s.serviceId} value={s.serviceId}>{s.service.nameEn}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Therapist</label>
                      <select name="therapistId" className="input" defaultValue={l.therapistId}>
                        {therapists.map((t) => (
                          <option key={t.id} value={t.id}>{t.fullNameEn}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                      <div>
                        <label className="label">Price (ETB)</label>
                        <input name="priceEtb" type="number" step="0.01" className="input" defaultValue={Number(l.priceEtb)} required />
                      </div>
                      <div>
                        <label className="label">Commission %</label>
                        <input name="commissionPct" type="number" step="0.01" className="input" defaultValue={Number(l.commissionPct)} required />
                      </div>
                    </div>
                    <div className="lg:col-span-2">
                      <label className="label">Completed at (original)</label>
                      <input className="input bg-[#f8f6f2]" value={toDateTimeLocalValue(new Date(l.completedAt))} disabled readOnly />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="label">Notes</label>
                      <input name="notes" className="input" defaultValue={l.notes ?? ""} />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="label">Reason for change (required)</label>
                      <textarea name="reason" className="input min-h-[90px]" required placeholder="Explain what was wrong and why this correction is needed..." />
                    </div>
                    <div className="lg:col-span-2">
                      <button type="submit" className="btn-primary">Submit edit request for manager approval</button>
                    </div>
                  </form>
                )}
              </div>
            </details>
          );
        })}
        {logs.length === 0 && <div className="border border-[var(--line)] bg-[#fffdfa] p-8 text-center text-sm text-[var(--ink-muted)]">No work logs found.</div>}
      </div>
    </div>
  );
}
