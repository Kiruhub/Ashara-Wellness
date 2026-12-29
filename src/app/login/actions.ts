"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isAuthSecretConfigured, verifyPassword, setSessionCookie } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { dashboardPathForRole, type SessionUser } from "@/lib/rbac";
import { loginSchema } from "@/lib/validation";

export async function loginAction(_prev: { error?: string } | undefined, formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Invalid email or password." };

  if (!isAuthSecretConfigured()) {
    return {
      error:
        "Sign-in is not configured on Vercel yet (AUTH_SECRET is missing). In Vercel → Project → Settings → Environment Variables, add AUTH_SECRET (24+ characters) for Production, then click Redeploy.",
    };
  }

  const { email, password } = parsed.data;
  let destination = "/dashboard";
  try {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) return { error: "Invalid email or password." };
    if (!(await verifyPassword(password, user.passwordHash))) {
      return { error: "Invalid email or password." };
    }

    const sessionUser: SessionUser = {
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
    destination = dashboardPathForRole(user.role);
  } catch (error) {
    console.error("[login] sign-in failed:", error);
    return { error: "Unable to sign in right now (server or database error). Please try again in a moment." };
  }

  redirect(destination);
}
