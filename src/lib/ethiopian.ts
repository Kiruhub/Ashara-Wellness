/**
 * Deterministic Ethiopian (Ge'ez) calendar conversion and payroll cycle utilities.
 *
 * Calendar facts used:
 *  - 13 months: months 1..12 have 30 days each; month 13 (Pagume) has 5 days,
 *    or 6 days in an Ethiopian leap year where `year % 4 === 3`.
 *  - Anchor: 1 Meskerem 2018 EC === 11 September 2025 GC (verified through
 *    cumulative year lengths; no reliance on host timezone or Intl implementation).
 *  - All Gregorian instants are normalised to UTC midnight. Booking wall-clock
 *    times are Addis Ababa (EAT, UTC+3) — see `eatSlotToUtc`.
 *
 * Settlement rule:
 *  - Months 1..12 settle on the 30th of that Ethiopian month (30 Meskerem, ...,
 *    30 Nehasie).
 *  - Pagume (month 13) has no 30th. Pagume work is tracked in its own cycle
 *    (`YYYY-13`) and locked together with the year-end settlement on
 *    1 Meskerem of `YYYY + 1`. See README "Edge cases".
 */

export const MS_PER_DAY = 86_400_000;
export const EAT_OFFSET_HOURS = 3;
export const EAT_OFFSET_MS = EAT_OFFSET_HOURS * 3_600_000;
export const ANCHOR_ETH_YEAR = 2018;
export const ANCHOR_GREGORIAN_MS = Date.UTC(2025, 8, 11); // 1 Meskerem 2018 EC

export type Lang = "en" | "am";

export const ETHIOPIAN_MONTHS = [
  { month: 1, en: "Meskerem", am: "መስከረም" },
  { month: 2, en: "Tikimt", am: "ጥቅምት" },
  { month: 3, en: "Hidar", am: "ኅዳር" },
  { month: 4, en: "Tahsas", am: "ታኅሣሥ" },
  { month: 5, en: "Tir", am: "ጥር" },
  { month: 6, en: "Yekatit", am: "የካቲት" },
  { month: 7, en: "Megabit", am: "መጋቢት" },
  { month: 8, en: "Miazia", am: "ሚያዝያ" },
  { month: 9, en: "Ginbot", am: "ግንቦት" },
  { month: 10, en: "Sene", am: "ሰኔ" },
  { month: 11, en: "Hamle", am: "ሐምሌ" },
  { month: 12, en: "Nehasie", am: "ነሐሴ" },
  { month: 13, en: "Pagume", am: "ጳጉሜን" },
] as const;

export interface EthiopianDate {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (1..5/6 for Pagume)
}

export interface EthiopianCycle {
  year: number;
  month: number;
  key: string; // "2019-03"
}

export interface CycleBounds {
  start: Date;
  end: Date; // exclusive
  settlementDate: Date;
  isPagume: boolean;
  isPagumeFoldedIntoNextYear: boolean;
}

export function isEthiopianLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function daysInEthiopianMonth(year: number, month: number): number {
  assertMonth(month);
  if (month === 13) return isEthiopianLeapYear(year) ? 6 : 5;
  return 30;
}

export function daysInEthiopianYear(year: number): number {
  return isEthiopianLeapYear(year) ? 366 : 365;
}

function assertMonth(month: number): void {
  if (!Number.isInteger(month) || month < 1 || month > 13) {
    throw new RangeError(`Invalid Ethiopian month: ${month}`);
  }
}

export function assertEthiopianDate(date: EthiopianDate): void {
  if (!Number.isInteger(date.year) || date.year < 1) {
    throw new RangeError(`Invalid Ethiopian year: ${date.year}`);
  }
  assertMonth(date.month);
  const maxDay = daysInEthiopianMonth(date.year, date.month);
  if (!Number.isInteger(date.day) || date.day < 1 || date.day > maxDay) {
    throw new RangeError(
      `Invalid day ${date.day} for ${date.year}-${date.month} (max ${maxDay})`,
    );
  }
}

function utcMidnightMs(input: Date | string | number): number {
  const ms = input instanceof Date ? input.getTime() : new Date(input).getTime();
  if (!Number.isFinite(ms)) throw new RangeError("Invalid date");
  return Math.floor(ms / MS_PER_DAY) * MS_PER_DAY;
}

/** UTC midnight of 1 Meskerem of `year`, relative to the verified anchor. */
export function ethiopianYearStartMs(year: number): number {
  if (!Number.isInteger(year) || year < 1) {
    throw new RangeError(`Invalid Ethiopian year: ${year}`);
  }
  const direction = year >= ANCHOR_ETH_YEAR ? 1 : -1;
  let days = 0;
  const from = Math.min(year, ANCHOR_ETH_YEAR);
  const to = Math.max(year, ANCHOR_ETH_YEAR);
  for (let y = from; y < to; y++) {
    days += daysInEthiopianYear(y);
  }
  return ANCHOR_GREGORIAN_MS + direction * days * MS_PER_DAY;
}

export function ethiopianToGregorian(date: EthiopianDate): Date {
  assertEthiopianDate(date);
  const dayOfYear =
    (date.month <= 12 ? (date.month - 1) * 30 + date.day : 360 + date.day);
  return new Date(ethiopianYearStartMs(date.year) + (dayOfYear - 1) * MS_PER_DAY);
}

export function ethiopianToISODate(date: EthiopianDate): string {
  return ethiopianToGregorian(date).toISOString().slice(0, 10);
}

export function gregorianToEthiopian(input: Date | string | number): EthiopianDate {
  const ms = utcMidnightMs(input);
  const diffDays = Math.round((ms - ANCHOR_GREGORIAN_MS) / MS_PER_DAY);
  let year = ANCHOR_ETH_YEAR;
  let remaining = diffDays;

  // Walk year-by-year from the anchor (deterministic, < 200 iterations for any real date).
  while (remaining < 0) {
    year -= 1;
    remaining += daysInEthiopianYear(year);
  }
  while (remaining >= daysInEthiopianYear(year)) {
    remaining -= daysInEthiopianYear(year);
    year += 1;
  }

  const month = remaining < 360 ? Math.floor(remaining / 30) + 1 : 13;
  const day = month === 13 ? remaining - 360 + 1 : (remaining % 30) + 1;
  return { year, month, day };
}

export function cycleKey(year: number, month: number): string {
  assertMonth(month);
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseCycleKey(key: string): Pick<EthiopianCycle, "year" | "month"> {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) throw new RangeError(`Invalid cycle key: ${key}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  assertMonth(month);
  return { year, month };
}

export function getCycleForDate(input: Date | string | number): EthiopianCycle {
  const eth = gregorianToEthiopian(input);
  return { year: eth.year, month: eth.month, key: cycleKey(eth.year, eth.month) };
}

/**
 * Settlement date for a cycle:
 *  - months 1..12: the 30th of that Ethiopian month
 *  - month 13 (Pagume): 1 Meskerem of the following year (no 30th day exists)
 */
export function getSettlementDate(year: number, month: number): Date {
  assertMonth(month);
  if (month === 13) {
    return ethiopianToGregorian({ year: year + 1, month: 1, day: 1 });
  }
  return ethiopianToGregorian({ year, month, day: 30 });
}

export function getCycleBounds(year: number, month: number): CycleBounds {
  const start = ethiopianToGregorian({ year, month, day: 1 });
  const end =
    month < 13
      ? ethiopianToGregorian({ year, month: month + 1, day: 1 })
      : ethiopianToGregorian({ year: year + 1, month: 1, day: 1 });
  return {
    start,
    end,
    settlementDate: getSettlementDate(year, month),
    isPagume: month === 13,
    isPagumeFoldedIntoNextYear: month === 13,
  };
}

/** A cycle is settleable only on/after its 30th-day (or Pagume year-end) cutoff. */
export function isSettlementDue(
  year: number,
  month: number,
  now: Date | string | number = new Date(),
): boolean {
  return utcMidnightMs(now) >= utcMidnightMs(getSettlementDate(year, month));
}

/**
 * Returns settleable cycles in a window ending at `now` (current + previous
 * Ethiopian year) so the manager can lock any missed month as well as the active one.
 */
export function getSettleableCycles(now: Date | string | number = new Date()): CycleBounds[] {
  const eth = gregorianToEthiopian(now);
  const result: CycleBounds[] = [];
  for (let year = eth.year - 1; year <= eth.year; year++) {
    for (let month = 1; month <= 13; month++) {
      if (isSettlementDue(year, month, now)) {
        result.push(getCycleBounds(year, month));
      }
    }
  }
  return result;
}

export function monthName(month: number, lang: Lang = "en"): string {
  assertMonth(month);
  return ETHIOPIAN_MONTHS[month - 1][lang];
}

export function formatEthiopianDate(
  input: Date | string | EthiopianDate | number,
  lang: Lang = "en",
): string {
  const eth =
    typeof input === "object" && !(input instanceof Date) && "month" in input
      ? input
      : gregorianToEthiopian(input);
  return `${eth.day} ${monthName(eth.month, lang)} ${eth.year}`;
}

export function formatEthiopianCycle(
  year: number,
  month: number,
  lang: Lang = "en",
): string {
  return `${monthName(month, lang)} ${year} EC`;
}

/** Convert an Addis Ababa (EAT, UTC+3) local wall-clock slot to a UTC Date. */
export function eatSlotToUtc(gregorianDateYmd: string, hhmm: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gregorianDateYmd) || !/^\d{2}:\d{2}$/.test(hhmm)) {
    throw new RangeError("Expected YYYY-MM-DD and HH:MM");
  }
  const [y, m, d] = gregorianDateYmd.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  if (hh > 23 || mm > 59) throw new RangeError("Invalid time");
  return new Date(Date.UTC(y, m - 1, d, hh - EAT_OFFSET_HOURS, mm));
}

export function utcToEatSlots(date: Date): { ymd: string; hhmm: string } {
  const shifted = new Date(date.getTime() + EAT_OFFSET_MS);
  return {
    ymd: shifted.toISOString().slice(0, 10),
    hhmm: shifted.toISOString().slice(11, 16),
  };
}

/** Ethiopian cycle for an instant as observed in Addis Ababa (EAT, UTC+3). */
export function getEthiopianCycleAtEat(instant: Date | string | number): EthiopianCycle {
  const ms = instant instanceof Date ? instant.getTime() : new Date(instant).getTime();
  if (!Number.isFinite(ms)) throw new RangeError("Invalid date");
  return getCycleForDate(ms + EAT_OFFSET_MS);
}

/** Local Ethiopian date now helper (UTC midnight of today in EAT). */
export function eatTodayUtcMidnight(now: Date = new Date()): Date {
  return new Date(utcMidnightMs(now.getTime() + EAT_OFFSET_MS));
}

/** Human-readable Ethiopian month label used across dashboards. */
export function ethiopianMonthLabel(month: number, lang: Lang = "en"): string {
  return monthName(month, lang);
}

/**
 * Settlement period descriptor for a single Ethiopian month.
 * Months 1..12 settle on the 30th; Pagume (13) settles at year-end on its last day (5 or 6).
 */
export function getSettlementPeriod(year: number, month: number) {
  const lastDay = daysInEthiopianMonth(year, month);
  const mm = String(month).padStart(2, "0");
  return {
    year,
    month,
    label: `${monthName(month, "en")} ${year} EC`,
    periodStartEt: `${year}-${mm}-01`,
    periodEndEt: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
    settlementDay: lastDay,
    isPagume: month === 13,
    cutoffDate: getSettlementDate(year, month),
  };
}
