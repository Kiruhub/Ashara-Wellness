import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { calendarApprovalSchema } from "@/lib/validation";

/** MANAGER approves or rejects staff DAY_OFF requests; only APPROVED blocks public slots. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("calendar:approve_dayoff");
    const { id } = await context.params;
    const input = await parseJson(request, calendarApprovalSchema);
    const event = await prisma.staffCalendarEvent.findUnique({ where: { id } });
    if (!event) throw new HttpError(404, "Calendar event not found");
    if (event.type !== "DAY_OFF" || event.approvalStatus !== "PENDING_APPROVAL") {
      throw new HttpError(400, "Only pending DAY_OFF requests can be reviewed");
    }

    if (input.decision === "APPROVED") {
      const conflicts = await prisma.booking.count({
        where: {
          therapistId: event.userId,
          status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "COMPLETED"] },
          startAt: { lt: event.endAt },
          endAt: { gt: event.startAt },
        },
      });
      if (conflicts > 0) {
        throw new HttpError(409, "Therapist has existing bookings overlapping this day off", "DAY_OFF_CONFLICT");
      }
    }

    const updated = await prisma.staffCalendarEvent.update({
      where: { id },
      data: {
        approvalStatus: input.decision,
        approvedById: user.id,
        approvedAt: new Date(),
      },
    });
    await writeAuditLog({
      actor: user,
      action: `CALENDAR.DAY_OFF_${input.decision}`,
      entityType: "StaffCalendarEvent",
      entityId: id,
      branchId: event.branchId,
      before: { approvalStatus: event.approvalStatus },
      after: { approvalStatus: updated.approvalStatus },
    });
    return NextResponse.json({ event: updated });
  });
}
