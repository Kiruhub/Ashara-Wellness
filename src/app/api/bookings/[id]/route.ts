import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { assertSlotFree } from "@/lib/availability";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { bookingUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("booking:checkin");
    const { id } = await context.params;
    const input = await parseJson(request, bookingUpdateSchema);
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: { service: true },
    });
    if (!existing) throw new HttpError(404, "Booking not found");
    assertBranchAccess(user, existing.branchId);

    const nextTherapistId = input.therapistId === undefined ? existing.therapistId : input.therapistId;
    if (input.therapistId && input.therapistId !== existing.therapistId) {
      await assertSlotFree(prisma, {
        branchId: existing.branchId,
        serviceId: existing.serviceId,
        therapistId: input.therapistId,
        startAt: existing.startAt,
        durationMinutes: existing.service.durationMinutes,
        now: new Date(0), // allow same-day reassignment without lead time
      });
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        status: input.status,
        therapistId: nextTherapistId,
        notes: input.notes,
      },
    });
    await writeAuditLog({
      actor: user,
      action: "BOOKING.UPDATE",
      entityType: "Booking",
      entityId: id,
      branchId: existing.branchId,
      before: { status: existing.status, therapistId: existing.therapistId, notes: existing.notes },
      after: { status: updated.status, therapistId: updated.therapistId, notes: updated.notes },
    });
    return NextResponse.json({ booking: updated });
  });
}
