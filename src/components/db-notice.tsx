import { type Locale } from "@/lib/i18n";

/** Shown on public pages when the backing database is unavailable. */
export function DbNotice({ locale }: { locale: Locale }) {
  return (
    <div
      role="status"
      className="border border-[#c9a86a] bg-[#fbf4e4] px-6 py-4 text-sm leading-7 text-[#5c471c]"
    >
      {locale === "am"
        ? "የመስመር ላይ ቀጠሮ አገልግሎት በአሁኑ ጊዜ በጊዜያዊነት አይገኝም። እባክዎን ወደ ቅርንጫፉ በስልክ ይደውሉ ወይም በኋላ እንደገና ይሞክሩ።"
        : "Online booking is temporarily unavailable while we connect our reservation system. Please call a branch directly or try again shortly."}
    </div>
  );
}
