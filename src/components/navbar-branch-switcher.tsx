"use client";

import { useBranchSelection } from "@/components/branch-context";
import { BRANCH_CODES, BRANCH_META, localized } from "@/lib/branches";

/**
 * Segmented branch selector rendered in the navbar only when the homepage
 * BranchSelectionProvider is present. Returns null on all other routes.
 */
export function NavbarBranchSwitcher() {
  const ctx = useBranchSelection();
  if (!ctx) return null;

  return (
    <div
      role="group"
      aria-label={ctx.locale === "am" ? "ቅርንጫፍ ይምረጡ" : "Select a branch"}
      className="hidden xl:flex items-center border border-[var(--line)] bg-[#f2efe8] p-0.5"
    >
      {BRANCH_CODES.map((code) => {
        const active = ctx.branch === code;
        return (
          <button
            key={code}
            type="button"
            data-branch-code={code}
            aria-pressed={active}
            onClick={() => ctx.setBranch(code)}
            className={`px-3 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.12em] transition-colors duration-300 ${
              active
                ? "bg-[#095d40] text-white shadow-sm"
                : "text-[#275016] hover:bg-[#e7dbc4]/60"
            }`}
          >
            {localized(BRANCH_META[code].short, ctx.locale)}
          </button>
        );
      })}
    </div>
  );
}

/** Compact hero switcher always tied to the active branch. */
export function HeroBranchSwitcher({ className = "" }: { className?: string }) {
  const ctx = useBranchSelection();
  if (!ctx) return null;

  return (
    <div
      role="group"
      aria-label={ctx.locale === "am" ? "ቅርንጫፍ ይምረጡ" : "Select a branch"}
      className={`inline-flex items-center border border-white/25 bg-white/10 p-1 backdrop-blur-md ${className}`}
    >
      {BRANCH_CODES.map((code) => {
        const active = ctx.branch === code;
        return (
          <button
            key={code}
            type="button"
            data-hero-branch={code}
            aria-pressed={active}
            onClick={() => ctx.setBranch(code)}
            className={`px-3.5 py-2 text-[0.68rem] font-bold uppercase tracking-[0.14em] transition-all duration-300 sm:px-5 ${
              active
                ? "bg-[#f2efe8] text-[#095d40] shadow-md"
                : "text-white/80 hover:text-white"
            }`}
          >
            {localized(BRANCH_META[code].short, ctx.locale)}
          </button>
        );
      })}
    </div>
  );
}
