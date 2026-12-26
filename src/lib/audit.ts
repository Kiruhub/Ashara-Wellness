import type { Prisma, Role } from "@prisma/client";
import { prisma } from "./prisma";
import type { SessionUser } from "./rbac";

export interface AuditInput {
  actor?: SessionUser | null;
  actorRole?: Role;
  action: string;
  entityType: string;
  entityId?: string;
  branchId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
}

/** Append-only audit record. Never expose update/delete endpoints for AuditLog. */
export async function writeAuditLog(input: AuditInput) {
  return prisma.auditLog.create({
    data: {
      actorId: input.actor?.id ?? null,
      actorRole: input.actorRole ?? input.actor?.role ?? "MANAGER",
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      branchId: input.branchId ?? null,
      beforeJson: input.before,
      afterJson: input.after,
      metadata: input.metadata,
    },
  });
}

export function decimalToNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}
