"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useBranchSelection } from "@/components/branch-context";
import { BranchBookLink } from "@/components/branch-aware-link";
import {
  BRANCH_CODES,
  BRANCH_META,
  homepageServiceVisible,
  localized,
  type BranchCode,
} from "@/lib/branches";
import { categoryLabel, t, type Locale } from "@/lib/i18n";
import { formatETB } from "@/lib/format";

export type CatalogServiceInput = {
  id: string;
  slug: string;
  nameEn: string;
  nameAm: string | null;
  descriptionEn: string | null;
  descriptionAm: string | null;
  category: string;
  durationMinutes: number;
  branchServices: Array<{
    branchId: string;
    branchCode: string;
    priceEtb: number;
    isApprovedAddOn: boolean;
  }>;
};

type GroupDef = {
  key: string;
  title: { en: string; am: string };
  subtitle: { en: string; am: string };
  filter: (category: string, isApprovedAddOn: boolean) => boolean;
};

const SPA_GROUPS: GroupDef[] = [
  {
    key: "physical",
    title: { en: "Physical Therapies", am: "የፊዚካል ሕክምናዎች" },
    subtitle: { en: "Physiotherapy, Sports Therapy, Cupping Therapy", am: "ፊዚዮቴራፒ፣ የስፖርት ሕክምና፣ የኩፒንግ ሕክምና" },
    filter: (c) => c === "PHYSICAL_THERAPY",
  },
  {
    key: "massage",
    title: { en: "Massage Treatments", am: "የማሳጅ ሕክምናዎች" },
    subtitle: {
      en: "Hot stone, Swedish, Deep Tissue and Traditional Massage",
      am: "የሙቅ ድንጋይ፣ ስዊድን፣ ዲፕ ቲሹና ባህላዊ ማሳጅ",
    },
    filter: (c) => c === "MASSAGE",
  },
  {
    key: "mindbody",
    title: { en: "Mind-Body Practices", am: "የአእምሮና ሰውነት ልምምዶች" },
    subtitle: { en: "Yoga, Reflexology and EFT", am: "ዮጋ፣ ሪፍሌክሶሎጂ እና EFT" },
    filter: (c) => c === "MIND_BODY" || c === "REFLEXOLOGY",
  },
];

const REFLEX_GROUPS: GroupDef[] = [
  {
    key: "reflexology",
    title: { en: "Reflexology Treatments", am: "የሪፍሌክሶሎጂ ሕክምናዎች" },
    subtitle: { en: "Dedicated reflex point therapies", am: "የተዘጋጁ የሪፍሌክስ ነጥብ ሕክምናዎች" },
    filter: (c) => c === "REFLEXOLOGY",
  },
  {
    key: "addons",
    title: { en: "Approved Add-Ons", am: "የጸደቁ ተጨማሪ አገልግሎቶች" },
    subtitle: { en: "Aromatic enhancements for your session", am: "ለክፍለ ጊዜዎ የሚወሰዱ የአየር ጸጋ ተጨማሪዎች" },
    filter: (c, addon) => c !== "REFLEXOLOGY" && addon,
  },
];

export function BranchServicesSection({
  locale: serverLocale,
  services,
  branchIds,
}: {
  locale: Locale;
  services: CatalogServiceInput[];
  branchIds?: Partial<Record<BranchCode, string>>;
}) {
  const ctx = useBranchSelection();
  const branch: BranchCode = ctx?.branch ?? "FULL_SPA";
  const locale: Locale = ctx?.locale ?? serverLocale;

  const view = useMemo(() => {
    return services
      .map((s) => {
        const bs = s.branchServices.find((b) => b.branchCode === branch);
        if (!bs) return null;
        const matches = homepageServiceVisible(branch, {
          category: s.category,
          durationMinutes: s.durationMinutes,
          isApprovedAddOn: bs.isApprovedAddOn,
        });
        if (!matches) return null;
        return { service: s, price: bs.priceEtb, isApprovedAddOn: bs.isApprovedAddOn };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [services, branch]);

  const groups = branch === "FULL_SPA" ? SPA_GROUPS : REFLEX_GROUPS;
  const meta = BRANCH_META[branch];
  const targetBranchId = branchIds?.[branch];

  return (
    <section id="services" className="scroll-mt-24 border-b border-[var(--line)] bg-[#fcfcfb]">
      <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="section-kicker">{t("services", locale)}</p>
            <h2 key={`${branch}-svc-title`} className="hero3d-copy-enter font-display mt-4 text-4xl tracking-tight text-[#275016] sm:text-5xl">
              {branch === "FULL_SPA"
                ? locale === "am"
                  ? "የሰውነትዎን ኃይል እስከ ፍጻሜ ያውጡ!"
                  : "Get the best you can out of your body!"
                : locale === "am"
                  ? "በእግር የሚጀምር የሙሉ ሰውነት ሚዛን"
                  : "Whole-body balance, starting at the soles."}
            </h2>
            <p className="ethiopic mt-3 text-sm leading-7 text-[var(--ink-muted)]">
              {localized(meta.name, locale)} · {localized(meta.detail, locale)}
            </p>
          </div>

          <div
            role="group"
            aria-label={t("selectBranch", locale)}
            className="inline-flex items-center border border-[#d9d2c3] bg-[#f2efe8] p-1"
          >
            {BRANCH_CODES.map((code) => {
              const active = branch === code;
              return (
                <button
                  key={code}
                  type="button"
                  data-services-branch={code}
                  aria-pressed={active}
                  onClick={() => ctx?.setBranch(code)}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] transition-colors duration-300 ${
                    active ? "bg-[#095d40] text-white" : "text-[#275016] hover:bg-white"
                  }`}
                >
                  {localized(BRANCH_META[code].short, locale)}
                </button>
              );
            })}
          </div>
        </div>

        <div
          key={branch}
          className={`hero3d-panel-enter mt-12 ${branch === "FULL_SPA" ? "grid gap-8 lg:grid-cols-3" : "grid gap-8 md:grid-cols-2"}`}
          data-service-catalog={branch}
        >
          {groups.map((group) => {
            const items = view.filter((v) => group.filter(v.service.category, v.isApprovedAddOn));
            if (branch === "REFLEXOLOGY_ONLY" && items.length === 0) return null;
            return (
              <div key={group.key} className="flex flex-col border-t-4 border-[#095d40] bg-[#f2efe8] p-6 sm:p-7">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-3xl font-semibold text-[#275016]">
                    {locale === "am" ? group.title.am : group.title.en}
                  </h3>
                  <span className="mt-1 shrink-0 text-[0.65rem] font-bold uppercase tracking-[0.1em] text-[#095d40]">
                    {categoryLabel(items[0]?.service.category ?? "REFLEXOLOGY", locale)}
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold uppercase tracking-[0.1em] leading-5 text-[#8a6d3b]">
                  {locale === "am" ? group.subtitle.am : group.subtitle.en}
                </p>

                <div className={`mt-6 grid gap-4 ${branch === "REFLEXOLOGY_ONLY" && group.key === "addons" ? "" : ""}`}>
                  {items.map(({ service: s, price }) => (
                    <div
                      key={s.id}
                      className="group flex flex-col justify-between border border-[#e3dccb] bg-white p-5 transition-colors hover:border-[#b69865]"
                      data-service-slug={s.slug}
                    >
                      <Link href={`/services/${s.slug}?lang=${locale}&branch=${branch}`} className="block">
                        <div className="flex items-start justify-between gap-3">
                          <h4 className="font-display text-2xl leading-tight font-semibold text-[#275016] group-hover:text-[#095d40]">
                            {locale === "am" ? s.nameAm ?? s.nameEn : s.nameEn}
                          </h4>
                          <span className="mt-1 shrink-0 text-xs font-bold text-[#b69865]">→</span>
                        </div>
                        <p className="mt-2 line-clamp-3 text-sm leading-6 text-[var(--ink-muted)]">
                          {locale === "am" ? s.descriptionAm ?? s.descriptionEn : s.descriptionEn}
                        </p>
                      </Link>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#efeae0] pt-3 text-xs">
                        <div className="flex flex-col gap-1">
                          <span className="text-[var(--ink-muted)]">
                            {s.durationMinutes} {t("minutes", locale)}
                          </span>
                          <span className="font-semibold text-[#095d40]">{formatETB(price)}</span>
                        </div>
                        <BranchBookLink
                          locale={locale}
                          branchCode={branch}
                          branchId={targetBranchId}
                          data-service-book={s.slug}
                          className="font-semibold text-[#275016] underline decoration-[#b69865] underline-offset-4 hover:text-[#095d40]"
                        >
                          {t("bookNow", locale)}
                        </BranchBookLink>
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && (
                    <p className="text-sm text-[var(--ink-muted)]">
                      {locale === "am" ? "አገልግሎቶች በቅርቡ ይጨመራሉ።" : "Our menu is being updated."}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {branch === "REFLEXOLOGY_ONLY" && (
          <div className="hero3d-panel-enter mt-8 flex flex-col items-start justify-between gap-4 border border-[#d9cdb8] bg-[#fff8f2] p-6 sm:flex-row sm:items-center">
            <p className="ethiopic max-w-3xl text-sm leading-7 text-[#42251d]">
              {locale === "am"
                ? "የሪፍሌክሶሎጂ ስቱዲዮ ሪፍሌክሶሎጂና የጸደቁ ተጨማሪ አገልግሎቶችን ብቻ ያቀርባል። ለማሳጅ፣ ለፊዚዮቴራፒ ወይም ለዮጋ መመዘኛዎን ወደ ሙሉ ስፓ ይቀይሩ።"
                : "Our Reflexology Studio is dedicated strictly to reflexology and approved add-ons. Switch to Full Spa to explore massage, physical therapies and mind-body practices."}
            </p>
            <button
              type="button"
              onClick={() => ctx?.setBranch("FULL_SPA")}
              className="btn-outline shrink-0 !px-4 !py-2.5 !text-sm"
            >
              {locale === "am" ? "ወደ ሙሉ ስፓ ይቀይሩ →" : "Explore Full Spa →"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
