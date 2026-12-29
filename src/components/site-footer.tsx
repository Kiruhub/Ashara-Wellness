import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { BRAND_CONTACT } from "@/lib/brand";
import { t, type Locale } from "@/lib/i18n";

export function SiteFooter({ locale = "en" }: { locale?: Locale }) {
  return (
    <footer className="border-t border-[#e5dccb] bg-[#f2efe8]">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 lg:grid-cols-12 lg:px-10">
        <div className="lg:col-span-4">
          <Link href={`/?lang=${locale}`} aria-label="Ashara Wellness">
            <BrandLogo className="h-16 w-auto" alt="Ashara Wellness" />
          </Link>
          <p className="font-display mt-5 text-2xl leading-snug text-[#275016]">
            {t("tagline", locale)}
          </p>
          <p className="mt-3 max-w-sm text-sm leading-7 text-[var(--ink-muted)]">
            {locale === "am"
              ? "የስፓ ሕክምናዎቻችን ከባህላዊ አገልግሎቶች በላይ ሆነው ሰውነትዎን፣ አእምሮዎንና መንፈስዎን በሙሉ ያድሳሉና ይመልሳሉ።"
              : "Our spa treatments go beyond traditional services to completely restore and positively rejuvenate your whole self — body, mind and soul."}
          </p>
          <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold uppercase tracking-[0.12em]">
            {BRAND_CONTACT.socials.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#d9cdb8] bg-white px-3 py-1.5 text-[#275016] transition-colors hover:border-[#b69865] hover:text-[#095d40]"
              >
                {s.label}
              </a>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4">
          <p className="label !text-[#b69865]">{t("contact", locale)}</p>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-[#275016]">
            <li>
              <a
                href={BRAND_CONTACT.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#b69865] hover:underline underline-offset-4"
              >
                {locale === "am" ? BRAND_CONTACT.addressAm : BRAND_CONTACT.addressEn}
              </a>
            </li>
            <li>
              <a href={`tel:${BRAND_CONTACT.phoneTel}`} className="font-semibold hover:text-[#b69865]">
                {BRAND_CONTACT.phoneDisplay}
              </a>
            </li>
            <li>
              <a href={`mailto:${BRAND_CONTACT.email}`} className="hover:text-[#b69865] hover:underline underline-offset-4">
                {BRAND_CONTACT.email}
              </a>
            </li>
            <li className="text-[var(--ink-muted)]">
              <span className="font-semibold text-[#275016]">{locale === "am" ? "የእገዛ ሰዓታት: " : "Assistance Hours: "}</span>
              {locale === "am" ? BRAND_CONTACT.hoursAm : BRAND_CONTACT.hoursEn}
            </li>
          </ul>
        </div>

        <div className="lg:col-span-4">
          <p className="label !text-[#b69865]">{locale === "am" ? "ማስፈንጠሪያዎች" : "Explore"}</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href={`/?lang=${locale}#services`} className="text-[#275016] hover:text-[#b69865]">{t("services", locale)}</Link></li>
            <li><Link href={`/?lang=${locale}#branches`} className="text-[#275016] hover:text-[#b69865]">{t("branches", locale)}</Link></li>
            <li><Link href={`/?lang=${locale}#about`} className="text-[#275016] hover:text-[#b69865]">{t("about", locale)}</Link></li>
            <li><Link href={`/?lang=${locale}#gallery`} className="text-[#275016] hover:text-[#b69865]">{t("gallery", locale)}</Link></li>
            <li><Link href={`/book?lang=${locale}`} className="font-semibold text-[#095d40] hover:text-[#b69865]">{t("scheduleAppointment", locale)}</Link></li>
            <li><Link href="/login" className="text-[var(--ink-muted)] hover:text-[#095d40] underline underline-offset-4">{t("login", locale)}</Link></li>
          </ul>
        </div>
      </div>
      <div className="bg-[#095d40] px-6 py-4 text-xs tracking-wide text-white lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <span>Copyright © {new Date().getFullYear()} Ashara Wellness. All rights reserved.</span>
          <span className="text-[#e7dbc4]">{locale === "am" ? BRAND_CONTACT.addressAm : BRAND_CONTACT.addressEn}</span>
        </div>
      </div>
    </footer>
  );
}
