import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLocale, t, type Locale } from "@/lib/i18n";
import { formatETB } from "@/lib/format";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DbNotice } from "@/components/db-notice";
import { safeDbRead } from "@/lib/db-fallback";
import { formatEthiopianDate, getEthiopianCycleAtEat } from "@/lib/ethiopian";

export const dynamic = "force-dynamic";

function nameOf(locale: Locale, en: string | null, am: string | null) {
  return locale === "am" ? am : en;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const { lang } = await searchParams;
  const locale = getLocale(lang);

  const [branchResult, serviceResult] = await Promise.all([
    safeDbRead(
      "home.branches",
      () => prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
      [],
    ),
    safeDbRead(
      "home.branchServices",
      () =>
        prisma.branchService.findMany({
          where: { isAvailable: true, service: { isActive: true }, branch: { isActive: true } },
          include: { service: true, branch: { select: { id: true, code: true } } },
          orderBy: { service: { sortOrder: "asc" } },
        }),
      [],
    ),
  ]);
  const branches = branchResult.data;
  const branchServices = serviceResult.data;
  const dbReady = branchResult.ok && serviceResult.ok;

  const uniqueServices = new Map<string, (typeof branchServices)[number]>();
  for (const bs of branchServices) {
    if (!uniqueServices.has(bs.serviceId)) uniqueServices.set(bs.serviceId, bs);
  }
  const showcased = [...uniqueServices.values()].slice(0, 8);

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col">
      <SiteHeader locale={locale} />
      {!dbReady && <DbNotice locale={locale} />}
      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-[var(--line)]">
          <div className="mx-auto grid max-w-7xl gap-px bg-[var(--line)] lg:grid-cols-[1.2fr_0.8fr]">
            <div className="bg-[#141414] px-6 py-20 text-[#f7f4ee] sm:px-12 lg:px-16 lg:py-28">
              <p className="text-[0.7rem] font-bold tracking-[0.24em] uppercase text-[#cdb88f]">
                {locale === "am" ? "አዲስ አበባ · ኢትዮጵያ" : "Addis Ababa · Ethiopia"}
              </p>
              <h1 className="font-display mt-8 text-5xl leading-[1.02] tracking-tight sm:text-7xl">
                {locale === "am"
                  ? "የፈውስ ንክኪ።\nየተመለሰ ሚዛን።"
                  : "Restorative touch.\nRenewed balance."}
              </h1>
              <p className="ethiopic mt-8 max-w-xl text-base leading-8 text-[#d7d2c7]">
                {locale === "am"
                  ? "በቦሌ ሙሉ ስፓ እና በፒያሳ የሪፍሌክሶሎጂ ስቱዲዮ የማሸት፣ የእግር ሪፍሌክሶሎጂና የተፈጥሮ ህክምና አገልግሎቶች። ቅርንጫፍዎን መርጠው ቀጠሮ ይያዙ።"
                  : "Massage, reflexology and holistic rituals at our Bole Full Spa and Piazza Reflexology Studio. Choose your branch first, then reserve a time that suits you."}
              </p>
              <div className="mt-10 flex flex-wrap gap-4">
                <Link href={`/book?lang=${locale}`} className="btn-primary !bg-[#cdb88f] !text-[#141414] !border-[#cdb88f] hover:!bg-[#dcc69c]">
                  {t("bookNow", locale)}
                </Link>
                <Link href={`/?lang=${locale}#branches`} className="btn-outline !text-[#f7f4ee] !border-[#6a655c] hover:!bg-[#f7f4ee] hover:!text-[#141414]">
                  {t("branches", locale)}
                </Link>
              </div>
            </div>
            <div className="bg-[#f3eee7] px-6 py-14 sm:px-10 lg:px-12 lg:py-20 flex flex-col justify-between">
              <div>
                <div className="mb-8 border-b border-[var(--line)] pb-8">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/Ashara.png"
                    alt="Ashara Wellness"
                    width={1344}
                    height={756}
                    className="h-24 w-auto object-contain sm:h-28"
                  />
                </div>
                <p className="section-kicker">
                  {locale === "am" ? "የኢትዮጵያ ዘመን አቆጣጠር" : "Ethiopian calendar"}
                </p>
                <p className="font-display mt-8 text-4xl leading-tight text-[var(--ink)]">
                  {formatEthiopianDate(new Date(), locale)}
                </p>
                <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">
                  {locale === "am"
                    ? "የወርና የኮሚሽን ሰንጠረዥ በኢትዮጵያ ዘመን አቆጣጠር በወሩ 30ኛ ቀን ይዘጋል።"
                    : "Settlement cycles follow the Ethiopian calendar, closing on the 30th of each month with Pagume folded into Meskerem."}
                </p>
              </div>
              <div className="mt-10 grid grid-cols-2 gap-6 border-t border-[var(--line)] pt-6">
                <div>
                  <p className="font-display text-3xl text-[var(--ink)]">{branches.length}</p>
                  <p className="label mt-1">{locale === "am" ? "ቅርንጫፎች" : "Branches"}</p>
                </div>
                <div>
                  <p className="font-display text-3xl text-[var(--ink)]">{uniqueServices.size}</p>
                  <p className="label mt-1">{locale === "am" ? "አገልግሎቶች" : "Therapies"}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Branches */}
        <section id="branches" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
          <p className="section-kicker">{t("branches", locale)}</p>
          <h2 className="font-display mt-5 text-4xl tracking-tight text-[var(--ink)] sm:text-5xl">
            {locale === "am" ? "ሁለት የተለያዩ ማዕከላት" : "Two distinct sanctuaries."}
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--ink-muted)]">
            {locale === "am"
              ? "በቦሌ ሙሉ የስፓ ሜኑ፣ በፒያሳ ደግሞ የሪፍሌክሶሎጂና የጸደቁ ተጨማሪ አገልግሎቶች ብቻ ይገኛሉ።"
              : "Bole offers the full spa menu; Piazza is dedicated strictly to reflexology and approved branch add-ons."}
          </p>
          <div className="mt-10 grid gap-px border border-[var(--line)] bg-[var(--line)] md:grid-cols-2">
            {branches.map((b) => {
              const count = branchServices.filter((bs) => bs.branchId === b.id).length;
              return (
                <div key={b.id} className="card p-8 lg:p-10 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span className={`pill ${b.code === "FULL_SPA" ? "pill-gold" : "pill-green"}`}>
                        {b.code === "FULL_SPA"
                          ? (locale === "am" ? "ሙሉ ስፓ" : "Full Spa")
                          : (locale === "am" ? "ሪፍሌክሶሎጂ ብቻ" : "Reflexology Only")}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)]">{b.openHour}:00 – {b.closeHour}:00 EAT</span>
                    </div>
                    <h3 className="font-display mt-6 text-3xl text-[var(--ink)]">
                      {nameOf(locale, b.nameEn, b.nameAm)}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">
                      {nameOf(locale, b.addressEn, b.addressAm)}
                    </p>
                    <p className="mt-2 text-sm text-[var(--ink-muted)]">{b.phone}</p>
                  </div>
                  <div className="mt-8 flex items-center justify-between border-t border-[var(--line)] pt-5">
                    <span className="text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      {count} {locale === "am" ? "አገልግሎቶች" : "services"}
                    </span>
                    <Link href={`/book?lang=${locale}&branch=${b.id}`} className="btn-primary !py-3 !px-5 !text-[0.72rem]">
                      {t("bookNow", locale)}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Services */}
        <section id="services" className="border-t border-[var(--line)] bg-[#f3eee7]/60">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
            <p className="section-kicker">{t("services", locale)}</p>
            <h2 className="font-display mt-5 text-4xl tracking-tight text-[var(--ink)] sm:text-5xl">
              {locale === "am" ? "የእንክብካቤ ሜኑ" : "The treatment menu."}
            </h2>
            <div className="mt-10 grid gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
              {showcased.map((bs) => (
                <Link
                  key={bs.service.id}
                  href={`/services/${bs.service.slug}?lang=${locale}`}
                  className="card p-6 flex flex-col justify-between hover:bg-white transition-colors"
                >
                  <div>
                    <span className="pill pill-gray">{bs.service.category}</span>
                    <h3 className="font-display mt-5 text-2xl leading-snug text-[var(--ink)]">
                      {nameOf(locale, bs.service.nameEn, bs.service.nameAm)}
                    </h3>
                    <p className="mt-3 text-sm leading-6 text-[var(--ink-muted)] line-clamp-3">
                      {nameOf(locale, bs.service.descriptionEn, bs.service.descriptionAm)}
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-[var(--line)] pt-4 text-sm">
                    <span className="text-[var(--ink-muted)]">{bs.service.durationMinutes} {t("minutes", locale)}</span>
                    <span className="font-semibold text-[var(--ink)]">{formatETB(Number(bs.priceEtb))}</span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link href={`/book?lang=${locale}`} className="btn-outline">{t("bookNow", locale)}</Link>
            </div>
          </div>
        </section>

        {/* Booking & payment note */}
        <section className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
          <div className="grid gap-px border border-[var(--line)] bg-[var(--line)] md:grid-cols-3">
            {[
              {
                title: locale === "am" ? "1. ቅርንጫፍ ይምረጡ" : "1. Choose a branch",
                body: locale === "am"
                  ? "አገልግሎቶች፣ ቴራፒስቶችና ሰዓቶች በተመረጠው ቅርንጫፍ መሠረት ይታያሉ።"
                  : "Services, therapists and time slots are filtered to your selected location.",
              },
              {
                title: locale === "am" ? "2. ሰዓት ይያዙ" : "2. Reserve a time",
                body: locale === "am"
                  ? "የተጠመዱ ሰዓቶችና የባለሙያዎች ዕረፍት በራስ-ሰር ይደበቃሉ።"
                  : "Conflicting bookings, days off and personal blocks are hidden automatically.",
              },
              {
                title: locale === "am" ? "3. ክፍያ ያረጋግጡ" : "3. Confirm payment",
                body: locale === "am"
                  ? "በገንዘብ ወይም በባንክ ዝውውር ይከፍሉ፤ የዝውውር ምስል በስራ አስኪያጅ ይረጋገጣል።"
                  : "Pay in cash or by bank transfer with a screenshot verified by our manager.",
              },
            ].map((step) => (
              <div key={step.title} className="card p-7">
                <p className="label !text-[var(--gold)]">{step.title}</p>
                <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">{step.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
