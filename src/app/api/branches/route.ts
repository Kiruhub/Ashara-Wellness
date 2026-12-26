import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return withApiError(async () => {
    const branches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        id: true, code: true, nameEn: true, nameAm: true,
        addressEn: true, addressAm: true, phone: true,
        openHour: true, closeHour: true,
      },
    });
    return NextResponse.json({ branches });
  });
}
