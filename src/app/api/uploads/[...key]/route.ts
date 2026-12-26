import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { getStorage } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  return withApiError(async () => {
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Authentication required");
    const { key: parts } = await context.params;
    const key = parts.join("/");
    const proof = await prisma.uploadedProof.findUnique({ where: { key } });
    if (!proof) throw new HttpError(404, "Screenshot not found");
    if (user.role === "THERAPIST") throw new HttpError(403, "Access denied");
    if (user.role !== "MANAGER" &&
        proof.branchId !== user.branchId &&
        proof.uploadedById !== user.id) {
      throw new HttpError(403, "Branch access denied");
    }
    const { body, contentType } = await getStorage().get(key);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
