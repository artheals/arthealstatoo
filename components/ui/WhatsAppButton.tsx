"use client";

import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

export default function WhatsAppButton({ phone }: { phone?: string }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin || !phone) return null;

  // Format the phone number (remove spaces, pluses for the wa.me link)
  const formattedPhone = phone.replace(/[^0-9]/g, "");
  const waLink = `https://wa.me/${formattedPhone}`;

  return (
    <a
      href={waLink}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-6 right-6 md:bottom-10 md:right-10 z-50 flex items-center justify-center gap-3 bg-zinc-900/80 backdrop-blur-md border border-white/10 text-white px-4 py-4 rounded-full shadow-2xl hover:bg-white hover:text-black transition-all duration-300 group overflow-hidden"
    >
      <MessageCircle size={24} className="group-hover:scale-110 transition-transform duration-300" />
      <span className="font-sans text-xs tracking-widest uppercase font-bold max-w-0 opacity-0 group-hover:max-w-xs group-hover:opacity-100 group-hover:ml-2 transition-all duration-500 whitespace-nowrap overflow-hidden">
        Consult via WhatsApp
      </span>
    </a>
  );
}
