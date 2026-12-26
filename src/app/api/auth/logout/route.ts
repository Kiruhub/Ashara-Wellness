import { NextResponse } from "next/server";
import { withApiError } from "@/lib/api";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";

export async function POST() {
  return withApiError(async () => {
    const user = await getSessionUser();
    if (user) {
      await writeAuditLog({
        actor: user,
        action: "AUTH.LOGOUT",
        entityType: "User",
        entityId: user.id,
        branchId: user.branchId,
      });
    }
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  });
}
