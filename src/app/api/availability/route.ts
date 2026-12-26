import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { getSlotsForBranch } from "@/lib/booking";
import { HttpError } from "@/lib/rbac";

export async function GET(request: Request) {
  return withApiError(async () => {
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId");
    const serviceId = url.searchParams.get("serviceId");
    const date = url.searchParams.get("date"); // EAT YYYY-MM-DD
    const therapistId = url.searchParams.get("therapistId") ?? undefined;
    if (!branchId || !serviceId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpError(400, "branchId, serviceId and date (YYYY-MM-DD) are required");
    }
    const result = await getSlotsForBranch({ branchId, serviceId, date, therapistId });
    return NextResponse.json(result);
  });
}
