import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLocale, t, type Locale } from "@/lib/i18n";
import { formatETB, formatHourRange } from "@/lib/format";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DbNotice } from "@/components/db-notice";
import { safeDbRead } from "@/lib/db-fallback";
import { formatEthiopianDate } from "@/lib/ethiopian";
import { BRAND_CONTACT } from "@/lib/brand";

export const dynamic = "force-dynamic";

function nameOf(locale: Locale, en: string | null, am: string | null) {
  return locale === "am" ? am : en;
}

const galleryPhotos = [
  { src: "/site/gallery-1.jpg", width: 1080, height: 708 },
  { src: "/site/gallery-2.jpg", width: 1200, height: 800 },
  { src: "/site/gallery-3.jpg", width: 1200, height: 800 },
  { src: "/site/gallery-4.jpg", width: 1200, height: 800 },
];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const { lang } = await searchParams;
  const locale = getLocale(lang);

  const [branchResult, serviceResult, branchServiceResult] = await Promise.all([
    safeDbRead(
      "home.branches",
      () => prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
      [],
    ),
    safeDbRead(
      "home.menuServices",
      () =>
        prisma.service.findMany({
          where: {
            isActive: true,
            durationMinutes: { gt: 0 },
            category: { in: ["PHYSICAL_THERAPY", "MASSAGE", "MIND_BODY", "REFLEXOLOGY"] },
          },
          include: {
            branchServices: {
              where: { isAvailable: true, branch: { isActive: true } },
              select: { priceEtb: true, branchId: true },
            },
          },
          orderBy: { sortOrder: "asc" },
        }),
      [],
    ),
    safeDbRead(
      "home.branchServices",
      () =>
        prisma.branchService.findMany({
          where: { isAvailable: true, service: { isActive: true, durationMinutes: { gt: 0 } }, branch: { isActive: true } },
          select: { branchId: true },
        }),
      [],
    ),
  ]);

  const branches = branchResult.data;
  const menuServices = serviceResult.data.filter((s) => s.branchServices.length > 0);
  const allBranchServices = branchServiceResult.data;
  const dbReady = branchResult.ok && serviceResult.ok && branchServiceResult.ok;

  const groups: Array<{
    key: string;
    titleEn: string;
    titleAm: string;
    subtitleEn: string;
    subtitleAm: string;
    filter: (category: string) => boolean;
  }> = [
    {
      key: "physical",
      titleEn: "Physical Therapies",
      titleAm: "የፊዚካል ሕክምናዎች",
      subtitleEn: "Physiotherapy, Sports Therapy, Cupping Therapy",
      subtitleAm: "ፊዚዮቴራፒ፣ የስፖርት ሕክምና፣ የኩፒንግ ሕክምና",
      filter: (c) => c === "PHYSICAL_THERAPY",
    },
    {
      key: "massage",
      titleEn: "Massage Treatments",
      titleAm: "የማሳጅ ሕክምናዎች",
      subtitleEn: "Hot stone therapy, Swedish Massage, Deep Tissue Massage, Traditional Massage Techniques",
      subtitleAm: "የሙቅ ድንጋይ ሕክምና፣ ስዊድን ማሳጅ፣ ዲፕ ቲሹ ማሳጅ፣ የባህል የማሳጅ ዘዴዎች",
      filter: (c) => c === "MASSAGE",
    },
    {
      key: "mindbody",
      titleEn: "Mind-Body Practices",
      titleAm: "የአእምሮና ሰውነት ልምምዶች",
      subtitleEn: "Yoga, Reflexology and EFT — Emotional Freedom Techniques",
      subtitleAm: "ዮጋ፣ ሪፍሌክሶሎጂ እና ኢሞሽናል ፍሪደም ቴክኒክስ (EFT)",
      filter: (c) => c === "MIND_BODY" || c === "REFLEXOLOGY",
    },
  ];

  const renderPrice = (prices: number[]) => {
    if (prices.length === 0) return "—";
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const label = formatETB(min);
    return max > min ? `${locale === "am" ? "ከ " : "From "}${label}` : label;
  };

  return (
    <div className="min-h-screen bg-[#fcfcfb] flex flex-col">
      <SiteHeader locale={locale} />
      {!dbReady && <DbNotice locale={locale} />}
      <main className="flex-1">
        {/* Hero — deep emerald #095D40 from asharawellness.com */}
        <section className="bg-[#095d40] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:px-10 lg:py-24">
            <div>
              <p className="text-[0.75rem] font-bold uppercase tracking-[0.24em] text-[#b69865]">
                Cape Verde St · {locale === "am" ? "አዲስ አበባ፣ ኢትዮጵያ" : "Addis Ababa, Ethiopia"}
              </p>
              <h1 className="font-display mt-6 text-4xl leading-[1.08] font-semibold sm:text-6xl">
                {locale === "am"
                  ? "የስፓችን ይጎብኙ፦ በከተማው ውስጥ የሰላም ማዕከል"
                  : "Visit Our Spa: An Oasis of Calm in the City"}
                <span className="mt-3 block italic text-[#e7dbc4] text-3xl sm:text-5xl">
                  {t("tagline", locale)}
                </span>
              </h1>
              <p className="ethiopic mt-8 max-w-2xl text-base leading-8 text-[#eef5f0]">
                {locale === "am"
                  ? "የስፓ ሕክምናዎቻችን ከባህላዊ አገልግሎቶች በላይ ሆነው ሙሉ ሰውነትዎን — ሰውነት፣ አእምሮና መንፈስ — በሙሉ ያድሳሉና ይመልሳሉ። እንደ ሪይኪ፣ የድምፅ ሕክምናና ማሰላሰል (ሜዲቴሽን) ያሉ አጠቃላይ የአእምሮና ሰውነት አገልግሎቶቻችን ከውስጥዎ ሰላምን እንዲያገኙና ሚዛንን እንዲያፈሱ ያግዛሉ።"
                  : "Our spa treatments go beyond traditional services to completely restore and positively rejuvenate your whole self - body, mind and soul. Our holistic offerings such as Reiki, sound healing and meditation allow you to reconnect with your inner peace and spark overall balance."}
              </p>
              <div className="mt-10 flex flex-wrap gap-4">
                <Link href={`/book?lang=${locale}`} className="btn-primary">
                  {t("scheduleAppointment", locale)}
                </Link>
                <Link
                  href={`/?lang=${locale}#services`}
                  className="btn-outline !text-white !border-[#b69865] hover:!bg-[#b69865] hover:!text-[#095d40] hover:!border-[#b69865]"
                >
                  {t("services", locale)}
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="overflow-hidden border-2 border-[#b69865] bg-[#275016]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/site/gallery-2.jpg"
                  alt="Ashara Wellness spa treatment"
                  width={1200}
                  height={800}
                  className="h-full max-h-[420px] w-full object-cover"
                />
              </div>
              <div className="mt-5 border border-[#d9cdb8] bg-[#f2efe8] p-6 text-[var(--ink)] sm:p-7">
                <div className="flex items-start justify-between gap-6">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/Ashara.png"
                    alt="Ashara Wellness logo"
                    width={1344}
                    height={756}
                    className="h-14 w-auto object-contain"
                  />
                  <div className="text-right">
                    <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#b69865]">
                      {locale === "am" ? "የኢትዮጵያ ቀን" : "Ethiopian date"}
                    </p>
                    <p className="font-display mt-1 text-xl text-[#275016]">
                      {formatEthiopianDate(new Date(), locale)}
                    </p>
                  </div>
                </div>
                <div className="mt-5 grid gap-4 border-t border-[#ded6c6] pt-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="label !mb-1">{locale === "am" ? "የእገዛ ሰዓታት" : "Assistance Hours"}</p>
                    <p className="text-[#275016]">{locale === "am" ? BRAND_CONTACT.hoursAm : BRAND_CONTACT.hoursEn}</p>
                  </div>
                  <div>
                    <p className="label !mb-1">{locale === "am" ? "ይደውሉልን" : "Call Us"}</p>
                    <a href={`tel:${BRAND_CONTACT.phoneTel}`} className="font-semibold text-[#095d40] hover:text-[#b69865]">
                      {BRAND_CONTACT.phoneDisplay}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Services — off-white #FCFCFB, three real categories from asharawellness.com */}
        <section id="services" className="border-b border-[var(--line)] bg-[#fcfcfb]">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
            <p className="section-kicker">{t("services", locale)}</p>
            <h2 className="font-display mt-4 text-4xl tracking-tight text-[#275016] sm:text-5xl">
              {locale === "am" ? "የሰውነትዎን ኃይል እስከ ፍጻሜ ያውጡ!" : "Get the best you can out of your body!"}
            </h2>

            <div className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-8">
              {groups.map((group) => {
                const items = menuServices.filter((s) => group.filter(s.category));
                return (
                  <div key={group.key} className="flex flex-col border-t-4 border-[#095d40] bg-[#f2efe8] p-6 sm:p-7">
                    <h3 className="font-display text-3xl font-semibold text-[#275016]">
                      {locale === "am" ? group.titleAm : group.titleEn}
                    </h3>
                    <p className="mt-2 text-xs font-semibold uppercase tracking-[0.1em] leading-5 text-[#8a6d3b]">
                      {locale === "am" ? group.subtitleAm : group.subtitleEn}
                    </p>

                    <div className="mt-6 space-y-4">
                      {items.map((s) => {
                        const prices = s.branchServices.map((bs) => Number(bs.priceEtb));
                        return (
                          <Link
                            key={s.id}
                            href={`/services/${s.slug}?lang=${locale}`}
                            className="group block border border-[#e3dccb] bg-white p-5 transition-colors hover:border-[#b69865]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <h4 className="font-display text-2xl leading-tight font-semibold text-[#275016] group-hover:text-[#095d40]">
                                {nameOf(locale, s.nameEn, s.nameAm)}
                              </h4>
                              <span className="mt-1 shrink-0 text-xs font-bold text-[#b69865]">→</span>
                            </div>
                            <p className="mt-2 text-sm leading-6 text-[var(--ink-muted)] line-clamp-3">
                              {nameOf(locale, s.descriptionEn, s.descriptionAm)}
                            </p>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#efeae0] pt-3 text-xs">
                              <span className="text-[var(--ink-muted)]">
                                {s.durationMinutes} {t("minutes", locale)}
                              </span>
                              <span className="font-semibold text-[#095d40]">{renderPrice(prices)}</span>
                            </div>
                          </Link>
                        );
                      })}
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
          </div>
        </section>

        {/* Branches — cream #F2EFE8 */}
        <section id="branches" className="border-b border-[var(--line)] bg-[#f2efe8]">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
            <p className="section-kicker">{t("branches", locale)}</p>
            <h2 className="font-display mt-5 text-4xl tracking-tight text-[#275016] sm:text-5xl">
              {locale === "am" ? "የሚፈልጉትን የእንክብካቤ ዓይነት ይምረጡ" : "Two ways to experience Ashara."}
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--ink-muted)]">
              {locale === "am"
                ? "የሙሉ ስፓ ቅርንጫፍ ሙሉውን የሕክምና ሜኑ ያቀርባል፤ የሪፍሌክሶሎጂ ስቱዲዮ ደግሞ ለሪፍሌክሶሎጂና ለጸደቁ ተጨማሪ አገልግሎቶች ብቻ የተዘጋጀ ነው። ሁለቱም በኬፕ ቨርዴ ጎዳና፣ አዲስ አበባ ይገኛሉ።"
                : "Our Full Spa offers the complete menu of physical therapies, massage treatments and mind-body practices, while our Reflexology Studio is dedicated strictly to reflexology and approved add-ons."}
            </p>
            <div className="mt-10 grid gap-8 md:grid-cols-2">
              {branches.map((b) => {
                const count = allBranchServices.filter((bs) => bs.branchId === b.id).length;
                return (
                  <div key={b.id} className="card flex flex-col justify-between p-8 lg:p-10">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className={`pill ${b.code === "FULL_SPA" ? "pill-gold" : "pill-green"}`}>
                          {b.code === "FULL_SPA" ? t("fullSpa", locale) : t("reflexologyOnly", locale)}
                        </span>
                        <span className="text-xs font-medium text-[#275016]">
                          {locale === "am" ? BRAND_CONTACT.hoursAm : BRAND_CONTACT.hoursEn}
                        </span>
                      </div>
                      <h3 className="font-display mt-6 text-3xl text-[#275016]">
                        {nameOf(locale, b.nameEn, b.nameAm)}
                      </h3>
                      <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">
                        {nameOf(locale, b.addressEn, b.addressAm)}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#095d40]">{b.phone}</p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {formatHourRange(b.openHour, b.closeHour)}
                      </p>
                    </div>
                    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
                      <span className="text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                        {count} {locale === "am" ? "ሊያዙ የሚችሉ አገልግሎቶች" : "bookable services"}
                      </span>
                      <Link href={`/book?lang=${locale}&branch=${b.id}`} className="btn-primary !py-2.5 !px-4 !text-[0.95rem]">
                        {t("bookNow", locale)}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* About Us — deep emerald #095D40 like asharawellness.com section-rodl4gjntE */}
        <section id="about" className="bg-[#095d40] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:px-10 lg:py-24">
            <div className="order-2 overflow-hidden border-2 border-[#b69865] lg:order-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/site/about.jpg"
                alt="Ashara Wellness interior"
                width={1080}
                height={809}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="order-1 lg:order-2">
              <p className="section-kicker section-kicker-light">{t("about", locale)}</p>
              <h2 className="font-display mt-6 text-4xl leading-tight sm:text-5xl">
                {locale === "am" ? "ከጭንቀት የሚያስወግድ የሰላም ማዕከል" : "An oasis to relax, decompress and rediscover your inner light."}
              </h2>
              <p className="ethiopic mt-7 text-base leading-8 text-[#eef5f0]">
                {locale === "am"
                  ? "የእኛ ስፓ ከዕለት ተዕለት ጭንቀት የሚያስወግድና የሙሉ ሰውነትዎን ደህንነት የሚመልስ የሰላም ማዕከል ነው። እንግዶች ጊዜ ለማሰላሰልና ጤናቸውን በተፈጥሮ ሕክምናዎች በኩል ለማንከባከብ እንጥራለን። ይህ ፍቃድ የተጀመረው የግል ጭንቀትና ድካም ተሞክሮአችንን በመሻገር ነው፤ በተፈጥሮ የስፓ ሕክምናዎች የሰውነትን ኃይልና የልብን ሰላም የሚመልሱ ጠቀሜታ አስተውለናል። በዚህ ዓላማ ሌሎች ሰዎች ሊያሰልሱ፣ ራስን ለማረፍና የውስጣቸውን ብርሃን እንደገና ለማግኘት የሚሆን ማዕከል ለመፍጠር ተነስተናል።"
                  : "Our spa provides a tranquil escape from stress while restoring wellbeing to your entire self. We strive to help guests slow down and nurture their health through natural therapies. Our passion stemmed from struggling with anxiety and exhaustion until discovering the rejuvenating and mood-lifting results of holistic spa treatments. We emerge with a renewed sense of purpose - to create an oasis for others to relax, decompress and rediscover their inner light."}
              </p>
              <Link href={`/book?lang=${locale}`} className="btn-primary mt-10 !border-[#b69865] hover:!border-[#9ae6b4]">
                {t("scheduleAppointment", locale)}
              </Link>
            </div>
          </div>
        </section>

        {/* Ethos quote band — brown #42251D from asharawellness.com */}
        <section className="bg-[#42251d] text-white">
          <div className="mx-auto max-w-4xl px-6 py-16 text-center lg:px-10 lg:py-20">
            <p className="text-[0.72rem] font-bold uppercase tracking-[0.24em] text-[#b69865]">
              {locale === "am" ? "አሻራ ዌልነስ" : "Ashara Wellness"}
            </p>
            <p className="font-display mt-6 text-2xl italic leading-relaxed text-[#f2efe8] sm:text-3xl">
              “{locale === "am"
                ? "የእኛ ስፓ ከዕለት ተዕለት ጫጫታና ጭንቀት የሚያወጣ የሰላም ማዕከል ነው። ሰውነትዎን፣ አእምሮዎንና መንፈስዎን በሙሉ በሚመለከት ትኩረት የተሟላ እንክብካቤ ስለምትቀበሉ፣ አዲስ፣ የተነሣና የበራ በሆነ ሁኔታ — በሰውነት፣ በአእምሮና በመንፈስ ሚዛን መልሰው ይወጣሉ።"
                : "Our spa provides a serene escape from the chaos of everyday life. With nurturing care that addresses all aspects of your being, you will emerge renewed, uplifted and glowing - restored to balance in body, mind and soul."}”
            </p>
          </div>
        </section>

        {/* Gallery — white, real photos from asharawellness.com */}
        <section id="gallery" className="bg-white">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="section-kicker">{t("gallery", locale)}</p>
                <h2 className="font-display mt-4 text-4xl text-[#275016] sm:text-5xl">
                  {locale === "am" ? "የማዕከላችን ጋለሪ" : "Gallery"}
                </h2>
              </div>
              <Link href={`/book?lang=${locale}`} className="btn-outline !py-2.5 !px-5 !text-[1rem]">
                {t("scheduleAppointment", locale)}
              </Link>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {galleryPhotos.map((photo, idx) => (
                <div key={photo.src} className="overflow-hidden border border-[var(--line)] bg-[#f2efe8]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.src}
                    alt={`Ashara Wellness gallery ${idx + 1}`}
                    width={photo.width}
                    height={photo.height}
                    loading="lazy"
                    className="aspect-[3/2] h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Get In Touch — real contact data from asharawellness.com */}
        <section id="contact" className="border-t border-[var(--line)] bg-[#fcfcfb]">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
            <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
              <div>
                <p className="section-kicker">{t("contact", locale)}</p>
                <h2 className="font-display mt-5 text-4xl text-[#275016] sm:text-5xl">
                  {locale === "am" ? "ያግኙን" : "Get In Touch"}
                </h2>

                <dl className="mt-10 space-y-7">
                  <div>
                    <dt className="label">{locale === "am" ? "ስልክ" : "Phone"}</dt>
                    <dd>
                      <a href={`tel:${BRAND_CONTACT.phoneTel}`} className="font-display text-4xl font-semibold text-[#095d40] hover:text-[#b69865]">
                        {BRAND_CONTACT.phoneDisplay}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="label">{locale === "am" ? "አድራሻ" : "Address"}</dt>
                    <dd className="font-display text-2xl text-[#275016]">
                      {locale === "am" ? BRAND_CONTACT.addressAm : BRAND_CONTACT.addressEn}
                    </dd>
                    <dd className="mt-1">
                      <a
                        href={BRAND_CONTACT.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold uppercase tracking-[0.12em] text-[#b69865] hover:text-[#095d40]"
                      >
                        {locale === "am" ? "በጉግል ሜፕ ይመልከቱ →" : "View on Google Maps →"}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="label">{locale === "am" ? "ኢሜይል" : "Email"}</dt>
                    <dd>
                      <a href={`mailto:${BRAND_CONTACT.email}`} className="font-display text-2xl text-[#275016] hover:text-[#b69865]">
                        {BRAND_CONTACT.email}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="label">{locale === "am" ? "የእገዛ ሰዓታት" : "Assistance Hours"}</dt>
                    <dd className="font-display text-2xl text-[#275016]">
                      {locale === "am" ? BRAND_CONTACT.hoursAm : BRAND_CONTACT.hoursEn}
                    </dd>
                  </div>
                </dl>

                <div className="mt-8 flex flex-wrap gap-3">
                  {BRAND_CONTACT.socials.map((s) => (
                    <a
                      key={s.label}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-outline !py-2 !px-4 !text-[0.9rem]"
                    >
                      {s.label}
                    </a>
                  ))}
                </div>
              </div>

              <div className="space-y-6">
                <a
                  href={BRAND_CONTACT.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block overflow-hidden border border-[var(--line)] bg-white"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/site/map.png"
                    alt={`Map — ${BRAND_CONTACT.addressEn}`}
                    width={1100}
                    height={600}
                    loading="lazy"
                    className="h-auto w-full object-cover"
                  />
                </a>

                <div className="grid gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3">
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
                    <div key={step.title} className="bg-white p-5">
                      <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#b69865]">{step.title}</p>
                      <p className="mt-2 text-xs leading-6 text-[var(--ink-muted)]">{step.body}</p>
                    </div>
                  ))}
                </div>

                <div className="bg-[#f2efe8] p-6 text-center">
                  <Link href={`/book?lang=${locale}`} className="btn-primary w-full sm:w-auto">
                    {t("scheduleAppointment", locale)}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
