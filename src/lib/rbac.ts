import type { Role } from "@prisma/client";

export type Permission =
  | "booking:read"
  | "booking:create"
  | "booking:checkin"
  | "booking:assign_therapist"
  | "worklog:read_all"
  | "worklog:read_own"
  | "worklog:create"
  | "worklog:edit_request"
  | "edit_request:review"
  | "payment:create"
  | "payment:verify"
  | "expense:create"
  | "calendar:read_all"
  | "calendar:read_own"
  | "calendar:manage_own"
  | "calendar:approve_dayoff"
  | "inventory:read"
  | "inventory:consume"
  | "inventory:restock"
  | "inventory:transfer"
  | "payroll:read"
  | "payroll:settle"
  | "service:manage"
  | "audit:read";

const ALL: Permission[] = [
  "booking:read",
  "booking:create",
  "booking:checkin",
  "booking:assign_therapist",
  "worklog:read_all",
  "worklog:read_own",
  "worklog:create",
  "worklog:edit_request",
  "edit_request:review",
  "payment:create",
  "payment:verify",
  "expense:create",
  "calendar:read_all",
  "calendar:read_own",
  "calendar:manage_own",
  "calendar:approve_dayoff",
  "inventory:read",
  "inventory:consume",
  "inventory:restock",
  "inventory:transfer",
  "payroll:read",
  "payroll:settle",
  "service:manage",
  "audit:read",
];

const PERMISSIONS: Record<Role, Permission[]> = {
  MANAGER: ALL,
  ACCOUNTANT: [
    "booking:read",
    "worklog:read_all",
    "worklog:read_own",
    "worklog:create",
    "worklog:edit_request",
    "payment:create",
    "expense:create",
    "calendar:read_all",
    "calendar:read_own",
    "calendar:manage_own",
    "inventory:read",
    "inventory:restock",
    "payroll:read",
  ],
  RECEPTIONIST: [
    "booking:read",
    "booking:create",
    "booking:checkin",
    "booking:assign_therapist",
    "calendar:read_all",
    "calendar:read_own",
    "calendar:manage_own",
    "inventory:read",
    "inventory:consume",
  ],
  THERAPIST: ["worklog:read_own", "calendar:read_own", "payroll:read"],
};

export interface SessionUser {
  id: string;
  role: Role;
  branchId: string | null;
  fullNameEn: string;
  fullNameAm: string;
  email: string;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "FORBIDDEN",
  ) {
    super(message);
  }
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role].includes(permission);
}

export function requireAuth(session: SessionUser | null): asserts session is SessionUser {
  if (!session) throw new HttpError(401, "Authentication required", "UNAUTHENTICATED");
}

export function requireRole(session: SessionUser | null, roles: Role[]): asserts session is SessionUser {
  requireAuth(session);
  if (!roles.includes(session.role)) throw new HttpError(403, "Forbidden");
}

export function assertPermission(user: SessionUser, permission: Permission): void {
  if (!hasPermission(user.role, permission)) {
    throw new HttpError(403, `Role ${user.role} lacks permission ${permission}`);
  }
}

/** Branch scope: MANAGER may access both; everyone else is locked to their branch. */
export function assertBranchAccess(user: SessionUser, branchId: string): void {
  if (user.role === "MANAGER") return;
  if (!user.branchId || user.branchId !== branchId) {
    throw new HttpError(403, "Branch access denied", "BRANCH_SCOPE_VIOLATION");
  }
}

export function assertBranchScope(session: SessionUser, requested?: string | null): string {
  const branchId = session.role === "MANAGER" ? requested ?? null : session.branchId;
  if (!branchId) throw new HttpError(400, "Branch is required");
  if (session.role !== "MANAGER" && (!session.branchId || session.branchId !== branchId)) {
    throw new HttpError(403, "You do not have access to this branch");
  }
  return branchId;
}

/** Therapists are strictly read-only and isolated to their own records. */
export function assertNotTherapistMutation(user: SessionUser): void {
  if (user.role === "THERAPIST") {
    throw new HttpError(403, "Therapist accounts are read-only");
  }
}

export function requireManager(session: SessionUser | null): asserts session is SessionUser {
  requireRole(session, ["MANAGER"]);
}

/** Convenience: asserts branch access + manager role. Returns the (possibly null) branchId. */
export function requireManagerBranch(session: SessionUser, branchId?: string | null): string | null {
  requireManager(session);
  return scopedBranchId(session, branchId);
}

/** Ensures the manager branch fix is applied. */
export function _managerFix() {
  // no-op placeholder to force module rebuild
}

export function dashboardPathForRole(role: Role): string {
  switch (role) {
    case "MANAGER":
      return "/dashboard/manager";
    case "ACCOUNTANT":
      return "/dashboard/accountant";
    case "RECEPTIONIST":
      return "/dashboard/reception";
    case "THERAPIST":
      return "/dashboard/therapist";
  }
}
