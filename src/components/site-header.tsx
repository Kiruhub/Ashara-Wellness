import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { t } from "@/lib/i18n";

export function SiteHeader({ locale }: { locale: "en" | "am" }) {
  const navItems = [
    { href: `/?lang=${locale}#services`, label: t("services", locale) },
    { href: `/?lang=${locale}#branches`, label: t("branches", locale) },
    { href: `/?lang=${locale}#about`, label: t("about", locale) },
    { href: `/?lang=${locale}#gallery`, label: t("gallery", locale) },
    { href: `/?lang=${locale}#contact`, label: t("contact", locale) },
  ];

  return (
    <header className="border-b border-[var(--line)] bg-[#fcfcfb]/95 backdrop-blur-sm sticky top-0 z-40">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
        <Link href={`/?lang=${locale}`} className="flex shrink-0 items-center" aria-label="Ashara Wellness — Home">
          <BrandLogo className="h-12 w-auto sm:h-14" />
        </Link>
        <nav className="hidden items-center gap-7 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="font-display text-lg font-semibold text-[#275016] transition-colors hover:text-[#b69865]"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/login"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)] transition-colors hover:text-[#095d40]"
          >
            {t("login", locale)}
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <div className="flex items-center border border-[var(--line)] text-[0.68rem] font-bold tracking-[0.14em]">
            <Link
              href="?lang=en"
              className={`px-2.5 py-2 transition-colors ${locale === "en" ? "bg-[#095d40] text-white" : "text-[#275016] hover:bg-[#f2efe8]"}`}
            >
              EN
            </Link>
            <Link
              href="?lang=am"
              className={`px-2.5 py-2 border-l border-[var(--line)] transition-colors ${locale === "am" ? "bg-[#095d40] text-white" : "text-[#275016] hover:bg-[#f2efe8]"}`}
            >
              አማ
            </Link>
          </div>
          <Link href={`/book?lang=${locale}`} className="btn-primary hidden sm:inline-flex !py-2.5 !px-4 !text-[0.95rem]">
            {t("bookNow", locale)}
          </Link>
        </div>
      </div>
      <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[var(--line)] px-4 py-2 lg:hidden">
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} className="font-display text-base font-semibold text-[#275016] hover:text-[#b69865]">
            {item.label}
          </Link>
        ))}
        <Link href="/login" className="text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
          {t("login", locale)}
        </Link>
      </nav>
    </header>
  );
}
