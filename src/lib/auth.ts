import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { prisma } from "./prisma";
import {
  HttpError,
  assertPermission,
  type Permission,
  type SessionUser,
} from "./rbac";

export const SESSION_COOKIE = "ashara_session";

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 24) {
    throw new Error("AUTH_SECRET must be set to a string of at least 24 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  const hours = Number(process.env.AUTH_SESSION_HOURS ?? "168");
  return new SignJWT({
    role: user.role,
    branchId: user.branchId,
    name: user.fullNameEn,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${Number.isFinite(hours) && hours > 0 ? hours : 168}h`)
    .sign(secretKey());
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const token = await signSessionToken(user);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Validates JWT signature/expiry AND reloads the user so disabled users cannot act. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub) return null;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        branchId: true,
        fullNameEn: true,
        fullNameAm: true,
        email: true,
        isActive: true,
      },
    });
    if (!user || !user.isActive) return null;
    return {
      id: user.id,
      role: user.role,
      branchId: user.branchId,
      fullNameEn: user.fullNameEn,
      fullNameAm: user.fullNameAm,
      email: user.email,
    };
  } catch {
    return null;
  }
}

/** Alias kept for compatibility with server components. */
export const getSession = getSessionUser;

/** Non-throwing variant for public layouts that must render even if DB is unavailable. */
export async function safeSessionUser(): Promise<SessionUser | null> {
  try {
    return await getSessionUser();
  } catch {
    return null;
  }
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, "Authentication required", "UNAUTHENTICATED");
  return user;
}

export async function requireApiPermission(permission: Permission): Promise<SessionUser> {
  const user = await requireSessionUser();
  assertPermission(user, permission);
  return user;
}

export function apiError(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 },
    );
  }
  console.error("[api]", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
