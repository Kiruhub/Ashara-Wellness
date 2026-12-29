import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--line)] bg-[#f3eee7]">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 lg:grid-cols-4 lg:px-10">
        <div className="lg:col-span-2">
          <BrandLogo className="h-16 w-auto" alt="Ashara Wellness" />
          <p className="mt-4 font-display text-xl tracking-[0.08em] text-[var(--ink)]">ASHARA WELLNESS</p>
          <p className="mt-4 max-w-md text-sm leading-7 text-[var(--ink-muted)]">
            A calm, professional wellness destination in Addis Ababa. Massage, reflexology, and holistic therapies
            delivered with care across our Bole and Kazanchis branches.
          </p>
        </div>
        <div>
          <p className="label">Branches</p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--ink-muted)]">
            <li>Bole (Full Spa) — +251 11 000 0001</li>
            <li>Kazanchis (Reflexology) — +251 11 000 0002</li>
          </ul>
        </div>
        <div>
          <p className="label">For Staff</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link href="/login" className="text-[var(--ink-muted)] hover:text-[var(--ink)] underline underline-offset-4">Staff login</Link></li>
            <li><Link href="/book" className="text-[var(--ink-muted)] hover:text-[var(--ink)] underline underline-offset-4">Public booking</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--line)] px-6 py-5 text-xs tracking-wide text-[var(--ink-muted)] lg:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <span>© {new Date().getFullYear()} Ashara Wellness. All rights reserved.</span>
          <span className="font-ethiopic">አዲስ አበባ፣ ኢትዮጵያ</span>
        </div>
      </div>
    </footer>
  );
}