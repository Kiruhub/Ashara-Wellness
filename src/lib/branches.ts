import type { Locale } from "@/lib/i18n";

export type BranchCode = "FULL_SPA" | "REFLEXOLOGY_ONLY";

export const BRANCH_CODES: readonly BranchCode[] = ["FULL_SPA", "REFLEXOLOGY_ONLY"];

export type Bilingual = { en: string; am: string };

export type BranchMeta = {
  code: BranchCode;
  name: Bilingual;
  short: Bilingual;
  eyebrow: Bilingual;
  title: Bilingual;
  tagline: Bilingual;
  description: Bilingual;
  detail: Bilingual;
};

export const BRANCH_META: Record<BranchCode, BranchMeta> = {
  FULL_SPA: {
    code: "FULL_SPA",
    name: { en: "Ashara Wellness — Full Spa", am: "አሻራ ዌልነስ — ሙሉ ስፓ" },
    short: { en: "Full Spa", am: "ሙሉ ስፓ" },
    eyebrow: { en: "Full Massage & Holistic Spa", am: "ሙሉ ማሳጅና ጤናዊ ስፓ" },
    title: {
      en: "An oasis of calm in the city",
      am: "በከተማው ውስጥ የሰላም ማዕከል",
    },
    tagline: {
      en: "Restore and Rejuvenate Your Body, Mind and Soul",
      am: "ሰውነትዎን፣ አእምሮዎንና መንፈስዎን ያድሱና ይመልሱ",
    },
    description: {
      en: "Our spa treatments go beyond traditional services to completely restore and positively rejuvenate your whole self — body, mind and soul.",
      am: "የስፓ ሕክምናዎቻችን ከባህላዊ አገልግሎቶች በላይ ሆነው ሙሉውን ሰውነትዎን — ሰውነት፣ አእምሮና መንፈስ — ያድሳሉና ይመልሳሉ።",
    },
    detail: {
      en: "Reiki, sound healing, meditation, bodywork and full-body therapies.",
      am: "ሪይኪ፣ የድምፅ ሕክምና፣ ማሰላሰልና የሙሉ ሰውነት ሕክምናዎች።",
    },
  },
  REFLEXOLOGY_ONLY: {
    code: "REFLEXOLOGY_ONLY",
    name: { en: "Ashara Reflexology Studio", am: "አሻራ የሪፍሌክሶሎጂ ስቱዲዮ" },
    short: { en: "Reflexology", am: "ሪፍሌክሶሎጂ" },
    eyebrow: { en: "Dedicated Reflexology Studio", am: "ለሪፍሌክሶሎጂ የተሰጠ ስቱዲዮ" },
    title: {
      en: "Every step holds a path to balance",
      am: "እያንዳንዱ እርምጃ ወደ ሚዛን መንገድ ነው",
    },
    tagline: {
      en: "Precision pressure. Quiet restoration.",
      am: "ትክክለኛ ግፊት። ጸጥ ያለ እድሳት።",
    },
    description: {
      en: "A focused studio dedicated strictly to reflexology and approved aromatic add-ons. Explore the heel, arch, ball and toes — each zone mapped to a gentler, more balanced you.",
      am: "ለሪፍሌክሶሎጂና ለጸደቁ የመዓዛ ተጨማሪዎች ብቻ የተዘጋጀ ስቱዲዮ። የእግር ተረከዝ፣ ቅስት፣ የእግር ኳስና ጣቶችን ያስሱ።",
    },
    detail: {
      en: "Foot reflexology, full-body reflexology and essential oil add-on.",
      am: "የእግር ሪፍሌክሶሎጂ፣ የሙሉ ሰውነት ሪፍሌክሶሎጂና የአስፈላጊ ዘይት ተጨማሪ።",
    },
  },
};

export function localized(value: Bilingual, locale: Locale): string {
  return locale === "am" ? value.am : value.en;
}

export function resolveBranchCode(value?: string | null): BranchCode {
  const normalized = (value ?? "").trim().toUpperCase();
  if (normalized === "REFLEXOLOGY_ONLY" || normalized.startsWith("REFLEXOLOGY")) {
    return "REFLEXOLOGY_ONLY";
  }
  return "FULL_SPA";
}

/**
 * Mirrors /book and prisma/seed.ts:
 * - FULL_SPA offers the complete bookable menu.
 * - REFLEXOLOGY_ONLY offers strictly REFLEXOLOGY services and approved add-ons.
 * Zero-duration retail/consumable rows are never shown as bookable treatments.
 */
export function serviceMatchesBranch(
  code: BranchCode,
  service: { category: string; isApprovedAddOn?: boolean; durationMinutes: number },
): boolean {
  if (service.durationMinutes <= 0) return false;
  if (code === "FULL_SPA") return true;
  return service.category === "REFLEXOLOGY" || Boolean(service.isApprovedAddOn);
}

/**
 * Homepage catalog visibility: Full Spa presents its four core therapy
 * categories on the landing page (add-ons remain bookable on /book), while
 * Reflexology Studio presents reflexology plus approved add-ons.
 */
export function homepageServiceVisible(
  code: BranchCode,
  service: { category: string; isApprovedAddOn?: boolean; durationMinutes: number },
): boolean {
  if (!serviceMatchesBranch(code, service)) return false;
  if (code === "FULL_SPA") {
    return ["PHYSICAL_THERAPY", "MASSAGE", "MIND_BODY", "REFLEXOLOGY"].includes(service.category);
  }
  return true;
}

export function buildBookHref(
  locale: Locale,
  code: BranchCode,
  branchId?: string,
): string {
  const target = branchId || code;
  return `/book?lang=${locale}&branch=${encodeURIComponent(target)}`;
}

export function buildHomeHref(locale: Locale, code: BranchCode): string {
  return `/?lang=${locale}&branch=${code}`;
}

export type HeroBeat = {
  id: string;
  label: Bilingual;
  note: Bilingual;
  /** Scroll position fraction (0..1) at which this beat is fully in focus. */
  at: number;
};

export const FULL_SPA_BEATS: readonly HeroBeat[] = [
  {
    id: "arrival",
    at: 0,
    label: { en: "Arrival", am: "መምጣት" },
    note: {
      en: "Settle onto a warm table. Breath slows as the room falls quiet.",
      am: "በሞቅ ያለ አልጋ ላይ ይዘናጉ፤ ክፍሉ ሲሰነጠቅ ትንፋሽዎ ይረጋል።",
    },
  },
  {
    id: "upper-back",
    at: 0.35,
    label: { en: "Upper Back", am: "የላይኛው ጀርባ" },
    note: {
      en: "Slow, deliberate work along the spine releases the weight of the day.",
      am: "በጀርባ አጥንት ላይ የሚደረግ ቀስተኛ ሕክምና የቀኑን ድካም ያስወግዳል።",
    },
  },
  {
    id: "shoulders",
    at: 0.68,
    label: { en: "Shoulders", am: "ትከሻዎች" },
    note: {
      en: "Warm pressure opens tight shoulders and restores effortless posture.",
      am: "ሙቅ ግፊት የትከሻ ውጥረትን በመፍታት ቀላል አቋምን ይመልሳል።",
    },
  },
  {
    id: "flow",
    at: 1,
    label: { en: "Whole-Body Flow", am: "የሙሉ ሰውነት ፍሰት" },
    note: {
      en: "Long, flowing strokes bring body, mind and soul back into balance.",
      am: "ረጅምና ቀስተኛ እንቅስቃሴዎች ሰውነትን፣ አእምሮንና መንፈስን ወደ ሚዛን ይመልሳሉ።",
    },
  },
];

export type HeroZone = {
  id: string;
  label: Bilingual;
  benefit: Bilingual;
  /** Position in normalized scene coordinates used for 3D markers and DOM chips. */
  position: [number, number, number];
};

export const FULL_SPA_ZONES: readonly HeroZone[] = [
  {
    id: "shoulders",
    label: { en: "Shoulders", am: "ትከሻዎች" },
    benefit: {
      en: "Eases desk tension and opens the chest for deeper, freer breathing.",
      am: "የትከሻ ውጥረትን በማስታገስ የደረትን ክፍተትና ትንፋሽን ያሻሽላል።",
    },
    position: [-0.62, 0.42, 0.35],
  },
  {
    id: "upper-back",
    label: { en: "Upper Back", am: "የላይኛው ጀርባ" },
    benefit: {
      en: "Releases chronic tightness along the spine and restores natural alignment.",
      am: "በጀርባ አጥንት አብሮ ያለውን ረጅም ውጥረት በመፍታት የተፈጥሮ አቋምን ይመልሳል።",
    },
    position: [0.05, 0.46, -0.05],
  },
  {
    id: "lower-back",
    label: { en: "Lower Back", am: "የታችኛው ጀርባ" },
    benefit: {
      en: "Softens lumbar stiffness and encourages deep, restorative relaxation.",
      am: "የወገብ ጥንካሬን በማለስለስ ጥልቅ ዘና እንዲሰማዎት ይረዳል።",
    },
    position: [0.02, 0.36, -1.05],
  },
];

export const REFLEXOLOGY_ZONES: readonly HeroZone[] = [
  {
    id: "toes",
    label: { en: "Toes", am: "የእግር ጣቶች" },
    benefit: {
      en: "Gentle toe pressure is mapped to the head, sinuses and clarity of mind.",
      am: "ለስላሳ የጣት ግፊት ከራስና ከአእምሮ ግልጽነት ጋር የተያያዘ ነው።",
    },
    position: [0.02, 0.42, 1.42],
  },
  {
    id: "ball",
    label: { en: "Ball of Foot", am: "የእግር ኳስ" },
    benefit: {
      en: "Supports heart, lung and upper-body ease through targeted pressure.",
      am: "በታለመ ግፊት ለልብ፣ ለሳንባና ለላይኛው ሰውነት ጥሩ ስሜት ይሰጣል።",
    },
    position: [0.0, 0.38, 0.85],
  },
  {
    id: "arch",
    label: { en: "Arch", am: "የእግር ቅስት" },
    benefit: {
      en: "Balances digestion and eases tension through the mid-body.",
      am: "የምግብ መፈጨትን ያመጣጥናል፤ በመካከለኛው ሰውነት ላይ ያለውን ውጥረት ያስታግሳል።",
    },
    position: [0.18, 0.34, 0.05],
  },
  {
    id: "heel",
    label: { en: "Heel", am: "ተረከዝ" },
    benefit: {
      en: "Deep heel pressure grounds the nervous system and soothes the lower back.",
      am: "ጥልቅ የተረከዝ ግፊት ነርቭ ሥርዓትን ያረጋጋልና የታችኛውን ጀርባ ያስታግሳል።",
    },
    position: [-0.02, 0.36, -0.95],
  },
];

export function beatsForBranch(code: BranchCode): readonly HeroBeat[] {
  return code === "FULL_SPA" ? FULL_SPA_BEATS : REFLEXOLOGY_ONLY_BEATS;
}

export function zonesForBranch(code: BranchCode): readonly HeroZone[] {
  return code === "FULL_SPA" ? FULL_SPA_ZONES : REFLEXOLOGY_ZONES;
}

export const REFLEXOLOGY_ONLY_BEATS: readonly HeroBeat[] = [
  {
    id: "heel",
    at: 0,
    label: { en: "Grounding", am: "መሠረት መያዝ" },
    note: {
      en: "Begin at the heel — a quiet reset for the whole nervous system.",
      am: "ከተረከዝ ይጀምሩ፤ ለነርቭ ሥርዓት ሙሉ ዳግም ማስጀመሪያ።",
    },
  },
  {
    id: "arch",
    at: 0.35,
    label: { en: "The Arch", am: "የእግር ቅስት" },
    note: {
      en: "Trace the arch to release accumulated tension and restore inner flow.",
      am: "የቅስት መስመርን በመከተል የተከማቸ ውጥረትን ያስለቅቁ።",
    },
  },
  {
    id: "ball",
    at: 0.68,
    label: { en: "The Ball", am: "የእግር ኳስ" },
    note: {
      en: "Targeted pressure across the ball opens warmth through the body.",
      am: "በእግር ኳስ ላይ የሚደረግ ግፊት በሰውነት ውስጥ ሙቀትን ያሰራጫል።",
    },
  },
  {
    id: "toes",
    at: 1,
    label: { en: "The Toes", am: "የእግር ጣቶች" },
    note: {
      en: "Finish with light, precise pressure for clarity and deep calm.",
      am: "ለግልጽነትና ለጥልቅ መረጋጋት በቀላልና ትክክለኛ ግፊት ያጠናቅቁ።",
    },
  },
];
