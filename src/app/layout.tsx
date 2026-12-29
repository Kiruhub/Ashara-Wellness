import type { Metadata } from "next";
import { Cormorant_Garamond, Noto_Sans_Ethiopic, DM_Sans } from "next/font/google";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const body = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ethiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000"),
  title: "Ashara Wellness | Addis Ababa",
  description:
    "Ashara Wellness — premium massage, reflexology, and holistic therapies in Addis Ababa. Book online at our Bole or Kazanchis branch.",
  icons: { icon: "/Ashara.svg" },
  openGraph: {
    title: "Ashara Wellness | Addis Ababa",
    description:
      "Premium massage, reflexology, and holistic therapies in Addis Ababa. Book online at our Bole or Kazanchis branch.",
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
