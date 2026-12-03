import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";
import ClientLayoutWrapper from "@/components/ClientLayoutWrapper";
import { getSiteSettings } from "@/lib/supabase/queries";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  weight: ["300", "400", "500", "600", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Art Heals | Tattoo Studio & Gallery — Kathmandu, Nepal",
  description: "Art Heals is a premier tattoo studio and gallery in Kathmandu, Nepal. Specializing in bespoke fine-art realism, custom designs, and healing projects. Walk-ins & Appointments.",
  keywords: ["Tattoo Studio Kathmandu", "Tattoo Artist Nepal", "Kathmandu Tattoo Gallery", "Fine Art Tattoos Nepal", "Thamel Tattoo Studio", "Art Heals Kathmandu"],
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-icon.png",
  },
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: "Art Heals | Tattoo Studio & Gallery",
    description: "Tattoo Studio & Gallery — Kathmandu, Nepal. Walk-ins & Appointments.",
    url: SITE_URL,
    siteName: "Art Heals Tattoo Studio",
    images: [
      {
        url: "/images/branding/og-image.png",
        width: 1200,
        height: 630,
        alt: "Art Heals Tattoo Studio & Gallery",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Art Heals | Tattoo Studio & Gallery",
    description: "Tattoo Studio & Gallery — Kathmandu, Nepal. Walk-ins & Appointments.",
    images: ["/images/branding/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getSiteSettings();
  const phone = settings?.phone || "";

  return (
    <html lang="en" className={`${cormorant.variable} ${inter.variable} bg-black text-white antialiased no-scrollbar`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: `
          ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
          * { -ms-overflow-style: none !important; scrollbar-width: none !important; }
          html, body { overflow-x: hidden !important; }
        `}} />
      </head>
      <body className="font-sans min-h-screen flex flex-col selection:bg-white selection:text-black no-scrollbar">
        <ClientLayoutWrapper phone={phone}>
          {children}
        </ClientLayoutWrapper>
      </body>
    </html>
  );
}
