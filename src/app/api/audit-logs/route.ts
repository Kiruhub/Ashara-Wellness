import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  return withApiError(async () => {
    await requireApiPermission("audit:read");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? undefined;
    const action = url.searchParams.get("action") ?? undefined;
    const logs = await prisma.auditLog.findMany({
      where: { ...(branchId ? { branchId } : {}), ...(action ? { action } : {}) },
      include: {
        actor: { select: { fullNameEn: true, role: true } },
        branch: { select: { code: true, nameEn: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ auditLogs: logs });
  });
}
