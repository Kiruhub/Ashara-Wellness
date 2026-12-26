import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertBranchAccess, HttpError } from "@/lib/rbac";
import {
  getStorage,
  makeTransferProofKey,
  validateTransferProof,
} from "@/lib/storage";
import { prisma } from "@/lib/prisma";

/** Multipart bank transfer screenshot upload. Only ACCOUNTANT / MANAGER may upload. */
export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("payment:create");
    const form = await request.formData();
    const branchId = form.get("branchId");
    const file = form.get("file");
    if (typeof branchId !== "string" || !branchId) {
      throw new HttpError(400, "branchId is required", "VALIDATION_ERROR");
    }
    assertBranchAccess(user, branchId);
    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new HttpError(404, "Branch not found");
    if (!(file instanceof File)) {
      throw new HttpError(400, "Image file is required", "PROOF_REQUIRED");
    }

    const { buffer, contentType, extension } = await validateTransferProof(file);
    const key = makeTransferProofKey(branch.code, extension);
    await getStorage().put(key, buffer, contentType);
    const proof = await prisma.uploadedProof.create({
      data: {
        key,
        originalName: file.name.slice(0, 200),
        mimeType: contentType,
        sizeBytes: buffer.length,
        branchId,
        uploadedById: user.id,
      },
    });
    await writeAuditLog({
      actor: user,
      action: "UPLOAD.TRANSFER_PROOF",
      entityType: "UploadedProof",
      entityId: proof.id,
      branchId,
      after: { key, mimeType: contentType, sizeBytes: buffer.length },
    });
    return NextResponse.json(
      { proof: { key: proof.key, mimeType: proof.mimeType, sizeBytes: proof.sizeBytes, url: `/api/uploads/${proof.key}` } },
      { status: 201 },
    );
  });
}
