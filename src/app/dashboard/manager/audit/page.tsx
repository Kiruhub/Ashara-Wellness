import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ManagerAuditPage() {
  const session = await getSession();
  requireManager(session);
  const logs = await prisma.auditLog.findMany({
    include: { actor: { select: { fullNameEn: true } }, branch: { select: { nameEn: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="section-kicker">Manager</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Audit log</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Immutable record of sensitive actions (edits, approvals, payments, payroll, inventory, calendar).</p>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Time</th><th>Actor</th><th>Branch</th><th>Action</th><th>Entity</th><th>Summary</th></tr></thead>
          <tbody>
            {logs.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap text-sm">{formatDateTime(a.createdAt)}</td>
                <td className="text-sm">{a.actor?.fullNameEn ?? "System"}</td>
                <td className="text-sm">{a.branch?.nameEn ?? "—"}</td>
                <td><span className="pill pill-gray">{a.action}</span></td>
                <td className="text-xs text-[var(--ink-muted)]">{a.entityType}{a.entityId ? ` · ${a.entityId.slice(-8)}` : ""}</td>
                <td className="text-sm text-[var(--ink-muted)]">{a.summary}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No audit entries.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}