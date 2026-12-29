import { prisma } from "@/lib/prisma";
import { getLocale, t } from "@/lib/i18n";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DbNotice } from "@/components/db-notice";
import { safeDbRead } from "@/lib/db-fallback";
import { BRAND_CONTACT } from "@/lib/brand";
import { homepageServiceVisible, resolveBranchCode, type BranchCode } from "@/lib/branches";
import { BranchSelectionProvider } from "@/components/branch-context";
import { BranchAwareBookLink } from "@/components/branch-aware-link";
import BranchHero3D from "@/components/hero3d/BranchHero3D";
import { BranchServicesSection, type CatalogServiceInput } from "@/components/branch-services-section";
import { BranchCards } from "@/components/branch-cards";

export const dynamic = "force-dynamic";

const galleryPhotos = [
  { src: "/site/gallery-1.jpg", width: 1080, height: 708 },
  { src: "/site/gallery-2.jpg", width: 1200, height: 800 },
  { src: "/site/gallery-3.jpg", width: 1200, height: 800 },
  { src: "/site/gallery-4.jpg", width: 1200, height: 800 },
];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; branch?: string }>;
}) {
  const { lang, branch: branchParam } = await searchParams;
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
          },
          include: {
            branchServices: {
              where: { isAvailable: true, branch: { isActive: true } },
              include: { branch: { select: { id: true, code: true } } },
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
          where: {
            isAvailable: true,
            service: { isActive: true, durationMinutes: { gt: 0 } },
            branch: { isActive: true },
          },
          select: {
            branchId: true,
            isApprovedAddOn: true,
            service: { select: { category: true, durationMinutes: true } },
          },
        }),
      [],
    ),
  ]);

  const branches = branchResult.data;
  const dbReady = branchResult.ok && serviceResult.ok && branchServiceResult.ok;

  const matchedBranch = branches.find((b) => b.id === branchParam || b.code === branchParam);
  const initialBranch: BranchCode = matchedBranch
    ? matchedBranch.code === "REFLEXOLOGY_ONLY"
      ? "REFLEXOLOGY_ONLY"
      : "FULL_SPA"
    : resolveBranchCode(branchParam);

  const branchIds: Partial<Record<BranchCode, string>> = {};
  for (const b of branches) {
    branchIds[b.code] = b.id;
  }

  const catalogServices: CatalogServiceInput[] = serviceResult.data.map((s) => ({
    id: s.id,
    slug: s.slug,
    nameEn: s.nameEn,
    nameAm: s.nameAm,
    descriptionEn: s.descriptionEn,
    descriptionAm: s.descriptionAm,
    category: s.category,
    durationMinutes: s.durationMinutes,
    branchServices: s.branchServices.map((bs) => ({
      branchId: bs.branchId,
      branchCode: bs.branch.code,
      priceEtb: Number(bs.priceEtb),
      isApprovedAddOn: bs.isApprovedAddOn,
    })),
  }));

  const counts: Partial<Record<BranchCode, number>> = {
    FULL_SPA: 0,
    REFLEXOLOGY_ONLY: 0,
  };
  for (const bs of branchServiceResult.data) {
    const b = branches.find((item) => item.id === bs.branchId);
    if (!b) continue;
    const code: BranchCode = b.code === "REFLEXOLOGY_ONLY" ? "REFLEXOLOGY_ONLY" : "FULL_SPA";
    if (
      homepageServiceVisible(code, {
        category: bs.service.category,
        durationMinutes: bs.service.durationMinutes,
        isApprovedAddOn: bs.isApprovedAddOn,
      })
    ) {
      counts[code] = (counts[code] ?? 0) + 1;
    }
  }

  return (
    <BranchSelectionProvider initialBranch={initialBranch} initialLocale={locale} branchIds={branchIds}>
    <div className="min-h-screen bg-[#fcfcfb] flex flex-col">
      <SiteHeader locale={locale} />
      {!dbReady && <DbNotice locale={locale} />}
      <main className="flex-1">
        {/* Branch-driven 3D hero — Full Spa massage body ↔ Reflexology foot */}
        <BranchHero3D initialBranch={initialBranch} initialLocale={locale} />

        {/* Branch-filtered services */}
        <BranchServicesSection locale={locale} services={catalogServices} branchIds={branchIds} />

        {/* Branches — cream #F2EFE8 */}
        <BranchCards locale={locale} branches={branches} counts={counts} />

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
              <BranchAwareBookLink locale={locale} className="btn-primary mt-10 !border-[#b69865] hover:!border-[#9ae6b4]">
                {t("scheduleAppointment", locale)}
              </BranchAwareBookLink>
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
              <BranchAwareBookLink locale={locale} className="btn-outline !py-2.5 !px-5 !text-[1rem]">
                {t("scheduleAppointment", locale)}
              </BranchAwareBookLink>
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
                  <BranchAwareBookLink locale={locale} className="btn-primary w-full sm:w-auto">
                    {t("scheduleAppointment", locale)}
                  </BranchAwareBookLink>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </div>
    </BranchSelectionProvider>
  );
}
