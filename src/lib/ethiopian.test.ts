import { describe, expect, it } from "vitest";
import {
  cycleKey,
  daysInEthiopianMonth,
  eatSlotToUtc,
  ethiopianToGregorian,
  ethiopianYearStartMs,
  formatEthiopianDate,
  getCycleBounds,
  getCycleForDate,
  getSettleableCycles,
  getSettlementDate,
  gregorianToEthiopian,
  isEthiopianLeapYear,
  isSettlementDue,
  parseCycleKey,
  utcToEatSlots,
} from "./ethiopian";
import { computeCommission, groupCommissionByCycle } from "./commission";

describe("Ethiopian calendar conversion (deterministic UTC)", () => {
  it("anchors 1 Meskerem 2018 EC to 11 September 2025 GC", () => {
    expect(ethiopianToGregorian({ year: 2018, month: 1, day: 1 }).toISOString()).toBe(
      "2025-09-11T00:00:00.000Z",
    );
    expect(gregorianToEthiopian("2025-09-11T00:00:00.000Z")).toEqual({
      year: 2018,
      month: 1,
      day: 1,
    });
  });

  it("handles Gregorian year boundary (before/after 11 September)", () => {
    expect(gregorianToEthiopian("2025-09-10T12:00:00.000Z")).toEqual({
      year: 2017,
      month: 13,
      day: 5,
    });
    expect(gregorianToEthiopian("2026-01-01T00:00:00.000Z")).toEqual({
      year: 2018,
      month: 4,
      day: 22,
    });
    expect(gregorianToEthiopian("2026-12-26T00:00:00.000Z")).toEqual({
      year: 2019,
      month: 4,
      day: 16,
    });
  });

  it("round-trips every day across 2016..2022 EC (includes leap Pagume)", () => {
    for (let year = 2016; year <= 2022; year++) {
      for (let month = 1; month <= 13; month++) {
        const days = daysInEthiopianMonth(year, month);
        expect(days).toBe(month === 13 ? (isEthiopianLeapYear(year) ? 6 : 5) : 30);
        for (let day = 1; day <= days; day++) {
          const eth = { year, month, day };
          const greg = ethiopianToGregorian(eth);
          expect(gregorianToEthiopian(greg)).toEqual(eth);
        }
      }
    }
  });

  it("uses the 4-year leap rule and 6-day Pagume", () => {
    expect(isEthiopianLeapYear(2019)).toBe(true);
    expect(isEthiopianLeapYear(2018)).toBe(false);
    expect(daysInEthiopianMonth(2019, 13)).toBe(6);
    expect(daysInEthiopianMonth(2018, 13)).toBe(5);
    expect(ethiopianToGregorian({ year: 2019, month: 13, day: 6 }).toISOString()).toBe(
      "2027-09-11T00:00:00.000Z",
    );
    expect(ethiopianToGregorian({ year: 2020, month: 1, day: 1 }).toISOString()).toBe(
      "2027-09-12T00:00:00.000Z",
    );
  });

  it("rejects invalid Pagume days", () => {
    expect(() => ethiopianToGregorian({ year: 2018, month: 13, day: 6 })).toThrow(RangeError);
    expect(() => ethiopianToGregorian({ year: 2019, month: 13, day: 7 })).toThrow(RangeError);
    expect(() => ethiopianToGregorian({ year: 2019, month: 14, day: 1 })).toThrow(RangeError);
  });

  it("formats bilingual dates and cycle keys", () => {
    expect(formatEthiopianDate({ year: 2019, month: 5, day: 30 }, "en")).toBe("30 Tir 2019");
    expect(formatEthiopianDate({ year: 2019, month: 5, day: 30 }, "am")).toBe("30 ጥር 2019");
    expect(cycleKey(2019, 3)).toBe("2019-03");
    expect(parseCycleKey("2019-03")).toEqual({ year: 2019, month: 3 });
  });

  it("keeps epoch day arithmetic consistent across year start boundaries", () => {
    const start = ethiopianYearStartMs(2019);
    expect(start + 365 * 86_400_000).toBe(ethiopianYearStartMs(2020)); // 2019 is leap
    expect(ethiopianYearStartMs(2020) + 365 * 86_400_000).toBe(ethiopianYearStartMs(2021));
  });
});

describe("30th-day settlement and Pagume year-end", () => {
  it("settles months 1..12 on the 30th of the Ethiopian month", () => {
    // 30 Meskerem 2019 EC = 10 October 2026 GC
    expect(getSettlementDate(2019, 1).toISOString()).toBe("2026-10-10T00:00:00.000Z");
    expect(getCycleForDate("2026-10-10T00:00:00.000Z")).toEqual({
      year: 2019,
      month: 1,
      key: "2019-01",
    });
    expect(isSettlementDue(2019, 1, "2026-10-09T00:00:00.000Z")).toBe(false);
    expect(isSettlementDue(2019, 1, "2026-10-10T00:00:00.000Z")).toBe(true);
  });

  it("folds Pagume (month 13, no 30th) into 1 Meskerem of the next year", () => {
    const pagume = getCycleBounds(2019, 13);
    expect(pagume.isPagume).toBe(true);
    expect(pagume.isPagumeFoldedIntoNextYear).toBe(true);
    expect(pagume.start.toISOString()).toBe("2027-09-06T00:00:00.000Z");
    expect(pagume.end.toISOString()).toBe("2027-09-12T00:00:00.000Z");
    expect(pagume.settlementDate.toISOString()).toBe("2027-09-12T00:00:00.000Z");
    expect(isSettlementDue(2019, 13, "2027-09-11T00:00:00.000Z")).toBe(false);
    expect(isSettlementDue(2019, 13, "2027-09-12T00:00:00.000Z")).toBe(true);
  });

  it("does not expose future cycles as settleable", () => {
    // 15 October 2026 GC => 4 Tikimt 2019 EC; Tikimt 30 is 9 November 2026
    const cycles = getSettleableCycles("2026-10-15T00:00:00.000Z");
    const cycleStartKeys = cycles.map((c) =>
      cycleKey(gregorianToEthiopian(c.start).year, gregorianToEthiopian(c.start).month),
    );
    expect(cycleStartKeys).toContain("2019-01");
    expect(cycleStartKeys).not.toContain("2019-02"); // 30 Tikimt has not arrived
    expect(cycleStartKeys).not.toContain("2019-13"); // Pagume of 2019 is in the future
  });
});

describe("EAT (UTC+3) slot conversion", () => {
  it("converts Addis Ababa wall-clock slots to UTC instants", () => {
    expect(eatSlotToUtc("2026-10-10", "09:00").toISOString()).toBe("2026-10-10T06:00:00.000Z");
    expect(utcToEatSlots(eatSlotToUtc("2026-10-10", "14:30"))).toEqual({
      ymd: "2026-10-10",
      hhmm: "14:30",
    });
  });
});

describe("Commission engine", () => {
  it("calculates exact percentage commission without floating point drift", () => {
    expect(computeCommission(1200, 17.5)).toBe(210);
    expect(computeCommission(1500, 20)).toBe(300);
    expect(computeCommission(999, 12.5)).toBe(124.88); // 124.875 -> half-up
    expect(computeCommission(0, 30)).toBe(0);
  });

  it("groups by Ethiopian month and therapist across the 30th-day boundary", () => {
    const entries = [
      {
        id: "1",
        therapistId: "t1",
        therapistName: "Amina",
        branchId: "b1",
        priceEtb: 1200,
        commissionPct: 20,
        commissionAmount: 240,
        completedAt: "2026-10-09T08:00:00.000Z", // 29 Meskerem 2019
        ethiopianYear: 2019,
        ethiopianMonth: 1,
      },
      {
        id: "2",
        therapistId: "t1",
        therapistName: "Amina",
        branchId: "b1",
        priceEtb: 1000,
        commissionPct: 20,
        commissionAmount: 200,
        completedAt: "2026-10-10T08:00:00.000Z", // 1 Tikimt 2019
        ethiopianYear: 2019,
        ethiopianMonth: 2,
      },
      {
        id: "3",
        therapistId: "t2",
        therapistName: "Hana",
        branchId: "b2",
        priceEtb: 800,
        commissionPct: 25,
        commissionAmount: 200,
        completedAt: "2026-10-10T09:00:00.000Z",
        ethiopianYear: 2019,
        ethiopianMonth: 2,
      },
    ];
    const now = new Date("2026-10-15T00:00:00.000Z");
    const groups = groupCommissionByCycle(entries, now);
    expect(groups).toHaveLength(2);
    expect(groups[0].cycle.key).toBe("2019-01");
    expect(groups[0].totalCommissionEtb).toBe(240);
    expect(groups[0].isSettlementDue).toBe(true);
    expect(groups[1].cycle.key).toBe("2019-02");
    expect(groups[1].totalCommissionEtb).toBe(400);
    expect(groups[1].isSettlementDue).toBe(false); // 30 Tikimt has not arrived
    expect(groups[1].byTherapist).toHaveLength(2);
  });

  it("keeps Pagume work in its own cycle, settleable only on 1 Meskerem next year", () => {
    const groups = groupCommissionByCycle(
      [
        {
          id: "p1",
          therapistId: "t1",
          therapistName: "Amina",
          branchId: "b1",
          priceEtb: 600,
          commissionPct: 30,
          commissionAmount: 180,
          completedAt: "2027-09-08T08:00:00.000Z", // Pagume 2019
          ethiopianYear: 2019,
          ethiopianMonth: 13,
        },
      ],
      new Date("2027-09-10T00:00:00.000Z"),
    );
    expect(groups[0].cycle.key).toBe("2019-13");
    expect(groups[0].isPagume).toBe(true);
    expect(groups[0].isSettlementDue).toBe(false);
    expect(groups[0].settlementDate.toISOString()).toBe("2027-09-12T00:00:00.000Z");
  });
});
