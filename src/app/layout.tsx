import type { Metadata } from "next";
import { Cormorant_Garamond, Noto_Sans_Ethiopic, Roboto } from "next/font/google";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const body = Roboto({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const ethiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000"),
  title: "Ashara Wellness — Restore and Rejuvenate Your Body, Mind and Soul",
  description: "Restore and Rejuvenate Your Body, Mind and Soul. Visit our spa: an oasis of calm on Cape Verde St, Addis Ababa. Spa, Massage, Reflexology, Physical Therapies, Yoga and Mind-body Practices.",
  keywords: ["Spa", "Massage", "Reflexology", "Physical Therapies", "Yoga", "Mind-body Practices", "Ashara Wellness", "Addis Ababa"],
  icons: { icon: "/Ashara.svg" },
  openGraph: {
    title: "Ashara Wellness — Restore and Rejuvenate Your Body, Mind and Soul",
    description:
      "Visit our spa: an oasis of calm in the city. Book physical therapies, massage treatments and mind-body practices on Cape Verde St, Addis Ababa.",
    images: [{ url: "/Ashara.jpg", width: 1344, height: 756, alt: "Ashara Wellness" }],
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${ethiopic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[var(--paper)] text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
