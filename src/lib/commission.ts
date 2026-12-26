import {
  getCycleBounds,
  getCycleForDate,
  getSettlementDate,
  isSettlementDue,
  type EthiopianCycle,
} from "./ethiopian";

/** Convert ETB to integer cents (basis of exact commission arithmetic). */
export function etbToCents(amount: number | string | { toString(): string }): number {
  return Math.round(Number(amount.toString()) * 100);
}

export function centsToEtb(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * commission_amount = price_etb * (commission_pct / 100), half-up to 2 decimals.
 * Uses integer basis points to avoid IEEE-754 drift (e.g. 1200 * 17.5% = 210.00).
 */
export function computeCommission(
  priceEtb: number | string | { toString(): string },
  commissionPct: number | string | { toString(): string },
): number {
  const priceCents = etbToCents(priceEtb);
  const pctBps = Math.round(Number(commissionPct.toString()) * 100);
  return centsToEtb(Math.round((priceCents * pctBps) / 10_000));
}

export interface CommissionEntry {
  id: string;
  therapistId: string;
  therapistName: string;
  branchId: string;
  priceEtb: number;
  commissionPct: number;
  commissionAmount: number;
  completedAt: Date | string;
  ethiopianYear: number;
  ethiopianMonth: number;
}

export interface CommissionGroup {
  cycle: EthiopianCycle;
  settlementDate: Date;
  isSettlementDue: boolean;
  isPagume: boolean;
  totalPriceEtb: number;
  totalCommissionEtb: number;
  serviceCount: number;
  byTherapist: Array<{
    therapistId: string;
    therapistName: string;
    serviceCount: number;
    totalPriceEtb: number;
    totalCommissionEtb: number;
  }>;
}

/** Group completed work logs by Ethiopian (year, month) and therapist. */
export function groupCommissionByCycle(
  entries: CommissionEntry[],
  now: Date = new Date(),
): CommissionGroup[] {
  const groups = new Map<string, CommissionGroup>();

  for (const entry of entries) {
    const cycle = getCycleForDate(entry.completedAt);
    const year = entry.ethiopianYear || cycle.year;
    const month = entry.ethiopianMonth || cycle.month;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const commission = computeCommission(entry.priceEtb, entry.commissionPct);

    let group = groups.get(key);
    if (!group) {
      const bounds = getCycleBounds(year, month);
      group = {
        cycle: { year, month, key },
        settlementDate: bounds.settlementDate,
        isSettlementDue: isSettlementDue(year, month, now),
        isPagume: month === 13,
        totalPriceEtb: 0,
        totalCommissionEtb: 0,
        serviceCount: 0,
        byTherapist: [],
      };
      groups.set(key, group);
    }

    group.totalPriceEtb = centsToEtb(etbToCents(group.totalPriceEtb) + etbToCents(entry.priceEtb));
    group.totalCommissionEtb = centsToEtb(
      etbToCents(group.totalCommissionEtb) + etbToCents(commission),
    );
    group.serviceCount += 1;

    let therapist = group.byTherapist.find((t) => t.therapistId === entry.therapistId);
    if (!therapist) {
      therapist = {
        therapistId: entry.therapistId,
        therapistName: entry.therapistName,
        serviceCount: 0,
        totalPriceEtb: 0,
        totalCommissionEtb: 0,
      };
      group.byTherapist.push(therapist);
    }
    therapist.serviceCount += 1;
    therapist.totalPriceEtb = centsToEtb(
      etbToCents(therapist.totalPriceEtb) + etbToCents(entry.priceEtb),
    );
    therapist.totalCommissionEtb = centsToEtb(
      etbToCents(therapist.totalCommissionEtb) + etbToCents(commission),
    );
  }

  return [...groups.values()].sort((a, b) => a.cycle.key.localeCompare(b.cycle.key));
}

export function getEstimatedCycle(now: Date = new Date()): {
  active: EthiopianCycle;
  settlementDate: Date;
  canSettleYet: boolean;
} {
  const active = getCycleForDate(now);
  return {
    active,
    settlementDate: getSettlementDate(active.year, active.month),
    canSettleYet: isSettlementDue(active.year, active.month, now),
  };
}
