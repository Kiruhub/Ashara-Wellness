import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center px-6">
      <div className="max-w-lg border border-[var(--line)] bg-[#fffdfa] p-8">
        <p className="section-kicker">404</p>
        <h1 className="font-display mt-5 text-4xl text-[var(--ink)]">Page not found</h1>
        <p className="mt-4 text-sm leading-7 text-[var(--ink-muted)]">The page you requested does not exist.</p>
        <Link href="/" className="btn-primary mt-6 inline-flex">Go home</Link>
      </div>
    </div>
  );
}