"use client";

import { useState, useEffect } from "react";

interface StudioStatusBadgeProps {
  openTime?: string;
  closeTime?: string;
  isTemporarilyClosed?: boolean;
  closureReason?: string;
  closedDays?: string[];
}

const EMPTY_ARRAY: string[] = [];

export default function StudioStatusBadge({
  openTime = "10:00",
  closeTime = "20:00",
  isTemporarilyClosed = false,
  closureReason = "",
  closedDays = EMPTY_ARRAY,
}: StudioStatusBadgeProps) {
  const [status, setStatus] = useState<{ isOpen: boolean; label: string }>(() => ({
    isOpen: true,
    label: `OPEN NOW • ${openTime} – ${closeTime}`,
  }));

  useEffect(() => {
    const calculateStatus = () => {
      try {
        // 1. Temporary Festival / Emergency Closure Override
        if (isTemporarilyClosed) {
          setStatus({
            isOpen: false,
            label: `CLOSED TODAY • ${closureReason || "Studio Holiday"}`,
          });
          return;
        }

        // Get current day of week and time in Kathmandu timezone
        const nowKathmandu = new Date().toLocaleString("en-US", { timeZone: "Asia/Kathmandu" });
        const katDate = new Date(nowKathmandu);
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const currentDayName = dayNames[katDate.getDay()];

        // 2. Weekly Closed Days Check (e.g. Sunday or Wednesday)
        if (closedDays && Array.isArray(closedDays) && closedDays.includes(currentDayName)) {
          setStatus({
            isOpen: false,
            label: `CLOSED TODAY • Closed on ${currentDayName}s`,
          });
          return;
        }

        // 3. Regular Operating Hours Check
        const currentMins = katDate.getHours() * 60 + katDate.getMinutes();
        const [openH, openM] = (openTime || "10:00").split(":").map(Number);
        const [closeH, closeM] = (closeTime || "20:00").split(":").map(Number);

        const openMins = openH * 60 + (openM || 0);
        const closeMins = closeH * 60 + (closeM || 0);

        const isOpen = currentMins >= openMins && currentMins < closeMins;

        const format12H = (h: number, m: number) => {
          const ampm = h >= 12 ? "PM" : "AM";
          const displayH = h % 12 || 12;
          const displayM = m < 10 ? `0${m}` : m;
          return `${displayH}:${displayM} ${ampm}`;
        };

        if (isOpen) {
          setStatus({
            isOpen: true,
            label: `OPEN NOW • Closes at ${format12H(closeH, closeM || 0)}`,
          });
        } else {
          setStatus({
            isOpen: false,
            label: `CLOSED NOW • Opens at ${format12H(openH, openM || 0)}`,
          });
        }
      } catch {
        setStatus({ isOpen: true, label: `OPEN NOW • ${openTime} – ${closeTime}` });
      }
    };

    calculateStatus();
    const interval = setInterval(calculateStatus, 60000);
    return () => clearInterval(interval);
  }, [openTime, closeTime, isTemporarilyClosed, closureReason, closedDays]);

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-sans text-[10px] tracking-widest uppercase font-bold border backdrop-blur-md transition-all ${
        status.isOpen
          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
      }`}
    >
      <span className="relative flex h-2 w-2">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
            status.isOpen ? "bg-emerald-400" : "bg-rose-400"
          }`}
        />
        <span
          className={`relative inline-flex rounded-full h-2 w-2 ${
            status.isOpen ? "bg-emerald-500" : "bg-rose-500"
          }`}
        />
      </span>
      <span>{status.label}</span>
    </div>
  );
}
