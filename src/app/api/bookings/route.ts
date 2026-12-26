import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { createBooking } from "@/lib/booking";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, assertPermission, HttpError } from "@/lib/rbac";

export async function GET(request: Request) {
  return withApiError(async () => {
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Authentication required");
    assertPermission(user, "booking:read");
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId") ?? user.branchId ?? undefined;
    if (branchId && user.role !== "MANAGER") assertBranchAccess(user, branchId);

    const bookings = await prisma.booking.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(user.role !== "MANAGER" && user.branchId ? { branchId: user.branchId } : {}),
      },
      include: {
        branch: { select: { id: true, code: true, nameEn: true, nameAm: true } },
        service: { select: { id: true, slug: true, nameEn: true, nameAm: true, durationMinutes: true, category: true } },
        therapist: { select: { id: true, fullNameEn: true, fullNameAm: true } },
        payments: { select: { id: true, amountEtb: true, method: true, verificationStatus: true } },
      },
      orderBy: { startAt: "asc" },
      take: 200,
    });
    return NextResponse.json({ bookings });
  });
}

export async function POST(request: Request) {
  return withApiError(async () => {
    const user = await getSessionUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400, "Invalid JSON body", "INVALID_JSON");
    }
    const booking = await createBooking(body, user);
    return NextResponse.json({ booking }, { status: 201 });
  });
}
