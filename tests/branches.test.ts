import { describe, expect, it } from "vitest";
import {
  buildBookHref,
  homepageServiceVisible,
  localized,
  resolveBranchCode,
  serviceMatchesBranch,
  beatsForBranch,
  zonesForBranch,
  BRANCH_META,
} from "@/lib/branches";

describe("branch helpers", () => {
  it("resolves branch codes case-insensitively and defaults to FULL_SPA", () => {
    expect(resolveBranchCode("REFLEXOLOGY_ONLY")).toBe("REFLEXOLOGY_ONLY");
    expect(resolveBranchCode("reflexology_only")).toBe("REFLEXOLOGY_ONLY");
    expect(resolveBranchCode("FULL_SPA")).toBe("FULL_SPA");
    expect(resolveBranchCode(undefined)).toBe("FULL_SPA");
    expect(resolveBranchCode("unknown-id")).toBe("FULL_SPA");
  });

  it("mirrors /book catalog filtering for both branches", () => {
    expect(
      serviceMatchesBranch("FULL_SPA", { category: "MASSAGE", durationMinutes: 60 }),
    ).toBe(true);
    expect(
      serviceMatchesBranch("REFLEXOLOGY_ONLY", { category: "MASSAGE", durationMinutes: 60 }),
    ).toBe(false);
    expect(
      serviceMatchesBranch("REFLEXOLOGY_ONLY", { category: "REFLEXOLOGY", durationMinutes: 45 }),
    ).toBe(true);
    expect(
      serviceMatchesBranch("REFLEXOLOGY_ONLY", {
        category: "ADDON",
        durationMinutes: 15,
        isApprovedAddOn: true,
      }),
    ).toBe(true);
    expect(
      serviceMatchesBranch("REFLEXOLOGY_ONLY", {
        category: "ADDON",
        durationMinutes: 15,
        isApprovedAddOn: false,
      }),
    ).toBe(false);
    expect(
      serviceMatchesBranch("REFLEXOLOGY_ONLY", {
        category: "RETAIL",
        durationMinutes: 0,
        isApprovedAddOn: true,
      }),
    ).toBe(false);
    expect(
      homepageServiceVisible("FULL_SPA", { category: "ADDON", durationMinutes: 15, isApprovedAddOn: true }),
    ).toBe(false);
    expect(
      homepageServiceVisible("REFLEXOLOGY_ONLY", { category: "ADDON", durationMinutes: 15, isApprovedAddOn: true }),
    ).toBe(true);
  });

  it("builds branch-aware booking links and localized copy", () => {
    expect(buildBookHref("am", "REFLEXOLOGY_ONLY")).toBe("/book?lang=am&branch=REFLEXOLOGY_ONLY");
    expect(buildBookHref("en", "FULL_SPA", "branch-id-1")).toBe("/book?lang=en&branch=branch-id-1");
    expect(localized(BRANCH_META.FULL_SPA.short, "am")).toBe("ሙሉ ስፓ");
    expect(localized(BRANCH_META.REFLEXOLOGY_ONLY.short, "am")).toBe("ሪፍሌክሶሎጂ");
  });

  it("provides bilingual scroll beats and interactive zones per branch", () => {
    expect(beatsForBranch("FULL_SPA").map((b) => b.id)).toEqual(["arrival", "upper-back", "shoulders", "flow"]);
    expect(beatsForBranch("REFLEXOLOGY_ONLY").map((b) => b.id)).toEqual(["heel", "arch", "ball", "toes"]);
    expect(zonesForBranch("REFLEXOLOGY_ONLY").map((z) => z.id)).toEqual(["toes", "ball", "arch", "heel"]);
    for (const z of zonesForBranch("FULL_SPA")) {
      expect(z.label.am.length).toBeGreaterThan(0);
      expect(z.benefit.en.length).toBeGreaterThan(0);
    }
  });
});
