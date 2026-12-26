import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { paymentVerifySchema } from "@/lib/validation";

/** MANAGER only: UNVERIFIED -> VERIFIED / FLAGGED, with immutable audit entry. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withApiError(async () => {
    const user = await requireApiPermission("payment:verify");
    const { id } = await context.params;
    const input = await parseJson(request, paymentVerifySchema);
    const existing = await prisma.payment.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Payment not found");
    if (existing.method !== "TRANSFER" || !existing.screenshotKey) {
      throw new HttpError(400, "Only TRANSFER payments with a screenshot can be verified");
    }
    const updated = await prisma.payment.update({
      where: { id },
      data: {
        verificationStatus: input.status,
        verifiedById: user.id,
        verifiedAt: new Date(),
        verificationNote: input.note ?? null,
      },
    });
    await writeAuditLog({
      actor: user,
      action: `PAYMENT.${input.status}`,
      entityType: "Payment",
      entityId: id,
      branchId: existing.branchId,
      before: { verificationStatus: existing.verificationStatus },
      after: { verificationStatus: updated.verificationStatus, note: input.note ?? null },
    });
    return NextResponse.json({ payment: updated });
  });
}
