/**
 * Public pages must still render meaningful content when the database is not
 * configured or temporarily unreachable (otherwise Next.js serializes the
 * server exception to the client as "Minified React error #441").
 */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function safeDbRead<T>(
  label: string,
  fn: () => Promise<T>,
  fallback: NoInfer<T>,
): Promise<{ data: T; ok: boolean }> {
  if (!isDatabaseConfigured()) {
    console.error(`[db] ${label}: DATABASE_URL is not configured`);
    return { data: fallback, ok: false };
  }
  try {
    return { data: await fn(), ok: true };
  } catch (error) {
    console.error(`[db] ${label} failed:`, error);
    return { data: fallback, ok: false };
  }
}
