import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { decimalToNumber, writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { editRequestCreateSchema } from "@/lib/validation";
import type { Prisma } from "@prisma/client";

/** ACCOUNTANT submits a proposed diff; approved work logs are never mutated directly. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("worklog:edit_request");
    const { id } = await context.params;
    const input = await parseJson(request, editRequestCreateSchema);
    const log = await prisma.serviceWorkLog.findUnique({ where: { id } });
    if (!log) throw new HttpError(404, "Work log not found");
    assertBranchAccess(user, log.branchId);

    const oldData = {
      priceEtb: decimalToNumber(log.priceEtb),
      commissionPct: decimalToNumber(log.commissionPct),
      commissionAmount: decimalToNumber(log.commissionAmount),
      therapistId: log.therapistId,
      serviceId: log.serviceId,
      notes: log.notes,
    };
    const newData = { ...oldData, ...input.changes };
    if (
      newData.priceEtb === oldData.priceEtb &&
      newData.commissionPct === oldData.commissionPct &&
      newData.therapistId === oldData.therapistId &&
      newData.serviceId === oldData.serviceId &&
      newData.notes === oldData.notes
    ) {
      throw new HttpError(400, "Proposed diff is identical to the current work log");
    }

    if (newData.therapistId !== oldData.therapistId) {
      const therapist = await prisma.user.findFirst({
        where: { id: newData.therapistId, role: "THERAPIST", branchId: log.branchId, isActive: true },
      });
      if (!therapist) throw new HttpError(400, "Replacement therapist is not active at this branch");
    }
    if (newData.serviceId !== oldData.serviceId) {
      const bs = await prisma.branchService.findUnique({
        where: { branchId_serviceId: { branchId: log.branchId, serviceId: newData.serviceId } },
      });
      if (!bs) throw new HttpError(400, "Replacement service is not offered at this branch");
    }

    const editRequest = await prisma.workLogEditRequest.create({
      data: {
        workLogId: id,
        submittedById: user.id,
        reason: input.reason,
        oldDataJson: oldData as Prisma.InputJsonValue,
        newDataJson: newData as Prisma.InputJsonValue,
        status: "PENDING_MANAGER_APPROVAL",
      },
    });
    await writeAuditLog({
      actor: user,
      action: "EDIT_REQUEST.SUBMIT",
      entityType: "WorkLogEditRequest",
      entityId: editRequest.id,
      branchId: log.branchId,
      after: { workLogId: id, reason: input.reason, oldData, newData },
    });
    return NextResponse.json({ editRequest }, { status: 201 });
  });
}
