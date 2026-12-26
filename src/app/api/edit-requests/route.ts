import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await requireApiPermission("worklog:read_own");
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const requests = await prisma.workLogEditRequest.findMany({
      where: {
        ...(status ? { status: status as never } : {}),
        ...(user.role === "MANAGER" ? {} : { workLog: { branchId: user.branchId ?? "" } }),
      },
      include: {
        workLog: {
          select: {
            id: true, branchId: true, completedAt: true,
            ethiopianYear: true, ethiopianMonth: true,
            service: { select: { nameEn: true, nameAm: true } },
            therapist: { select: { fullNameEn: true, fullNameAm: true } },
          },
        },
        submittedBy: { select: { id: true, fullNameEn: true, role: true } },
        reviewedBy: { select: { fullNameEn: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ editRequests: requests });
  });
}
