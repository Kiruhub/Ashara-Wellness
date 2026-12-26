"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const isMinified = /Minified React error/i.test(error.message || "");
  return (
    <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center px-6">
      <div className="max-w-lg border border-[var(--line)] bg-[#fffdfa] p-8">
        <p className="section-kicker">Error</p>
        <h1 className="font-display mt-5 text-4xl text-[var(--ink)]">Something went wrong</h1>
        <p className="mt-4 text-sm leading-7 text-[var(--ink-muted)]">
          {isMinified
            ? "The server could not complete this request. Please check the deployment environment (DATABASE_URL, AUTH_SECRET) and try again."
            : error.message || "An unexpected error occurred."}
        </p>
        {error.digest && (
          <p className="mt-3 text-xs text-[var(--ink-muted)]">Reference: {error.digest}</p>
        )}
        <button onClick={reset} className="btn-primary mt-6">Try again</button>
      </div>
    </div>
  );
}
