"use client";

import { useBranchSelection } from "@/components/branch-context";
import { BranchBookLink } from "@/components/branch-aware-link";
import { BRANCH_META, localized, type BranchCode } from "@/lib/branches";
import { t, type Locale } from "@/lib/i18n";
import { BRAND_CONTACT } from "@/lib/brand";
import { formatHourRange } from "@/lib/format";

export type BranchCardInput = {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string | null;
  addressEn: string | null;
  addressAm: string | null;
  phone: string | null;
  openHour: number;
  closeHour: number;
};

export function BranchCards({
  locale: serverLocale,
  branches,
  counts,
}: {
  locale: Locale;
  branches: BranchCardInput[];
  counts: Partial<Record<BranchCode, number>>;
}) {
  const ctx = useBranchSelection();
  const active: BranchCode = ctx?.branch ?? "FULL_SPA";
  const locale: Locale = ctx?.locale ?? serverLocale;

  return (
    <section id="branches" className="scroll-mt-24 border-b border-[var(--line)] bg-[#f2efe8]">
      <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <p className="section-kicker">{t("branches", locale)}</p>
        <h2 className="font-display mt-5 text-4xl tracking-tight text-[#275016] sm:text-5xl">
          {locale === "am" ? "የሚፈልጉትን የእንክብካቤ ዓይነት ይምረጡ" : "Two ways to experience Ashara."}
        </h2>
        <p className="ethiopic mt-4 max-w-2xl text-sm leading-7 text-[var(--ink-muted)]">
          {locale === "am"
            ? "የሙሉ ስፓ ቅርንጫፍ ሙሉውን የሕክምና ሜኑ ያቀርባል፤ የሪፍሌክሶሎጂ ስቱዲዮ ደግሞ ለሪፍሌክሶሎጂና ለጸደቁ ተጨማሪ አገልግሎቶች ብቻ የተዘጋጀ ነው።"
            : "Our Full Spa offers the complete menu of physical therapies, massage treatments and mind-body practices, while our Reflexology Studio is dedicated strictly to reflexology and approved add-ons."}
        </p>

        <div className="mt-10 grid gap-8 md:grid-cols-2">
          {branches.map((b) => {
            const code: BranchCode = b.code === "REFLEXOLOGY_ONLY" ? "REFLEXOLOGY_ONLY" : "FULL_SPA";
            const isActive = active === code;
            const meta = BRANCH_META[code];
            return (
              <div
                key={b.id}
                data-branch-card={code}
                data-active={isActive ? "true" : "false"}
                className={`card flex flex-col justify-between p-8 transition-all duration-300 lg:p-10 ${
                  isActive ? "border-[#095d40] ring-2 ring-[#095d40]/20 shadow-lg" : "hover:border-[#b69865]"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className={`pill ${isActive ? "pill-green" : "pill-gold"}`}>
                      {isActive ? (locale === "am" ? "✓ የተመረጠ · " : "✓ Selected · ") : ""}
                      {localized(meta.short, locale)}
                    </span>
                    <span className="text-xs font-medium text-[#275016]">
                      {locale === "am" ? BRAND_CONTACT.hoursAm : BRAND_CONTACT.hoursEn}
                    </span>
                  </div>
                  <h3 className="font-display mt-6 text-3xl text-[#275016]">
                    {locale === "am" ? b.nameAm ?? b.nameEn : b.nameEn}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">
                    {locale === "am" ? b.addressAm ?? b.addressEn : b.addressEn}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#095d40]">{b.phone ?? BRAND_CONTACT.phoneDisplay}</p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">{formatHourRange(b.openHour, b.closeHour)}</p>
                  <p className="ethiopic mt-4 text-xs leading-6 text-[#275016]">{localized(meta.detail, locale)}</p>
                </div>
                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
                  <button
                    type="button"
                    data-branch-select-card={code}
                    onClick={() => {
                      ctx?.setBranch(code);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)] hover:text-[#095d40]"
                  >
                    {counts[code] ?? 0} {locale === "am" ? "ሊያዙ የሚችሉ አገልግሎቶች" : "bookable services"}
                    {!isActive && " · " + (locale === "am" ? "አሳይ" : "Preview")}
                  </button>
                  <BranchBookLink
                    locale={locale}
                    branchCode={code}
                    branchId={b.id}
                    className="btn-primary !px-4 !py-2.5 !text-[0.95rem]"
                  >
                    {t("bookNow", locale)}
                  </BranchBookLink>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
