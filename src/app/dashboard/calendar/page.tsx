import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { createCalendarEventAction, updateCalendarEventStatusAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const session = await getSession();
  requireAuth(session);

  const isManager = session.role === "MANAGER";
  const branchId = isManager ? undefined : session.branchId!;

  const [events, staff, branches] = await Promise.all([
    prisma.staffCalendarEvent.findMany({
      where: isManager ? {} : { OR: [{ staffUserId: session.id }, { branchId: branchId! }] },
      include: { staff: { select: { id: true, fullName: true, role: true } }, branch: { select: { nameEn: true } } },
      orderBy: { startAt: "desc" },
      take: 100,
    }),
    isManager
      ? prisma.user.findMany({ where: { isActive: true, role: { in: ["THERAPIST", "RECEPTIONIST", "ACCOUNTANT"] } }, select: { id: true, fullName: true, branchId: true, role: true }, orderBy: { fullName: "asc" } })
      : prisma.user.findMany({ where: { id: session.id }, select: { id: true, fullName: true, branchId: true, role: true } }),
    prisma.branch.findMany({ orderBy: { nameEn: "asc" } }),
  ]);

  const visibleEvents = isManager ? events : events.filter(e => e.staffUserId === session.id || session.role !== "THERAPIST" ? true : e.staffUserId === session.id);
  // Therapist sees only own; others in branch see branch events (useful for reception). Tighten for therapist:
  const filtered = session.role === "THERAPIST" ? events.filter(e => e.staffUserId === session.id) : visibleEvents;

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Calendar</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Staff calendar</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Personal booking blocks and day-off entries. Active blocks automatically hide conflicting slots from public booking.
        </p>
      </div>

      <div className="grid gap-8 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="border border-[var(--line)] bg-[#fffdfa] p-6">
          <h2 className="font-display text-2xl text-[var(--ink)]">Add calendar entry</h2>
          <form action={createCalendarEventAction} className="mt-6 space-y-4">
            <div>
              <label className="label">Staff member</label>
              {isManager ? (
                <select name="staffUserId" className="input" required>
                  <option value="">Select staff</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.role})</option>
                  ))}
                </select>
              ) : (
                <>
                  <input type="hidden" name="staffUserId" value={session.id} />
                  <div className="input bg-[#f8f6f2]">{session.fullName}</div>
                </>
              )}
            </div>
            {!isManager && <input type="hidden" name="branchId" value={session.branchId ?? ""} />}
            {isManager && (
              <div>
                <label className="label">Branch</label>
                <select name="branchId" className="input" required>
                  <option value="">Select branch</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.nameEn}</option>)}
                </select>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Type</label>
                <select name="type" className="input" required>
                  <option value="DAY_OFF">Day off</option>
                  <option value="PERSONAL_BOOKING">Personal booking / block</option>
                </select>
              </div>
              <div>
                <label className="label">Title</label>
                <input name="title" className="input" required placeholder="e.g. Day off / Personal appointment" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Starts</label>
                <input type="datetime-local" name="startAt" className="input" required />
              </div>
              <div>
                <label className="label">Ends</label>
                <input type="datetime-local" name="endAt" className="input" required />
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <input name="notes" className="input" placeholder="Optional" />
            </div>
            <button type="submit" className="btn-primary w-full">Save calendar entry</button>
            <p className="text-xs text-[var(--ink-muted)]">Day-off entries from non-managers are marked PENDING for manager approval; personal blocks are active immediately.</p>
          </form>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--ink)]">Calendar entries</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Staff</th><th>Type</th><th>When</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div className="font-medium text-[var(--ink)]">{e.staff.fullName}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{e.branch.nameEn}</div>
                    </td>
                    <td>
                      <div className="text-sm">{e.title}</div>
                      <span className={`pill mt-1 ${e.type === "DAY_OFF" ? "pill-gold" : "pill-gray"}`}>{e.type}</span>
                    </td>
                    <td className="text-sm whitespace-nowrap">
                      <div>{formatDateTime(e.startAt)}</div>
                      <div className="text-[var(--ink-muted)]">to {formatDateTime(e.endAt)}</div>
                    </td>
                    <td><span className={`pill ${e.status === "ACTIVE" || e.status === "APPROVED" ? "pill-green" : e.status === "PENDING" ? "pill-gold" : "pill-gray"}`}>{e.status}</span></td>
                    <td>
                      {isManager && e.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <form action={async () => { "use server"; await updateCalendarEventStatusAction(e.id, "APPROVED"); }}>
                            <button className="border border-[#cfe0d5] bg-[#f2f8f4] px-2 py-1.5 text-[0.65rem] font-bold uppercase">Approve</button>
                          </form>
                          <form action={async () => { "use server"; await updateCalendarEventStatusAction(e.id, "CANCELLED"); }}>
                            <button className="border border-[#f0d8d4] bg-[#fbf3f2] px-2 py-1.5 text-[0.65rem] font-bold uppercase">Reject</button>
                          </form>
                        </div>
                      ) : <span className="text-xs text-[var(--ink-muted)]">—</span>}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5} className="text-center text-sm text-[var(--ink-muted)] py-8">No calendar entries.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}