import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireManager } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ManagerBookingsPage() {
  const session = await getSession();
  requireManager(session);
  const bookings = await prisma.booking.findMany({
    include: { service: true, therapist: { select: { fullNameEn: true } }, branch: true },
    orderBy: { startAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="section-kicker">Manager</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">All bookings</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Cross-branch booking view.</p>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>When</th><th>Branch</th><th>Customer</th><th>Service</th><th>Therapist</th><th>Status</th><th>Source</th></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap text-sm">{formatDateTime(b.startAt)}</td>
                <td className="text-sm">{b.branch.nameEn}</td>
                <td><div className="text-sm font-medium">{b.guestName}</div><div className="text-xs text-[var(--ink-muted)]">{b.guestPhone}</div></td>
                <td className="text-sm">{b.service.nameEn}</td>
                <td className="text-sm">{b.therapist?.fullNameEn ?? <span className="text-[var(--ink-muted)]">Unassigned</span>}</td>
                <td><span className={`pill ${b.status === "CONFIRMED" ? "pill-green" : b.status === "CHECKED_IN" ? "pill-blue" : b.status === "PENDING_PAYMENT" ? "pill-gold" : b.status === "CANCELLED" ? "pill-red" : "pill-gray"}`}>{b.status}</span></td>
                <td className="text-xs text-[var(--ink-muted)]">{b.source}</td>
              </tr>
            ))}
            {bookings.length === 0 && <tr><td colSpan={7} className="text-center text-sm text-[var(--ink-muted)] py-8">No bookings.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}