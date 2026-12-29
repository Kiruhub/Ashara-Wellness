import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { getLocale, t } from "@/lib/i18n";

export function SiteHeader({ locale }: { locale: "en" | "am" }) {
  return (
    <header className="border-b border-[var(--line)] bg-[var(--paper)]/95 backdrop-blur-sm sticky top-0 z-40">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-5 lg:px-10">
        <Link href={`/?lang=${locale}`} className="flex items-center" aria-label="Ashara Wellness — Home">
          <BrandLogo className="h-11 w-auto sm:h-14" />
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          <Link href={`/?lang=${locale}#services`} className="text-[0.72rem] font-semibold tracking-[0.16em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors">
            {t("services", locale)}
          </Link>
          <Link href={`/?lang=${locale}#branches`} className="text-[0.72rem] font-semibold tracking-[0.16em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors">
            {t("branches", locale)}
          </Link>
          <Link href={`/book?lang=${locale}`} className="text-[0.72rem] font-semibold tracking-[0.16em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors">
            {t("bookNow", locale)}
          </Link>
          <Link href="/login" className="text-[0.72rem] font-semibold tracking-[0.16em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors">
            {t("login", locale)}
          </Link>
        </nav>
        <div className="flex items-center gap-4">
          <div className="flex items-center border border-[var(--line)] text-[0.68rem] font-bold tracking-[0.14em]">
            <Link
              href="?lang=en"
              className={`px-3 py-2 transition-colors ${locale === "en" ? "bg-[var(--ink)] text-white" : "text-[var(--ink-muted)] hover:bg-[#f0ece6]"}`}
            >
              EN
            </Link>
            <Link
              href="?lang=am"
              className={`px-3 py-2 transition-colors border-l border-[var(--line)] ${locale === "am" ? "bg-[var(--ink)] text-white" : "text-[var(--ink-muted)] hover:bg-[#f0ece6]"}`}
            >
              አማ
            </Link>
          </div>
          <Link href={`/book?lang=${locale}`} className="btn-primary hidden sm:inline-flex !py-3 !px-4">
            {t("bookNow", locale)}
          </Link>
        </div>
      </div>
    </header>
  );
}