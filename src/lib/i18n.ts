export type Locale = "en" | "am";

export const locales: Locale[] = ["en", "am"];
export const defaultLocale: Locale = "en";

type Dict = Record<string, { en: string; am: string }>;

export const dict: Dict = {
  brand: { en: "Ashara Wellness", am: "አሻራ ዌልነስ" },
  tagline: { en: "Restore and Rejuvenate Your Body, Mind and Soul", am: "ሰውነትዎን፣ አእምሮዎንና መንፈስዎን ያድሱና ይመልሱ" },
  scheduleAppointment: { en: "Schedule an Appointment", am: "ቀጠሮ ያስያዙ" },
  bookNow: { en: "Book an appointment", am: "ቀጠሮ ይያዙ" },
  about: { en: "About Us", am: "ስለ እኛ" },
  contact: { en: "Contact Us", am: "ያግኙን" },
  gallery: { en: "Gallery", am: "ጋለሪ" },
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

const serviceCategoryLabels: Record<string, { en: string; am: string }> = {
  PHYSICAL_THERAPY: { en: "Physical Therapies", am: "የፊዚካል ሕክምናዎች" },
  MASSAGE: { en: "Massage Treatments", am: "የማሳጅ ሕክምናዎች" },
  MIND_BODY: { en: "Mind-Body Practices", am: "የአእምሮና ሰውነት ልምምዶች" },
  REFLEXOLOGY: { en: "Reflexology", am: "ሪፍሌክሶሎጂ" },
  HOLISTIC: { en: "Holistic Therapies", am: "የተፈጥሮ ሕክምናዎች" },
  ADDON: { en: "Add-Ons", am: "ተጨማሪ አገልግሎቶች" },
  RETAIL: { en: "Retail", am: "ችርቻሮ" },
  CONSUMABLE: { en: "Consumables", am: "የሚጠቀሙ ዕቃዎች" },
  GENERAL: { en: "General", am: "አጠቃላይ" },
};

export function categoryLabel(category: string, locale: Locale): string {
  return serviceCategoryLabels[category]?.[locale] ?? category.replace(/_/g, " ");
}