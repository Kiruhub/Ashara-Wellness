import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { logoutAction } from "./actions";

const navByRole: Record<string, Array<{ href: string; label: string }>> = {
  MANAGER: [
    { href: "/dashboard/manager", label: "Overview" },
    { href: "/dashboard/manager/bookings", label: "Bookings" },
    { href: "/dashboard/manager/payments", label: "Payments" },
    { href: "/dashboard/manager/payroll", label: "Payroll" },
    { href: "/dashboard/manager/edit-requests", label: "Edit requests" },
    { href: "/dashboard/inventory", label: "Inventory" },
    { href: "/dashboard/calendar", label: "Calendar" },
    { href: "/dashboard/manager/audit", label: "Audit log" },
  ],
  ACCOUNTANT: [
    { href: "/dashboard/accountant", label: "Overview" },
    { href: "/dashboard/accountant/worklogs", label: "Work logs" },
    { href: "/dashboard/accountant/payments", label: "Payments" },
    { href: "/dashboard/inventory", label: "Inventory" },
    { href: "/dashboard/calendar", label: "My calendar" },
  ],
  RECEPTIONIST: [
    { href: "/dashboard/reception", label: "Overview" },
    { href: "/dashboard/reception/bookings", label: "Bookings" },
    { href: "/dashboard/inventory", label: "Inventory" },
    { href: "/dashboard/calendar", label: "My calendar" },
  ],
  THERAPIST: [
    { href: "/dashboard/therapist", label: "My work" },
    { href: "/dashboard/calendar", label: "My calendar" },
  ],
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const nav = navByRole[session.role] ?? [];

  return (
    <div className="min-h-screen bg-[#f6f3ee]">
      <div className="border-b border-[var(--line)] bg-[#fffdfa]">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-3" aria-label="Ashara Wellness — Operations">
              <BrandLogo className="h-9 w-auto" />
              <span className="hidden text-[0.58rem] font-semibold tracking-[0.24em] text-[var(--ink-muted)] uppercase lg:inline">
                Operations
              </span>
            </Link>
            <span className="hidden h-6 w-px bg-[var(--line)] md:block" />
            <nav className="hidden flex-wrap items-center gap-x-5 gap-y-2 md:flex">
              {nav.map((item) => (
                <Link key={item.href} href={item.href} className="text-[0.7rem] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)]">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-medium text-[var(--ink)]">{session.fullNameEn}</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)]">{session.role}{session.branchId ? " · Branch scoped" : " · All branches"}</p>
            </div>
            <form action={logoutAction}>
              <button type="submit" className="border border-[var(--line)] px-3 py-2 text-[0.68rem] font-bold tracking-[0.12em] uppercase text-[var(--ink-muted)] hover:bg-[#f5f2ec]">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <div className="border-t border-[var(--line)] px-6 py-2 md:hidden">
          <nav className="flex flex-wrap gap-x-4 gap-y-2">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="text-[0.68rem] font-semibold tracking-[0.1em] uppercase text-[var(--ink-muted)]">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
      <main className="mx-auto max-w-[1600px] px-6 py-8">{children}</main>
    </div>
  );
}