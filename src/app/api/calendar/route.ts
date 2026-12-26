import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, assertNotTherapistMutation, HttpError } from "@/lib/rbac";
import { calendarEventSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("calendar:read_own");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? user.branchId ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);

    const events = await prisma.staffCalendarEvent.findMany({
      where:
        user.role === "THERAPIST"
          ? { userId: user.id }
          : {
              ...(branchId ? { branchId } : {}),
              ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
            },
      include: {
        user: { select: { id: true, fullNameEn: true, fullNameAm: true, role: true } },
        branch: { select: { id: true, code: true, nameEn: true } },
      },
      orderBy: { startAt: "asc" },
      take: 300,
    });
    return NextResponse.json({ events });
  });
}

/** Staff manage their own personal day-off / personal-booking calendar. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("calendar:manage_own");
    assertNotTherapistMutation(user);
    const input = await parseJson(request, calendarEventSchema);

    let targetUserId = user.id;
    let branchId = user.branchId;
    let approvalStatus: "APPROVED" | "PENDING_APPROVAL" =
      input.type === "DAY_OFF" ? "PENDING_APPROVAL" : "APPROVED";

    if (user.role === "MANAGER") {
      if (!input.userId || !input.branchId) {
        throw new HttpError(400, "Manager must specify userId and branchId");
      }
      targetUserId = input.userId;
      branchId = input.branchId;
      approvalStatus = "APPROVED";
    } else {
      if (!branchId) throw new HttpError(400, "User has no branch assigned");
      if (input.userId && input.userId !== user.id) {
        throw new HttpError(403, "Staff may only manage their own calendar");
      }
      if (input.branchId) assertBranchAccess(user, input.branchId);
    }

    const target = await prisma.user.findFirst({
      where: { id: targetUserId, branchId, isActive: true },
    });
    if (!target) throw new HttpError(404, "Staff member not found in branch");

    const event = await prisma.staffCalendarEvent.create({
      data: {
        userId: targetUserId,
        branchId,
        type: input.type,
        title: input.title ?? null,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        approvalStatus,
        approvedById: approvalStatus === "APPROVED" ? user.id : null,
        approvedAt: approvalStatus === "APPROVED" ? new Date() : null,
        createdById: user.id,
      },
    });
    await writeAuditLog({
      actor: user,
      action: "CALENDAR.CREATE",
      entityType: "StaffCalendarEvent",
      entityId: event.id,
      branchId,
      after: { userId: targetUserId, type: event.type, approvalStatus, startAt: event.startAt, endAt: event.endAt },
    });
    return NextResponse.json({ event }, { status: 201 });
  });
}
