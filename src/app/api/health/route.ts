import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/db-fallback";
import { prisma } from "@/lib/prisma";
import { isAuthSecretConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Lightweight readiness probe; never exposes credentials or connection strings. */
export async function GET() {
  const configured = isDatabaseConfigured();
  let database = false;
  if (configured) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch (error) {
      console.error("[health] database check failed:", error);
    }
  }
  return NextResponse.json(
    {
      ok: database,
      database,
      authSecret: isAuthSecretConfigured(),
      storage: process.env.R2_BUCKET_NAME ? "r2" : "local",
    },
    { status: database ? 200 : 503 },
  );
}
