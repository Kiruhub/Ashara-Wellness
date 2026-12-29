import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "ashara_session";

function getSecret() {
  for (const name of ["AUTH_SECRET", "JWT_SECRET", "SESSION_SECRET", "NEXTAUTH_SECRET"]) {
    const raw = process.env[name];
    if (typeof raw === "string" && raw.trim().length >= 24) {
      return new TextEncoder().encode(raw.trim());
    }
  }
  return null;
}

async function hasValidSession(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return false;
  const secret = getSecret();
  if (!secret) return false;
  try {
    await jwtVerify(token, secret);
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/dashboard")) {
    const ok = await hasValidSession(req);
    if (!ok) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }
  if (pathname === "/login") {
    const ok = await hasValidSession(req);
    if (ok) {
      const url = req.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};