"use client";

import { useState, useEffect } from "react";
import {
  Mail,
  CheckCircle2,
  AlertTriangle,
  Send,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  Clock,
} from "lucide-react";

interface EmailAutomationStatus {
  configured: boolean;
  fromEmail: string;
  alertEmail: string;
  usingSandboxSender: boolean;
}

interface EmailAutomationCardProps {
  studioEmail?: string;
}

export default function EmailAutomationCard({ studioEmail }: EmailAutomationCardProps) {
  const [status, setStatus] = useState<EmailAutomationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [testRecipient, setTestRecipient] = useState(studioEmail || "");
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [runningReminders, setRunningReminders] = useState(false);
  const [reminderResult, setReminderResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/email")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setStatus({
          configured: Boolean(data.configured),
          fromEmail: data.fromEmail || "",
          alertEmail: data.alertEmail || "",
          usingSandboxSender: Boolean(data.usingSandboxSender),
        });
        if (!testRecipient && (data.alertEmail || studioEmail)) {
          setTestRecipient(data.alertEmail || studioEmail || "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setSendingTest(true);
    setTestResult(null);

    try {
      const res = await fetch("/api/admin/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testRecipient.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({
          type: "success",
          message: `Test email delivered to ${data.to} (Resend ID: ${data.emailId}).`,
        });
      } else {
        setTestResult({
          type: "error",
          message: data.error || "Could not deliver test email.",
        });
      }
    } catch {
      setTestResult({
        type: "error",
        message: "Network error sending test email.",
      });
    } finally {
      setSendingTest(false);
    }
  };

  const isLiveCustomDomain = status?.configured && !status?.usingSandboxSender;
  const isLiveSandbox = status?.configured && status?.usingSandboxSender;

  return (
    <section className="flex flex-col gap-6 bg-white/5 border border-white/10 p-8 md:p-10 rounded-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="font-sans text-xs uppercase tracking-widest font-bold text-white flex items-center gap-2">
            <Mail size={16} className="text-emerald-400" />
            <span>Automated Email Engine (Resend)</span>
          </span>
          <p className="font-sans text-xs text-white/50 max-w-xl leading-relaxed">
            Automatically dispatches branded receipts, owner booking alerts, session confirmations with Google Calendar links, and post-session aftercare guides.
          </p>
        </div>

        {loading ? (
          <span className="px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-white/5 text-white/40 border border-white/10">
            Checking...
          </span>
        ) : isLiveCustomDomain ? (
          <span className="px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-wider font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
            <ShieldCheck size={13} /> Live • Domain Authenticated
          </span>
        ) : isLiveSandbox ? (
          <span className="px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-wider font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
            <AlertTriangle size={13} /> Sandbox Sender Only
          </span>
        ) : (
          <span className="px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-wider font-bold bg-white/10 text-white/60 border border-white/15">
            Preview Mode • Not Connected
          </span>
        )}
      </div>

      {/* Config Summary Grid */}
      {status && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-black/50 border border-white/10 rounded-xl p-5 text-xs">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono block mb-1">
              Active Sender (From)
            </span>
            <span className="text-white font-mono break-all">{status.fromEmail}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono block mb-1">
              Studio Owner Alert Inbox
            </span>
            <span className="text-white font-mono break-all">
              {status.alertEmail || "Not configured"}
            </span>
          </div>
        </div>
      )}

      {/* Active Automation Triggers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-white/70">
        {[
          "Online Booking → Client Request Receipt",
          "Online Booking → Studio Owner Alert Email",
          "Assign Time & Confirm → Prep Guide + Google Calendar",
          "Reschedule (Edit Details) → Updated Time & Calendar",
          "24h Before Session (9 AM NPT) → Tomorrow Reminder",
          "Decline / Cancel → Appointment Update + Rebook Link",
          "Mark Completed → Aftercare Protocol + Google Review",
        ].map((trigger) => (
          <div
            key={trigger}
            className="flex items-center gap-2 bg-black/30 border border-white/5 rounded-xl px-3.5 py-2.5"
          >
            <CheckCircle2
              size={13}
              className={status?.configured ? "text-emerald-400 shrink-0" : "text-white/25 shrink-0"}
            />
            <span>{trigger}</span>
          </div>
        ))}
      </div>

      {/* 24-Hour Reminder Cron Manual Trigger */}
      <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="font-sans text-[10px] tracking-widest uppercase text-white/55 flex items-center gap-1.5">
              <Clock size={12} className="text-emerald-400" />
              <span>Daily 24-Hour Session Reminders</span>
            </span>
            <span className="text-xs text-white/45">
              Runs automatically every morning at 9:00 AM Nepal Time for tomorrow&apos;s confirmed clients (duplicate-safe).
            </span>
          </div>
          <button
            type="button"
            disabled={runningReminders || !status?.configured}
            onClick={async () => {
              setRunningReminders(true);
              setReminderResult(null);
              try {
                const res = await fetch("/api/cron/booking-reminders", {
                  method: "POST",
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                  setReminderResult({
                    type: "error",
                    message: data.error || "Could not run reminder job.",
                  });
                } else if (data.eligible === 0) {
                  setReminderResult({
                    type: "success",
                    message: `No confirmed sessions with email scheduled for tomorrow (${data.targetDate}).`,
                  });
                } else {
                  setReminderResult({
                    type: "success",
                    message: `Checked ${data.targetDate}: ${data.sent} sent, ${data.skipped} already reminded${data.failed ? `, ${data.failed} failed` : ""}.`,
                  });
                }
              } catch {
                setReminderResult({
                  type: "error",
                  message: "Network error triggering reminder job.",
                });
              } finally {
                setRunningReminders(false);
              }
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-white border border-white/15 text-xs font-sans uppercase tracking-wider font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            {runningReminders ? (
              <RefreshCw size={13} className="animate-spin" />
            ) : (
              <Clock size={13} />
            )}
            <span>{runningReminders ? "Checking..." : "Send Tomorrow's Reminders"}</span>
          </button>
        </div>

        {reminderResult && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
              reminderResult.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {reminderResult.type === "success" ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertCircle size={15} className="shrink-0" />
            )}
            <span>{reminderResult.message}</span>
          </div>
        )}
      </div>

      {/* Live Test Email Box */}
      <form
        onSubmit={handleSendTest}
        className="pt-4 border-t border-white/10 flex flex-col gap-3"
      >
        <label
          htmlFor="test-email-recipient"
          className="font-sans text-[10px] tracking-widest uppercase text-white/50"
        >
          Send Live Verification Test Email
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="test-email-recipient"
            type="email"
            required
            placeholder="owner@arthealstattoo.com"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            className="flex-1 min-h-[44px] bg-black/60 border border-white/15 focus:border-white/40 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors"
          />
          <button
            type="submit"
            disabled={sendingTest || !status?.configured}
            className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-black px-5 py-2.5 rounded-xl text-xs font-sans uppercase tracking-wider font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            {sendingTest ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Send size={14} />
            )}
            <span>{sendingTest ? "Sending..." : "Send Test Email"}</span>
          </button>
        </div>

        {testResult && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
              testResult.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {testResult.type === "success" ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertCircle size={15} className="shrink-0" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
      </form>
    </section>
  );
}
