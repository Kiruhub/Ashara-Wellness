import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { decimalToNumber, writeAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { computeCommission } from "@/lib/commission";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { editRequestReviewSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

interface ProposedData {
  priceEtb: number;
  commissionPct: number;
  therapistId: string;
  serviceId: string;
  notes: string | null;
}

/** MANAGER only: approve applies diff + recomputes payout; reject keeps original. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("edit_request:review");
    const { id } = await context.params;
    const input = await parseJson(request, editRequestReviewSchema);

    const result = await prisma.$transaction(async (tx) => {
      const req = await tx.workLogEditRequest.findUnique({ where: { id } });
      if (!req) throw new HttpError(404, "Edit request not found");
      if (req.status !== "PENDING_MANAGER_APPROVAL") {
        throw new HttpError(409, "Edit request has already been reviewed");
      }
      const log = await tx.serviceWorkLog.findUnique({ where: { id: req.workLogId } });
      if (!log) throw new HttpError(404, "Work log not found");
      const locked = await tx.payrollRun.findFirst({
        where: {
          branchId: log.branchId,
          ethiopianYear: log.ethiopianYear,
          ethiopianMonth: log.ethiopianMonth,
          status: "LOCKED",
        },
      });
      if (locked) throw new HttpError(409, "Cannot edit a work log in a locked payroll cycle");

      if (input.decision === "REJECTED") {
        const rejected = await tx.workLogEditRequest.update({
          where: { id },
          data: {
            status: "REJECTED",
            reviewedById: user.id,
            reviewedAt: new Date(),
            reviewNote: input.note ?? null,
          },
        });
        return { request: rejected, workLog: log, before: null, after: null };
      }

      const afterData = req.newDataJson as unknown as ProposedData;
      const recomputedCommission = computeCommission(afterData.priceEtb, afterData.commissionPct);
      const before = {
        priceEtb: decimalToNumber(log.priceEtb),
        commissionPct: decimalToNumber(log.commissionPct),
        commissionAmount: decimalToNumber(log.commissionAmount),
        therapistId: log.therapistId,
        serviceId: log.serviceId,
        notes: log.notes,
      };
      const after = {
        ...afterData,
        commissionAmount: recomputedCommission,
      };
      const updatedLog = await tx.serviceWorkLog.update({
        where: { id: log.id },
        data: {
          priceEtb: new Prisma.Decimal(after.priceEtb),
          commissionPct: new Prisma.Decimal(after.commissionPct),
          commissionAmount: new Prisma.Decimal(recomputedCommission),
          therapistId: after.therapistId,
          serviceId: after.serviceId,
          notes: after.notes,
        },
      });
      const approved = await tx.workLogEditRequest.update({
        where: { id },
        data: {
          status: "APPROVED",
          reviewedById: user.id,
          reviewedAt: new Date(),
          reviewNote: input.note ?? null,
        },
      });
      return { request: approved, workLog: updatedLog, before, after };
    });

    await writeAuditLog({
      actor: user,
      action: `EDIT_REQUEST.${input.decision}`,
      entityType: "WorkLogEditRequest",
      entityId: id,
      branchId: result.workLog.branchId,
      before: result.before ?? undefined,
      after: result.after
        ? { ...result.after, reviewNote: input.note ?? null }
        : { reviewNote: input.note ?? null },
    });
    return NextResponse.json({ editRequest: result.request, workLog: result.workLog });
  });
}
