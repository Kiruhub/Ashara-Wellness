"use client";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="max-w-2xl border border-[var(--line)] bg-[#fffdfa] p-8">
      <p className="section-kicker">Action error</p>
      <h1 className="font-display mt-5 text-3xl text-[var(--ink)]">Could not complete action</h1>
      <p className="mt-4 text-sm leading-7 text-[var(--ink-muted)]">{error.message || "An unexpected error occurred."}</p>
      <p className="mt-3 text-xs text-[var(--ink-muted)]">If this was a validation or permission issue, adjust the input and try again.</p>
      <button onClick={reset} className="btn-primary mt-6">Try again</button>
    </div>
  );
}