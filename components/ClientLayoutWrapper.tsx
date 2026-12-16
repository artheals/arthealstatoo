"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SmoothScroll from "@/components/SmoothScroll";
import CustomCursor from "@/components/CustomCursor";
import WhatsAppButton from "@/components/ui/WhatsAppButton";
import type { SiteSettings } from "@/lib/supabase/queries";

export default function ClientLayoutWrapper({
  children,
  phone,
  settings,
}: {
  children: React.ReactNode;
  phone?: string;
  settings?: SiteSettings | null;
}) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin) {
    return <div className="cursor-auto min-h-screen bg-[#0e1017] text-white">{children}</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <CustomCursor />
      <SmoothScroll>
        <Navbar initialSettings={settings} />
        <main className="flex-grow">{children}</main>
        <Footer initialSettings={settings} />
        <WhatsAppButton phone={phone} />
      </SmoothScroll>
    </div>
  );
}
