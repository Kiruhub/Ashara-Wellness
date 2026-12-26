import { LoginForm } from "./login-form";
import Link from "next/link";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col">
      <div className="border-b border-[var(--line)] px-6 py-5 lg:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="flex flex-col leading-none">
            <span className="font-display text-2xl font-semibold tracking-[0.08em] text-[var(--ink)]">ASHARA</span>
            <span className="mt-1 text-[0.62rem] font-semibold tracking-[0.28em] text-[var(--ink-muted)] uppercase">Wellness</span>
          </Link>
          <Link href="/" className="text-xs font-semibold tracking-[0.14em] uppercase text-[var(--ink-muted)] hover:text-[var(--ink)]">← Public site</Link>
        </div>
      </div>
      <div className="flex-1 px-6 py-16 lg:px-10 flex items-center">
        <div className="mx-auto grid w-full max-w-6xl gap-px border border-[var(--line)] bg-[var(--line)] lg:grid-cols-2">
          <div className="bg-[#141414] text-[#f5f1ea] p-10 lg:p-14 flex flex-col justify-between min-h-[420px]">
            <div>
              <p className="text-[0.68rem] font-bold tracking-[0.24em] uppercase text-[#cdb88f]">Staff Portal</p>
              <h1 className="font-display mt-6 text-5xl leading-[0.95] tracking-tight">
                Calm operations.
                <br /><span className="text-[#cdb88f] italic">Clear records.</span>
              </h1>
              <p className="mt-6 max-w-md text-sm leading-7 text-[#d5cfc3]">
                Sign in to manage bookings, work logs, commissions, inventory, and calendars across Ashara Wellness branches.
              </p>
            </div>
            <div className="mt-10 border-t border-white/15 pt-6 text-xs leading-6 text-[#bdb7aa] space-y-1">
              <p className="text-[#cdb88f] uppercase tracking-[0.14em]">Demo accounts</p>
              <p>Manager: <span className="text-[#f1ede5]">manager@ashara.et</span></p>
              <p>Accountant: <span className="text-[#f1ede5]">accountant.bole@ashara.et</span></p>
              <p>Reception: <span className="text-[#f1ede5]">reception.bole@ashara.et</span></p>
              <p>Therapist: <span className="text-[#f1ede5]">therapist.amina@ashara.et</span></p>
              <p>Password: <span className="text-[#f1ede5]">Ashara2026!</span></p>
            </div>
          </div>
          <div className="bg-[#fffdfa] p-10 lg:p-14 flex items-center">
            <div className="w-full max-w-md">
              <p className="section-kicker">Authentication</p>
              <h2 className="font-display mt-5 text-4xl text-[var(--ink)]">Staff sign in</h2>
              <p className="mt-3 text-sm leading-7 text-[var(--ink-muted)]">Use your Ashara staff account. Access is role-based and branch-scoped.</p>
              <div className="mt-8">
                <LoginForm />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}