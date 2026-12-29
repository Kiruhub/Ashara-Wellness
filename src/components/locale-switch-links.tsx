"use client";

import Link from "next/link";
import { useBranchSelection } from "@/components/branch-context";
import { buildHomeHref } from "@/lib/branches";
import type { Locale } from "@/lib/i18n";

/** EN / አማ toggle; preserves branch on the homepage, unchanged elsewhere. */
export function LocaleSwitchLinks({ locale }: { locale: Locale }) {
  const ctx = useBranchSelection();

  return (
    <div className="flex items-center border border-[var(--line)] text-[0.68rem] font-bold tracking-[0.14em]">
      {(["en", "am"] as const).map((code, idx) => {
        const active = (ctx?.locale ?? locale) === code;
        const href = ctx ? buildHomeHref(code, ctx.branch) : `?lang=${code}`;
        return (
          <Link
            key={code}
            href={href}
            data-locale={code}
            aria-current={active ? "true" : undefined}
            onClick={(e) => {
              if (ctx) {
                e.preventDefault();
                ctx.setLocale(code);
              }
            }}
            className={`${idx === 1 ? "border-l border-[var(--line)]" : ""} px-2.5 py-2 transition-colors ${
              active ? "bg-[#095d40] text-white" : "text-[#275016] hover:bg-[#f2efe8]"
            }`}
          >
            {code === "en" ? "EN" : "አማ"}
          </Link>
        );
      })}
    </div>
  );
}
