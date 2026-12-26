import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import { paymentCreateSchema } from "@/lib/validation";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("payment:create");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? user.branchId ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);
    const verificationStatus = url.searchParams.get("status") ?? undefined;

    const payments = await prisma.payment.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(verificationStatus ? { verificationStatus: verificationStatus as never } : {}),
      },
      include: {
        branch: { select: { id: true, code: true, nameEn: true } },
        booking: { select: { reference: true, guestName: true } },
        recordedBy: { select: { fullNameEn: true } },
        verifiedBy: { select: { fullNameEn: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ payments });
  });
}

export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("payment:create");
    const input = await parseJson(request, paymentCreateSchema);
    assertBranchAccess(user, input.branchId);

    if (input.method === "TRANSFER" && !input.screenshotKey) {
      throw new HttpError(400, "TRANSFER payments require an uploaded screenshot", "PROOF_REQUIRED");
    }
    if (input.screenshotKey) {
      const proof = await prisma.uploadedProof.findUnique({ where: { key: input.screenshotKey } });
      if (!proof || proof.branchId !== input.branchId || proof.paymentId) {
        throw new HttpError(
          400,
          "Screenshot is invalid, from another branch, or already attached to a payment",
          "PROOF_INVALID",
        );
      }
    }

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          branchId: input.branchId,
          bookingId: input.bookingId ?? null,
          workLogId: input.workLogId ?? null,
          amountEtb: new Prisma.Decimal(input.amountEtb),
          method: input.method,
          screenshotKey: input.method === "TRANSFER" ? input.screenshotKey : null,
          screenshotMimeType: input.method === "TRANSFER" ? (await tx.uploadedProof.findUnique({ where: { key: input.screenshotKey! } }))?.mimeType : null,
          verificationStatus: input.method === "TRANSFER" ? "UNVERIFIED" : "NOT_APPLICABLE",
          recordedById: user.id,
          paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
        },
      });
      if (input.method === "TRANSFER" && input.screenshotKey) {
        await tx.uploadedProof.update({
          where: { key: input.screenshotKey },
          data: { paymentId: created.id },
        });
      }
      return created;
    });

    await writeAuditLog({
      actor: user,
      action: "PAYMENT.RECORD",
      entityType: "Payment",
      entityId: payment.id,
      branchId: payment.branchId,
      after: {
        amountEtb: payment.amountEtb.toString(),
        method: payment.method,
        screenshotKey: payment.screenshotKey,
        verificationStatus: payment.verificationStatus,
      },
    });
    return NextResponse.json({ payment }, { status: 201 });
  });
}
