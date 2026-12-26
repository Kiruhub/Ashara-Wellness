import { z } from "zod";

const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date");
const etb = z.coerce.number().finite().positive().max(1_000_000);
const pct = z.coerce.number().finite().min(0).max(100);

export const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

export const publicBookingSchema = z.object({
  branchId: z.string().min(1),
  serviceId: z.string().min(1),
  therapistId: z.string().min(1).optional().nullable(),
  startAt: isoDate,
  guestName: z.string().trim().min(2).max(120),
  guestPhone: z.string().trim().min(6).max(40),
  guestEmail: z.string().email().max(200).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  source: z.enum(["ONLINE", "WALK_IN"]).optional(),
});

export const bookingUpdateSchema = z
  .object({
    status: z.enum(["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(),
    therapistId: z.string().min(1).nullable().optional(),
    notes: z.string().max(1000).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "No changes supplied");

export const uploadProofSchema = z.object({
  branchId: z.string().min(1),
});

export const paymentCreateSchema = z
  .object({
    branchId: z.string().min(1),
    bookingId: z.string().min(1).optional().nullable(),
    workLogId: z.string().min(1).optional().nullable(),
    amountEtb: etb,
    method: z.enum(["CASH", "TRANSFER"]),
    screenshotKey: z.string().min(1).optional().nullable(),
    paidAt: isoDate.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.method === "TRANSFER" && !value.screenshotKey) {
      ctx.addIssue({
        code: "custom",
        path: ["screenshotKey"],
        message: "A verified upload screenshot is mandatory for TRANSFER payments",
      });
    }
  });

export const paymentVerifySchema = z.object({
  status: z.enum(["VERIFIED", "FLAGGED"]),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const workLogCreateSchema = z.object({
  bookingId: z.string().min(1).optional().nullable(),
  branchId: z.string().min(1),
  serviceId: z.string().min(1),
  therapistId: z.string().min(1),
  priceEtb: etb,
  commissionPct: pct.optional(),
  completedAt: isoDate.optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const editRequestCreateSchema = z.object({
  workLogId: z.string().min(1),
  reason: z.string().trim().min(5, "A clear reason is required").max(2000),
  // Only these fields may be proposed in a diff; commission amount is recomputed.
  changes: z
    .object({
      priceEtb: etb.optional(),
      commissionPct: pct.optional(),
      therapistId: z.string().min(1).optional(),
      serviceId: z.string().min(1).optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, "At least one field must change"),
});

export const editRequestReviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const calendarEventSchema = z
  .object({
    userId: z.string().min(1).optional(),
    branchId: z.string().min(1).optional(),
    type: z.enum(["DAY_OFF", "PERSONAL_BOOKING"]),
    title: z.string().trim().max(160).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    startAt: isoDate,
    endAt: isoDate,
  })
  .refine((v) => Date.parse(v.endAt) > Date.parse(v.startAt), "endAt must be after startAt");

export const calendarApprovalSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export const expenseSchema = z.object({
  branchId: z.string().min(1),
  category: z.enum(["EXPENSE", "RESTOCK"]),
  amountEtb: etb,
  description: z.string().trim().min(3).max(1000),
  inventoryItemId: z.string().min(1).optional(),
  quantity: z.coerce.number().int().positive().optional(),
});

export const inventoryLogSchema = z.object({
  itemId: z.string().min(1),
  type: z.enum(["RESTOCK", "USED_FINISHED", "TRANSFER_OUT", "TRANSFER_IN"]),
  quantity: z.coerce.number().int().positive().max(100_000),
  bookingId: z.string().min(1).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

export const stockTransferSchema = z.object({
  itemId: z.string().min(1),
  toBranchId: z.string().min(1),
  quantity: z.coerce.number().int().positive().max(100_000),
  note: z.string().trim().max(500).optional().nullable(),
});

export const inventoryItemCreateSchema = z.object({
  branchId: z.string().min(1),
  sku: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(160),
  nameAm: z.string().trim().min(2).max(160),
  category: z.enum(["RETAIL", "CONSUMABLE"]),
  unit: z.string().trim().min(1).max(30).default("pcs"),
  quantityOnHand: z.coerce.number().int().min(0).default(0),
  reorderLevel: z.coerce.number().int().min(0).default(5),
  unitCostEtb: z.coerce.number().finite().min(0).default(0),
});

export const branchServiceSchema = z.object({
  branchId: z.string().min(1),
  serviceId: z.string().min(1),
  priceEtb: etb,
  commissionPct: pct,
  isAvailable: z.boolean().default(true),
  isApprovedAddOn: z.boolean().default(false),
});

export const payrollSettleSchema = z.object({
  ethiopianYear: z.coerce.number().int().min(2000).max(2200),
  ethiopianMonth: z.coerce.number().int().min(1).max(13),
  branchId: z.string().min(1),
});
