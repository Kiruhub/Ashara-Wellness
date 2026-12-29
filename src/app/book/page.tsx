import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLocale, t, type Locale } from "@/lib/i18n";
import { utcToEatSlots } from "@/lib/ethiopian";
import { formatHourRange } from "@/lib/format";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DbNotice } from "@/components/db-notice";
import { safeDbRead } from "@/lib/db-fallback";
import { BookingForm } from "./booking-form";

export const dynamic = "force-dynamic";

function nameOf(locale: Locale, en: string, am: string) {
  return locale === "am" ? am : en;
}

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; branch?: string; service?: string }>;
}) {
  const sp = await searchParams;
  const locale = getLocale(sp.lang);

  const [branchResult, serviceResult, therapistResult] = await Promise.all([
    safeDbRead(
      "book.branches",
      () =>
        prisma.branch.findMany({
          where: { isActive: true },
          orderBy: { code: "asc" },
          select: {
            id: true, code: true, nameEn: true, nameAm: true,
            addressEn: true, addressAm: true, openHour: true, closeHour: true,
          },
        }),
      [],
    ),
    safeDbRead(
      "book.branchServices",
      () =>
        prisma.branchService.findMany({
          where: { isAvailable: true, branch: { isActive: true }, service: { isActive: true } },
          include: { service: true },
          orderBy: { service: { sortOrder: "asc" } },
        }),
      [],
    ),
    safeDbRead(
      "book.therapists",
      () =>
        prisma.user.findMany({
          where: { role: "THERAPIST", isActive: true },
          select: { id: true, fullNameEn: true, fullNameAm: true, branchId: true },
          orderBy: { fullNameEn: "asc" },
        }),
      [],
    ),
  ]);
  const branches = branchResult.data;
  const allBranchServices = serviceResult.data;
  const therapists = therapistResult.data;
  const dbReady = branchResult.ok && serviceResult.ok && therapistResult.ok;

  const branchServices = allBranchServices
    .filter((bs) => {
      const branch = branches.find((b) => b.id === bs.branchId);
      if (!branch) return false;
      if (branch.code === "FULL_SPA") return true;
      return bs.service.category === "REFLEXOLOGY" || bs.isApprovedAddOn;
    })
    .filter((bs) => bs.service.durationMinutes > 0)
    .map((bs) => ({
      id: bs.id,
      branchId: bs.branchId,
      serviceId: bs.serviceId,
      priceEtb: Number(bs.priceEtb.toString()),
      durationMinutes: bs.service.durationMinutes,
      serviceNameEn: bs.service.nameEn,
      serviceNameAm: bs.service.nameAm,
      category: bs.service.category,
      isApprovedAddOn: bs.isApprovedAddOn,
    }));

  const initialBranchId =
    branches.find((b) => b.id === sp.branch || b.code === sp.branch)?.id ?? branches[0]?.id ?? "";
  const initialServiceId =
    branchServices.find((bs) => bs.serviceId === sp.service && bs.branchId === initialBranchId)?.serviceId ?? "";
  const todayEAT = utcToEatSlots(new Date(Date.now() + 3 * 3600_000)).ymd;

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col">
      <SiteHeader locale={locale} />
      <main className="flex-1 px-6 py-14 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-7xl">
          {!dbReady && <div className="mb-8"><DbNotice locale={locale} /></div>}
          <Link href={`/?lang=${locale}`} className="text-xs font-semibold tracking-[0.14em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)]">
            ← {t("brand", locale)}
          </Link>
          <p className="section-kicker mt-8">{t("bookNow", locale)}</p>
          <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)] sm:text-6xl">
            {locale === "am" ? "ቀጠሮዎን ይያዙ" : "Reserve your session."}
          </h1>
          <p className="ethiopic mt-5 max-w-2xl text-sm leading-7 text-[var(--ink-muted)]">
            {locale === "am"
              ? "መጀመሪያ ቅርንጫፍዎን ይምረጡ። አገልግሎቶችና ሰዓቶች በተመረጠው ቅርንጫፍ መሠረት ይታያሉ።"
              : "Choose your branch first. Services, therapists and available times are filtered to that location."}
          </p>

          <div className="mt-10 grid gap-px border border-[var(--line)] bg-[var(--line)] lg:grid-cols-[1.25fr_0.75fr]">
            <div className="card p-7 lg:p-10">
              <BookingForm
                locale={locale}
                branches={branches.map((b) => ({
                  id: b.id,
                  code: b.code,
                  nameEn: b.nameEn,
                  nameAm: b.nameAm,
                  addressEn: b.addressEn ?? "",
                  addressAm: b.addressAm ?? "",
                  openHour: b.openHour,
                  closeHour: b.closeHour,
                }))}
                branchServices={branchServices}
                therapists={therapists}
                initialBranchId={initialBranchId}
                initialServiceId={initialServiceId}
                todayEAT={todayEAT}
              />
            </div>
            <aside className="bg-[#f2efe8] p-7 lg:p-10 space-y-8">
              <div>
                <p className="label">{locale === "am" ? "የክፍያ መመሪያ" : "Payment guidance"}</p>
                <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">
                  {locale === "am"
                    ? "በቦታው በገንዘብ ወይም በባንክ ዝውውር መክፈል ይችላሉ። የዝውውር ምስል በስራ አስኪያጅ እስከሚረጋገጥ ድረስ ቀጠሮው በመጠባበቅ ላይ ይቆያል።"
                    : "Pay in cash at reception or by bank transfer. Transfer screenshots are reviewed by our manager before confirmation."}
                </p>
              </div>
              <div className="border-t border-[var(--line)] pt-6">
                <p className="label">{locale === "am" ? "የቅርንጫፍ ሰዓቶች" : "Branch hours"}</p>
                <ul className="mt-4 space-y-3 text-sm text-[var(--ink-muted)]">
                  {branches.map((b) => (
                    <li key={b.id} className="flex items-start justify-between gap-4">
                      <span>{nameOf(locale, b.nameEn, b.nameAm)}</span>
                      <span className="whitespace-nowrap">{formatHourRange(b.openHour, b.closeHour)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-[var(--line)] pt-6">
                <p className="label">{locale === "am" ? "ምርጫዎች" : "Selected treatment"}</p>
                <p className="mt-3 text-xs leading-6 text-[var(--ink-muted)]">
                  {locale === "am"
                    ? "የሪፍሌክሶሎጂ ስቱዲዮ ሪፍሌክሶሎጂና የጸደቁ ተጨማሪ አገልግሎቶችን ብቻ ያቀርባል።"
                    : "Our Reflexology Studio offers strictly reflexology and approved branch add-ons."}
                </p>
                <p className="mt-2 text-xs text-[var(--ink-muted)]">
                  {t("duration", locale)} · {t("price", locale)} (ETB)
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
