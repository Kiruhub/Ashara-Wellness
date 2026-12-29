export function formatETB(amount: number | string | { toString(): string }) {
  const n = typeof amount === "number" ? amount : Number(amount.toString());
  return new Intl.NumberFormat("en-ET", { style: "currency", currency: "ETB", maximumFractionDigits: 2 }).format(n);
}

export function formatDateTime(iso: string | Date, locale: "en" | "am" = "en") {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

/** Formats fractional EAT hours (e.g. 8.5 -> "8:30 AM", 18 -> "6:00 PM"). */
export function formatEatHour(hour: number): string {
  const totalMinutes = Math.round(hour * 60);
  const hh24 = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  const suffix = hh24 >= 12 ? "PM" : "AM";
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${hh12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export function formatHourRange(openHour: number, closeHour: number): string {
  return `${formatEatHour(openHour)} – ${formatEatHour(closeHour)}`;
}

export function toDateTimeLocalValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return `${y}-${m}-${d}T${hh}:${mm}`;
}