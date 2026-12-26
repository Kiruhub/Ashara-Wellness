export type Locale = "en" | "am";

export const locales: Locale[] = ["en", "am"];
export const defaultLocale: Locale = "en";

type Dict = Record<string, { en: string; am: string }>;

export const dict: Dict = {
  brand: { en: "Ashara Wellness", am: "አሻራ ዌልነስ" },
  tagline: { en: "Restore balance. Renew energy.", am: "ሚዛንን ይመለሱ። ኃይልን ያድሱ።" },
  bookNow: { en: "Book an appointment", am: "ቀጠሮ ይያዙ" },
  services: { en: "Services", am: "አገልግሎቶች" },
  branches: { en: "Branches", am: "ቅርንጫፎች" },
  branch: { en: "Branch", am: "ቅርንጫፍ" },
  selectBranch: { en: "Select a branch", am: "ቅርንጫፍ ይምረጡ" },
  selectService: { en: "Select a service", am: "አገልግሎት ይምረጡ" },
  therapist: { en: "Therapist", am: "ቴራፒስት" },
  anyTherapist: { en: "Any available therapist", am: "ማንኛውም የሚገኝ ቴራፒስት" },
  date: { en: "Date", am: "ቀን" },
  time: { en: "Time", am: "ሰዓት" },
  yourDetails: { en: "Your details", am: "የእርስዎ መረጃ" },
  fullName: { en: "Full name", am: "ሙሉ ስም" },
  phone: { en: "Phone number", am: "ስልክ ቁጥር" },
  email: { en: "Email (optional)", am: "ኢሜይል (አማራጭ)" },
  notes: { en: "Notes (optional)", am: "ማስታወሻ (አማራጭ)" },
  confirmBooking: { en: "Confirm booking", am: "ቀጠሮ ያረጋግጡ" },
  bookingConfirmed: { en: "Booking request received", am: "የቀጠሮ ጥያቄዎ ተቀብሏል" },
  bookingConfirmedBody: {
    en: "We have received your booking request. Our reception team will confirm shortly.",
    am: "የቀጠሮ ጥያቄዎን ተቀብለናል። የመቀበያ ቡድናችን በቅርቡ ያረጋግጣል።",
  },
  duration: { en: "Duration", am: "ቆይታ" },
  minutes: { en: "min", am: "ደቂቃ" },
  price: { en: "Price", am: "ዋጋ" },
  login: { en: "Staff login", am: "የሰራተኛ መግቢያ" },
  logout: { en: "Sign out", am: "ውጣ" },
  dashboard: { en: "Dashboard", am: "ዳሽቦርድ" },
  noSlots: { en: "No available slots for this date.", am: "ለዚህ ቀን የሚገኝ ቦታ የለም።" },
  selectBranchFirst: { en: "Select a branch to see available services.", am: "የሚገኙ አገልግሎቶችን ለማየት ቅርንጫፍ ይምረጡ።" },
  reflexologyOnly: { en: "Reflexology Only", am: "ሪፍሌክሶሎጂ ብቻ" },
  fullSpa: { en: "Full Spa", am: "ሙሉ ስፓ" },
};

export function t(key: keyof typeof dict, locale: Locale): string {
  return dict[key]?.[locale] ?? dict[key]?.en ?? String(key);
}

export function getLocale(value?: string | null): Locale {
  return value === "am" ? "am" : "en";
}