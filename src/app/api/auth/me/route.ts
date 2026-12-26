import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return withApiError(async () => {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ user: null });
    const branch = user.branchId
      ? await prisma.branch.findUnique({ where: { id: user.branchId }, select: { id: true, code: true, nameEn: true, nameAm: true } })
      : null;
    return NextResponse.json({ user, branch });
  });
}
