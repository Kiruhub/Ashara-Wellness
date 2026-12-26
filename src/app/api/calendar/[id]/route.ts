import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("calendar:manage_own");
    const { id } = await context.params;
    const event = await prisma.staffCalendarEvent.findUnique({ where: { id } });
    if (!event) throw new HttpError(404, "Calendar event not found");
    if (user.role !== "MANAGER" && event.userId !== user.id) {
      throw new HttpError(403, "You may only remove your own calendar entries");
    }
    await prisma.staffCalendarEvent.delete({ where: { id } });
    await writeAuditLog({
      actor: user,
      action: "CALENDAR.DELETE",
      entityType: "StaffCalendarEvent",
      entityId: id,
      branchId: event.branchId,
      before: { userId: event.userId, type: event.type, startAt: event.startAt, endAt: event.endAt },
    });
    return NextResponse.json({ ok: true });
  });
}
