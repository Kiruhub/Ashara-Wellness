import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { categoryLabel, getLocale, t, type Locale } from "@/lib/i18n";
import { formatETB } from "@/lib/format";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DbNotice } from "@/components/db-notice";
import { safeDbRead } from "@/lib/db-fallback";

export const dynamic = "force-dynamic";

function nameOf(locale: Locale, en: string | null, am: string | null) {
  return locale === "am" ? am : en;
}

export default async function ServiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { slug } = await params;
  const { lang } = await searchParams;
  const locale = getLocale(lang);

  const result = await safeDbRead(
    "service.detail",
    () =>
      prisma.service.findUnique({
        where: { slug },
        include: {
          branchServices: {
            where: { isAvailable: true, branch: { isActive: true } },
            include: { branch: true },
          },
        },
      }),
    null,
  );
  if (!result.ok) {
    return (
      <div className="min-h-screen bg-[var(--paper)] flex flex-col">
        <SiteHeader locale={locale} />
        <main className="flex-1 px-6 py-14 lg:px-10 lg:py-20">
          <div className="mx-auto max-w-3xl">
            <DbNotice locale={locale} />
          </div>
        </main>
        <SiteFooter locale={locale} />
      </div>
    );
  }
  const service = result.data;
  if (!service || !service.isActive) notFound();

  const visible = service.branchServices.filter(
    (bs) =>
      bs.branch.code === "FULL_SPA" ||
      service.category === "REFLEXOLOGY" ||
      bs.isApprovedAddOn,
  );

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col">
      <SiteHeader locale={locale} />
      <main className="flex-1 px-6 py-14 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <Link href={`/?lang=${locale}#services`} className="text-xs font-semibold tracking-[0.14em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)]">
            ← {t("services", locale)}
          </Link>
          <div className="mt-8 grid gap-px border border-[var(--line)] bg-[var(--line)] lg:grid-cols-[1.1fr_0.9fr]">
            <div className="card p-8 lg:p-12">
              <p className="section-kicker">{categoryLabel(service.category, locale)}</p>
              <h1 className="font-display mt-6 text-4xl tracking-tight text-[var(--ink)] sm:text-6xl">
                {nameOf(locale, service.nameEn, service.nameAm)}
              </h1>
              <p className="ethiopic mt-8 max-w-2xl text-base leading-8 text-[var(--ink-muted)]">
                {nameOf(locale, service.descriptionEn, service.descriptionAm)}
              </p>
              <div className="mt-10 flex flex-wrap gap-8 border-t border-[var(--line)] pt-6 text-sm">
                <div>
                  <p className="label">{t("duration", locale)}</p>
                  <p className="text-[var(--ink)]">
                    {service.durationMinutes > 0 ? `${service.durationMinutes} ${t("minutes", locale)}` : "—"}
                  </p>
                </div>
                <div>
                  <p className="label">{locale === "am" ? "አይነት" : "Category"}</p>
                  <p className="text-[var(--ink)]">{categoryLabel(service.category, locale)}</p>
                </div>
              </div>
            </div>
            <div className="bg-[#f2efe8] p-8 lg:p-12">
              <p className="label">{locale === "am" ? "በቅርንጫፍ ይገኛል" : "Available at"}</p>
              <div className="mt-5 space-y-4">
                {visible.map((bs) => (
                  <div key={bs.id} className="card p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-[var(--ink)]">
                          {nameOf(locale, bs.branch.nameEn, bs.branch.nameAm)}
                        </p>
                        <p className="mt-1 text-sm text-[var(--ink-muted)]">
                          {nameOf(locale, bs.branch.addressEn, bs.branch.addressAm)}
                        </p>
                      </div>
                      <p className="font-semibold text-[var(--ink)]">{formatETB(Number(bs.priceEtb))}</p>
                    </div>
                    <Link
                      href={`/book?lang=${locale}&branch=${bs.branchId}&service=${service.id}`}
                      className="btn-primary mt-5 !py-3 !px-4 w-full sm:w-auto"
                    >
                      {locale === "am" ? "በዚህ ቅርንጫፍ ይያዙ" : "Book at this branch"}
                    </Link>
                  </div>
                ))}
                {visible.length === 0 && (
                  <p className="text-sm text-[var(--ink-muted)]">
                    {locale === "am" ? "ይህ አገልግሎት በአሁኑ ጊዜ አይገኝም።" : "This service is not currently available."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
