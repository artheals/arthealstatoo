"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SmoothScroll from "@/components/SmoothScroll";
import CustomCursor from "@/components/CustomCursor";
import WhatsAppButton from "@/components/ui/WhatsAppButton";

export default function ClientLayoutWrapper({
  children,
  phone,
}: {
  children: React.ReactNode;
  phone?: string;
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
        <Navbar />
        <main className="flex-grow">{children}</main>
        <Footer />
        <WhatsAppButton phone={phone} />
      </SmoothScroll>
    </div>
  );
}
