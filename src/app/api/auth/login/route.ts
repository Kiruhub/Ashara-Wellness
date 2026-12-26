import { NextResponse } from "next/server";
import { parseJson, withApiError } from "@/lib/api";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/rbac";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  return withApiError(async () => {
    const { email, password } = await parseJson(request, loginSchema);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
      throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }
    const sessionUser = {
      id: user.id,
      role: user.role,
      branchId: user.branchId,
      fullNameEn: user.fullNameEn,
      fullNameAm: user.fullNameAm,
      email: user.email,
    };
    await setSessionCookie(sessionUser);
    await writeAuditLog({
      actor: sessionUser,
      action: "AUTH.LOGIN",
      entityType: "User",
      entityId: user.id,
      branchId: user.branchId,
    });
    return NextResponse.json({ user: sessionUser });
  });
}
