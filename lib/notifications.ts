/**
 * Art Heals Tattoo Studio — Email & WhatsApp Notification Engine
 *
 * Uses 100% inline-styled, table-based HTML templates for reliable rendering across
 * Gmail (Web/iOS/Android), Apple Mail, and Outlook, paired with plain-text fallbacks
 * for optimal inbox deliverability.
 */

import {
  buildBookingCalendarData,
  formatDateLabel,
  isSpecificArtistPreference,
  isUnassignedTimeSlot,
  formatTimeSlotDisplay,
  STUDIO_TIMEZONE,
} from "@/lib/slots";

export type BookingEmailEvent =
  | "received"
  | "confirmed"
  | "rescheduled"
  | "reminder"
  | "cancelled"
  | "completed";

export interface BookingNotificationData {
  bookingRef?: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  requestedDate: string;
  requestedTimeSlot: string;
  preferredArtist?: string;
  placement?: string;
  size?: string;
  concept?: string;
  healthNotes?: string;
}

export interface StudioInfo {
  studioName?: string;
  phone?: string;
  email?: string;
  address?: string;
  googleMapsUrl?: string;
}

export interface DispatchOptions {
  /** When true, builds and returns notification payloads without calling Resend. */
  dryRun?: boolean;
}

const SITE_URL = "https://arthealstattoo.com";
const DEFAULT_FROM_EMAIL = "Art Heals Studio <onboarding@resend.dev>";
const DEFAULT_MAPS_URL =
  "https://www.google.com/maps/dir//Art+Heals.+Tattoo+and+Gallery,+Thamel+Bhagwati+Marg,+Kathmandu+44600,+Nepal/@27.7147954,85.3113644,17z";

const DEFAULT_STUDIO: StudioInfo = {
  studioName: "Art Heals Tattoo Studio",
  email: "info@arthealstattoo.com",
  address: "Thamel, Bhagwati Marg, Kathmandu, Nepal",
  googleMapsUrl: DEFAULT_MAPS_URL,
};

function escapeHtml(value: string | undefined | null): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHttpUrl(url: string | undefined | null, fallback: string): string {
  if (!url) return fallback;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return fallback;
}

function resolveStudio(studio?: StudioInfo) {
  const name = studio?.studioName?.trim() || DEFAULT_STUDIO.studioName!;
  const address = studio?.address?.trim() || DEFAULT_STUDIO.address!;
  const email = studio?.email?.trim() || DEFAULT_STUDIO.email!;
  const rawPhone = studio?.phone?.trim() || "";
  // Never display synthetic placeholder phone numbers
  const phone = rawPhone && !rawPhone.includes("9800000000") ? rawPhone : "";
  const googleMapsUrl = sanitizeHttpUrl(studio?.googleMapsUrl, DEFAULT_MAPS_URL);
  return { name, address, email, phone, googleMapsUrl };
}

function formatFriendlyDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "To be confirmed";
  return formatDateLabel(dateStr, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "Upcoming Session";
  return formatDateLabel(dateStr, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatArtistForTable(artist?: string): string {
  if (isSpecificArtistPreference(artist) && artist?.trim()) {
    return artist.trim();
  }
  return "Resident Artist (Studio Assigned)";
}

function formatEmailTimeWindow(slot?: string): string {
  if (isUnassignedTimeSlot(slot)) {
    return formatTimeSlotDisplay(slot);
  }
  return `${(slot || "").trim()} (Nepal Time)`;
}

function renderSummaryRows(rows: Array<{ label: string; value: string; highlight?: string }>): string {
  return rows
    .map((row, idx) => {
      const isLast = idx === rows.length - 1;
      const borderStyle = isLast ? "" : "border-bottom:1px solid #27272a;";
      const valColor = row.highlight || "#ffffff";
      return `
        <tr>
          <td style="padding:10px 0;${borderStyle}font-size:13px;color:#a1a1aa;vertical-align:top;width:40%;">
            ${escapeHtml(row.label)}
          </td>
          <td style="padding:10px 0;${borderStyle}font-size:13px;color:${valColor};font-weight:600;text-align:right;vertical-align:top;width:60%;">
            ${escapeHtml(row.value)}
          </td>
        </tr>`;
    })
    .join("");
}

function renderEmailShell(params: {
  title: string;
  preheader: string;
  eyebrow: string;
  eyebrowColor: string;
  heading: string;
  badgeText: string;
  badgeBg: string;
  badgeBorder: string;
  badgeColor: string;
  bodyHtml: string;
  footerNote?: string;
  studio: ReturnType<typeof resolveStudio>;
}): string {
  const contactLine = [params.studio.address, params.studio.phone]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" &bull; ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${escapeHtml(params.preheader)}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#09090b;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#121215;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:36px 32px 26px 32px;text-align:center;border-bottom:1px solid #27272a;">
              <div style="font-size:11px;line-height:1.4;text-transform:uppercase;letter-spacing:0.24em;color:${params.eyebrowColor};font-weight:700;">
                ${escapeHtml(params.eyebrow)}
              </div>
              <h1 style="margin:10px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:25px;line-height:1.25;font-weight:400;letter-spacing:0.02em;color:#ffffff;">
                ${escapeHtml(params.heading)}
              </h1>
              <div style="margin-top:14px;">
                <span style="display:inline-block;background-color:${params.badgeBg};border:1px solid ${params.badgeBorder};color:${params.badgeColor};font-size:11px;font-weight:600;letter-spacing:0.1em;padding:5px 14px;border-radius:999px;">
                  ${escapeHtml(params.badgeText)}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 32px 32px;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:22px 32px 28px 32px;text-align:center;border-top:1px solid #27272a;background-color:#0e0e11;">
              ${
                params.footerNote
                  ? `<p style="margin:0 0 12px 0;font-size:12px;line-height:1.6;color:#a1a1aa;">${escapeHtml(params.footerNote)}</p>`
                  : ""
              }
              <div style="font-size:12px;font-weight:600;color:#e4e4e7;margin-bottom:4px;">
                ${escapeHtml(params.studio.name)}
              </div>
              <div style="font-size:11px;line-height:1.6;color:#71717a;">
                ${contactLine}<br>
                <a href="${SITE_URL}" style="color:#a1a1aa;text-decoration:none;">arthealstattoo.com</a>
                ${
                  params.studio.email
                    ? ` &bull; <a href="mailto:${escapeHtml(params.studio.email)}" style="color:#a1a1aa;text-decoration:none;">${escapeHtml(params.studio.email)}</a>`
                    : ""
                }
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

/**
 * 1. Client Email: Booking Request Received
 */
export function generateRequestReceivedEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Pending";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);

  const timeWindowDisplay = formatEmailTimeWindow(data.requestedTimeSlot);
  const unassigned = isUnassignedTimeSlot(data.requestedTimeSlot);
  const subject = `Booking Request Received (${ref}) — ${studio.name}`;
  const preheader = unassigned
    ? `We received your appointment request for ${shortDate}. Our studio will assign your exact time within 24 hours.`
    : `We received your request for ${shortDate} (${data.requestedTimeSlot}). Our team will confirm within 24 hours.`;

  const summaryRows = renderSummaryRows([
    { label: "Preferred Date", value: fullDate },
    { label: unassigned ? "Time Preference" : "Time Window", value: timeWindowDisplay },
    { label: "Artist", value: artistDisplay },
    { label: "Placement", value: data.placement?.trim() || "To be discussed" },
    { label: "Estimated Size", value: data.size?.trim() || "Consult in studio" },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Thank you for reaching out to ${escapeHtml(studio.name)}. We have received your appointment request and our resident team is reviewing your concept to allocate the right session length.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:22px;">
      ${summaryRows}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#1a1712;border:1px solid #3f3524;border-left:3px solid #c5a059;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;font-size:13px;line-height:1.65;color:#d4d4d8;">
          <strong style="color:#ffffff;">What Happens Next:</strong> Our studio will assign your exact session time and send your confirmation (with a Google Calendar invite) via email and WhatsApp within 24 hours. Need to share extra references or adjust your date? Simply reply directly to this email.
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#c5a059",
    heading: "Booking Request Received",
    badgeText: `Reference: ${ref}`,
    badgeBg: "#27272a",
    badgeBorder: "#3f3f46",
    badgeColor: "#e4e4e7",
    bodyHtml,
    studio,
  });

  const text = [
    `${studio.name} — Booking Request Received`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `Thank you for reaching out to ${studio.name}. We have received your appointment request and our resident team is reviewing your concept alongside our studio schedule.`,
    "",
    `Preferred Date: ${fullDate}`,
    `${unassigned ? "Time Preference" : "Time Window"}: ${timeWindowDisplay}`,
    `Artist: ${artistDisplay}`,
    `Placement: ${data.placement?.trim() || "To be discussed"}`,
    `Estimated Size: ${data.size?.trim() || "Consult in studio"}`,
    "",
    "What Happens Next: Our studio will assign your exact session time and send your confirmation (with a Google Calendar invite) via email and WhatsApp within 24 hours. Reply directly to this email if you need to adjust anything.",
    "",
    `${studio.name} — ${studio.address}`,
    SITE_URL,
  ].join("\n");

  return { subject, html, text };
}

/**
 * 2. Client Email: Session Confirmed (Google Calendar + Maps + Preparation Guide)
 */
export function generateBookingConfirmedEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Confirmed";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);

  const subject = `Session Confirmed: ${shortDate} — ${studio.name}`;
  const preheader = `Your tattoo session on ${shortDate} (${data.requestedTimeSlot}) is confirmed. Tap to save it to your calendar.`;

  const calendarData = buildBookingCalendarData({
    bookingRef: ref,
    date: data.requestedDate,
    slotLabel: data.requestedTimeSlot,
    artist: artistDisplay,
    studioName: studio.name,
    address: studio.address,
    placement: data.placement,
  });

  const rows: Array<{ label: string; value: string; highlight?: string }> = [
    { label: "Session Date", value: fullDate, highlight: "#34d399" },
    { label: "Time Window", value: `${data.requestedTimeSlot} (Nepal Time)` },
    { label: "Artist", value: artistDisplay },
    { label: "Placement", value: data.placement?.trim() || "Consult in studio" },
  ];
  if (data.size?.trim() && data.size !== "Consult in Studio" && data.size !== "Custom") {
    rows.push({ label: "Estimated Size", value: data.size.trim() });
  }
  rows.push({ label: "Studio Location", value: studio.address });

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      We look forward to welcoming you to ${escapeHtml(studio.name)}. Your tattoo appointment has been officially reserved on our studio schedule.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:22px;">
      ${renderSummaryRows(rows)}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #3f3f46;border-radius:12px;margin-bottom:26px;">
      <tr>
        <td style="padding:20px 22px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.18em;color:#ffffff;font-weight:700;margin-bottom:12px;">
            Before Your Session
          </div>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.8;color:#d4d4d8;">
            <li><strong>Arrive 10–15 minutes early</strong> to review your final design and stencil placement with your artist.</li>
            <li><strong>Eat a full meal</strong> 1–2 hours beforehand and stay well hydrated throughout the day.</li>
            <li><strong>Avoid alcohol, aspirin, and blood thinners</strong> for 24–48 hours prior, and keep the area free of sunburn.</li>
            <li><strong>Wear loose, comfortable clothing</strong> that allows easy access to the placement area.</li>
          </ul>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${escapeHtml(calendarData.googleCalendarUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">
            Add to Google Calendar
          </a>
          <a href="${escapeHtml(studio.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px;border-radius:999px;border:1px solid #3f3f46;margin:5px;">
            Get Directions
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#34d399",
    heading: "Your Tattoo Session Is Confirmed",
    badgeText: `Confirmed • Ref ${ref}`,
    badgeBg: "#064e3b",
    badgeBorder: "#059669",
    badgeColor: "#a7f3d0",
    bodyHtml,
    footerNote:
      "Need to reschedule or have a question? Please reply directly to this email at least 24 hours before your session.",
    studio,
  });

  const text = [
    `${studio.name} — Session Confirmed`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `We look forward to welcoming you to ${studio.name}. Your tattoo appointment has been officially reserved on our studio schedule.`,
    "",
    `Session Date: ${fullDate}`,
    `Time Window: ${data.requestedTimeSlot} (Nepal Time)`,
    `Artist: ${artistDisplay}`,
    `Placement: ${data.placement?.trim() || "Consult in studio"}`,
    `Location: ${studio.address}`,
    "",
    "Before Your Session:",
    "- Arrive 10–15 minutes early to review your final design and stencil placement.",
    "- Eat a full meal 1–2 hours beforehand and stay well hydrated.",
    "- Avoid alcohol, aspirin, and blood thinners for 24–48 hours prior, and avoid sunburn on the area.",
    "- Wear loose, comfortable clothing allowing easy access to the placement area.",
    "",
    `Add to Google Calendar: ${calendarData.googleCalendarUrl}`,
    `Google Maps Directions: ${studio.googleMapsUrl}`,
    "",
    "Need to reschedule? Reply directly to this email at least 24 hours beforehand.",
    `${studio.name} — ${studio.address}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * 2b. Client Email: Session Rescheduled (Updated Date, Time, or Artist)
 */
export function generateBookingRescheduledEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Updated";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);
  const timeDisplay = formatEmailTimeWindow(data.requestedTimeSlot);

  const subject = `Session Rescheduled: ${shortDate} — ${studio.name}`;
  const preheader = `Your updated appointment is set for ${shortDate} (${data.requestedTimeSlot}). Tap to save the new time.`;

  const calendarData = buildBookingCalendarData({
    bookingRef: ref,
    date: data.requestedDate,
    slotLabel: data.requestedTimeSlot,
    artist: artistDisplay,
    studioName: studio.name,
    address: studio.address,
    placement: data.placement,
  });

  const rows: Array<{ label: string; value: string; highlight?: string }> = [
    { label: "New Session Date", value: fullDate, highlight: "#34d399" },
    { label: "New Time Window", value: timeDisplay, highlight: "#34d399" },
    { label: "Artist", value: artistDisplay },
    { label: "Placement", value: data.placement?.trim() || "Consult in studio" },
    { label: "Studio Location", value: studio.address },
  ];

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Your tattoo appointment at ${escapeHtml(studio.name)} has been updated to the new schedule below. Please update your calendar using the button below.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:24px;">
      ${renderSummaryRows(rows)}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${escapeHtml(calendarData.googleCalendarUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">
            Update Google Calendar
          </a>
          <a href="${escapeHtml(studio.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px;border-radius:999px;border:1px solid #3f3f46;margin:5px;">
            Get Directions
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#38bdf8",
    heading: "Your Session Has Been Rescheduled",
    badgeText: `Updated Schedule • Ref ${ref}`,
    badgeBg: "#0c2d48",
    badgeBorder: "#0284c7",
    badgeColor: "#bae6fd",
    bodyHtml,
    footerNote:
      "Need any further adjustments? Reply directly to this email and our studio will gladly assist.",
    studio,
  });

  const text = [
    `${studio.name} — Session Rescheduled`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `Your tattoo appointment at ${studio.name} has been updated to the new schedule below:`,
    "",
    `New Session Date: ${fullDate}`,
    `New Time Window: ${timeDisplay}`,
    `Artist: ${artistDisplay}`,
    `Location: ${studio.address}`,
    "",
    `Update Google Calendar: ${calendarData.googleCalendarUrl}`,
    `Google Maps Directions: ${studio.googleMapsUrl}`,
    "",
    "Need any further adjustments? Reply directly to this email.",
    `${studio.name} — ${studio.address}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * 2c. Client Email: 24-Hour Tomorrow Reminder
 */
export function generateBookingReminderEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Reminder";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);
  const timeDisplay = formatEmailTimeWindow(data.requestedTimeSlot);

  const subject = `Reminder: Your Tattoo Session Is Tomorrow (${shortDate}) — ${studio.name}`;
  const preheader = `See you tomorrow (${data.requestedTimeSlot}) with ${artistDisplay}. Prep checklist & directions inside.`;

  const calendarData = buildBookingCalendarData({
    bookingRef: ref,
    date: data.requestedDate,
    slotLabel: data.requestedTimeSlot,
    artist: artistDisplay,
    studioName: studio.name,
    address: studio.address,
    placement: data.placement,
  });

  const rows: Array<{ label: string; value: string; highlight?: string }> = [
    { label: "Session Date", value: fullDate, highlight: "#e5c47b" },
    { label: "Time Window", value: timeDisplay, highlight: "#34d399" },
    { label: "Artist", value: artistDisplay },
    { label: "Placement", value: data.placement?.trim() || "Consult in studio" },
    { label: "Studio Location", value: studio.address },
  ];

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      A quick reminder that your tattoo session at ${escapeHtml(studio.name)} is tomorrow. Our team is ready and looking forward to welcoming you.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:22px;">
      ${renderSummaryRows(rows)}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #3f3f46;border-radius:12px;margin-bottom:26px;">
      <tr>
        <td style="padding:20px 22px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.18em;color:#e5c47b;font-weight:700;margin-bottom:12px;">
            Quick Prep Checklist
          </div>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.8;color:#d4d4d8;">
            <li><strong>Get a good night&apos;s rest</strong> and eat a full meal 1–2 hours before your session.</li>
            <li><strong>Stay well hydrated</strong> and avoid alcohol or blood thinners tonight and tomorrow.</li>
            <li><strong>Arrive 10–15 minutes early</strong> in loose, comfortable clothing for easy placement access.</li>
          </ul>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${escapeHtml(studio.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">
            Get Directions
          </a>
          <a href="${escapeHtml(calendarData.googleCalendarUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#18181b;color:#ffffff;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px;border-radius:999px;border:1px solid #3f3f46;margin:5px;">
            Add to Calendar
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#c5a059",
    heading: "See You Tomorrow",
    badgeText: `Tomorrow • Ref ${ref}`,
    badgeBg: "#2e2412",
    badgeBorder: "#c5a059",
    badgeColor: "#f3d999",
    bodyHtml,
    footerNote:
      "Running late or need to reach the studio? Reply directly to this email and our team will be right with you.",
    studio,
  });

  const text = [
    `${studio.name} — Session Reminder (Tomorrow)`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `A quick reminder that your tattoo session at ${studio.name} is tomorrow.`,
    "",
    `Session Date: ${fullDate}`,
    `Time Window: ${timeDisplay}`,
    `Artist: ${artistDisplay}`,
    `Location: ${studio.address}`,
    "",
    "Quick Prep Checklist:",
    "- Rest well tonight and eat a full meal 1–2 hours before your session.",
    "- Stay well hydrated and avoid alcohol or blood thinners.",
    "- Arrive 10–15 minutes early in loose, comfortable clothing.",
    "",
    `Google Maps Directions: ${studio.googleMapsUrl}`,
    `Add to Calendar: ${calendarData.googleCalendarUrl}`,
    "",
    `${studio.name} — ${studio.address}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * 3. Client Email: Appointment Update (Declined / Cancelled)
 */
export function generateBookingCancelledEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Update";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);

  const subject = `Update on Your Appointment (${ref}) — ${studio.name}`;
  const preheader = `We could not accommodate ${shortDate} (${data.requestedTimeSlot}) — choose another open window or reply to reschedule.`;

  const studioWaLink = studio.phone
    ? createWhatsAppWebLink(
        studio.phone,
        `Hi ${studio.name}, I would like to reschedule my booking (${ref}) originally requested for ${shortDate}.`
      )
    : "";

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Thank you for your interest in getting tattooed at ${escapeHtml(studio.name)}. Unfortunately, we are unable to accommodate your requested session for <strong style="color:#ffffff;">${escapeHtml(fullDate)}</strong> (${escapeHtml(data.requestedTimeSlot)}) due to studio scheduling or artist availability.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:22px;">
      ${renderSummaryRows([
        { label: "Original Date", value: fullDate },
        { label: "Time Window", value: data.requestedTimeSlot },
        { label: "Artist", value: artistDisplay },
      ])}
    </table>
    <p style="margin:0 0 24px 0;font-size:13px;line-height:1.7;color:#a1a1aa;">
      We would still love to bring your piece to life. You can choose another open time online below, or reply directly to this email and our team will gladly help find an alternative window.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${SITE_URL}/inquire" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 24px;border-radius:999px;margin:5px;">
            Choose Another Date
          </a>
          ${
            studioWaLink
              ? `<a href="${escapeHtml(studioWaLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#18181b;color:#34d399;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px;border-radius:999px;border:1px solid #065f46;margin:5px;">Message on WhatsApp</a>`
              : ""
          }
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#fb7185",
    heading: "Appointment Schedule Update",
    badgeText: `Ref: ${ref}`,
    badgeBg: "#4c0519",
    badgeBorder: "#be123c",
    badgeColor: "#fda4af",
    bodyHtml,
    studio,
  });

  const text = [
    `${studio.name} — Appointment Schedule Update`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `Thank you for your interest in getting tattooed at ${studio.name}. Unfortunately, we are unable to accommodate your requested session for ${fullDate} (${data.requestedTimeSlot}) due to studio scheduling or artist availability.`,
    "",
    "We would still love to bring your piece to life. You can pick another open date online or reply directly to this email so our team can arrange an alternative time:",
    `${SITE_URL}/inquire`,
    "",
    `${studio.name} — ${studio.address}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * 4. Client Email: Session Completed -> Tattoo Aftercare Guide & Google Review
 */
export function generateBookingCompletedEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Art Heals";
  const hasSpecificArtist = isSpecificArtistPreference(data.preferredArtist);
  const trustedByPhrase = hasSpecificArtist
    ? `${data.preferredArtist!.trim()} and the ${studio.name} team`
    : `the ${studio.name} team`;

  const subject = `Thank You & Tattoo Aftercare Guide — ${studio.name}`;
  const preheader = `Thank you for sitting with us — save your healing checklist and share your experience.`;

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Hello ${escapeHtml(data.clientName)},
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;">
      Thank you for trusting ${escapeHtml(trustedByPhrase)} with your tattoo. Careful aftercare over the next two to three weeks protects crisp linework and keeps your ink rich for life.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #3f3f46;border-radius:12px;margin-bottom:26px;">
      <tr>
        <td style="padding:20px 22px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.18em;color:#e5c47b;font-weight:700;margin-bottom:12px;">
            Essential First 72 Hours
          </div>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.8;color:#d4d4d8;">
            <li><strong>Bandage Care:</strong> Keep your studio wrap on for the duration advised by your artist, then remove it gently under lukewarm water.</li>
            <li><strong>Gentle Cleansing:</strong> Wash with mild, fragrance-free soap using clean hands and pat dry with a fresh paper towel.</li>
            <li><strong>Light Moisturizing:</strong> Apply a thin, breathable layer of fragrance-free healing ointment 2–3 times daily — avoid over-applying.</li>
            <li><strong>Protect the Skin:</strong> Avoid swimming, saunas, direct sun exposure, heavy sweating, and picking or scratching flaking skin while healing.</li>
          </ul>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${SITE_URL}/aftercare" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">
            Full Aftercare Guide
          </a>
          <a href="${escapeHtml(studio.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#18181b;color:#e5c47b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px;border-radius:999px;border:1px solid #c5a059;margin:5px;">
            Leave a Google Review
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: studio.name,
    eyebrowColor: "#c5a059",
    heading: "Thank You & Healing Guide",
    badgeText: `Session Complete • Ref ${ref}`,
    badgeBg: "#27272a",
    badgeBorder: "#3f3f46",
    badgeColor: "#f4f4f5",
    bodyHtml,
    footerNote:
      "Have a question during healing? Reply directly to this email anytime with a photo — our artists are always happy to guide your recovery.",
    studio,
  });

  const text = [
    `${studio.name} — Thank You & Tattoo Aftercare Guide`,
    `Reference: ${ref}`,
    "",
    `Hello ${data.clientName},`,
    "",
    `Thank you for trusting ${trustedByPhrase} with your tattoo. Careful aftercare over the next two to three weeks protects crisp linework and keeps your ink rich for life.`,
    "",
    "Essential First 72 Hours:",
    "- Keep your studio wrap on as advised by your artist, then remove gently under lukewarm water.",
    "- Wash with mild, fragrance-free soap using clean hands and pat dry with a fresh paper towel.",
    "- Apply a thin, breathable layer of fragrance-free healing ointment 2–3 times daily.",
    "- Avoid swimming, saunas, direct sun exposure, heavy sweating, and picking or scratching flaking skin.",
    "",
    `Full Aftercare Guide: ${SITE_URL}/aftercare`,
    `Leave a Google Review: ${studio.googleMapsUrl}`,
    "",
    "Have a question while healing? Reply directly to this email anytime.",
    `${studio.name} — ${studio.address}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * Generates polished WhatsApp messages aligned with the email templates
 */
export function generateWhatsAppMessage(
  event: BookingEmailEvent,
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
): string {
  const studio = resolveStudio(studioInput);
  const fullDate = formatFriendlyDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);

  if (event === "confirmed") {
    return `*${studio.name.toUpperCase()}* — Session Confirmed
Reference: ${data.bookingRef || "Confirmed"}

Hello ${data.clientName},
Your tattoo session with us is officially confirmed.

*Date:* ${fullDate}
*Time:* ${data.requestedTimeSlot} (Nepal Time)
*Artist:* ${artistDisplay}
*Location:* ${studio.address}
*Directions:* ${studio.googleMapsUrl}

*Before Your Session:*
• Arrive 10–15 minutes early for stencil review
• Eat a full meal beforehand & stay well hydrated
• Avoid alcohol & blood thinners for 24–48 hours prior
• Wear loose, comfortable clothing

We look forward to welcoming you.
${studio.name}`;
  }

  if (event === "rescheduled") {
    return `*${studio.name.toUpperCase()}* — Session Rescheduled
Reference: ${data.bookingRef || "Updated"}

Hello ${data.clientName},
Your tattoo session has been updated to a new schedule:

*New Date:* ${fullDate}
*New Time:* ${formatEmailTimeWindow(data.requestedTimeSlot)}
*Artist:* ${artistDisplay}
*Location:* ${studio.address}
*Directions:* ${studio.googleMapsUrl}

Reply here if you need any further adjustments.
${studio.name}`;
  }

  if (event === "reminder") {
    return `*${studio.name.toUpperCase()}* — Tomorrow's Session Reminder
Reference: ${data.bookingRef || "Confirmed"}

Hello ${data.clientName},
Looking forward to welcoming you tomorrow!

*Date:* ${fullDate}
*Time:* ${formatEmailTimeWindow(data.requestedTimeSlot)}
*Artist:* ${artistDisplay}
*Directions:* ${studio.googleMapsUrl}

Quick reminder: rest well, eat beforehand, stay hydrated, and arrive 10–15 minutes early.
${studio.name}`;
  }

  if (event === "completed") {
    return `*${studio.name.toUpperCase()}* — Thank You & Aftercare
Reference: ${data.bookingRef || "Art Heals"}

Hello ${data.clientName},
Thank you for trusting us with your tattoo today. Here is our step-by-step healing guide:
${SITE_URL}/aftercare

If you loved your experience, a quick Google review truly supports our artists:
${studio.googleMapsUrl}

Message us anytime during healing if you have questions.
${studio.name}`;
  }

  if (event === "cancelled") {
    return `*${studio.name.toUpperCase()}* — Appointment Update
Reference: ${data.bookingRef || "Update"}

Hello ${data.clientName},
Thank you for reaching out to us. Unfortunately, we aren't able to accommodate your requested session on ${fullDate} (${data.requestedTimeSlot}) due to studio scheduling or artist availability.

You can pick another open window here:
${SITE_URL}/inquire
Or reply directly to this chat and we'll gladly arrange an alternative time.

Warm regards,
${studio.name}`;
  }

  // "received"
  const receivedTimeLabel = formatTimeSlotDisplay(data.requestedTimeSlot);
  return `*${studio.name.toUpperCase()}* — Request Received
Reference: ${data.bookingRef || "Pending"}

Hello ${data.clientName},
We have received your tattoo booking request for ${fullDate} (${receivedTimeLabel}).

Our resident artists are reviewing your concept and will assign your exact session time and confirm within 24 hours.

${studio.name} — Kathmandu`;
}

/**
 * Builds a direct wa.me link for 1-click opening on desktop or mobile
 */
export function createWhatsAppWebLink(phone?: string, text?: string): string {
  if (!phone) return "";
  const cleaned = phone.replace(/[^0-9]/g, "");
  if (!cleaned) return "";
  const encoded = encodeURIComponent(text || "");
  return `https://wa.me/${cleaned}?text=${encoded}`;
}

/**
 * Safe server-only inspection of current Resend automation config (never leaks secret API key).
 */
export function getEmailAutomationStatus(studioEmail?: string) {
  const configured = Boolean(process.env.RESEND_API_KEY?.trim());
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const alertEmail = (
    process.env.STUDIO_ALERT_EMAIL ||
    studioEmail ||
    DEFAULT_STUDIO.email ||
    ""
  ).trim();
  const usingSandboxSender = fromEmail.toLowerCase().includes("onboarding@resend.dev");

  return {
    configured,
    fromEmail,
    alertEmail,
    usingSandboxSender,
  };
}

/**
 * Unified notification dispatcher.
 * In Preview Mode (`dryRun: true` or missing `RESEND_API_KEY`): returns preview payload without sending.
 * In Production Mode: sends HTML + plain-text email via Resend with studio Reply-To.
 */
export async function dispatchNotification(
  event: BookingEmailEvent,
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO,
  options: DispatchOptions = {}
) {
  const dryRun = options.dryRun === true;
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const resolvedStudio = resolveStudio(studio);
  const replyToEmail =
    (studio.email?.trim() || process.env.STUDIO_ALERT_EMAIL?.trim() || resolvedStudio.email) ||
    undefined;
  const shouldAttemptLive = Boolean(resendApiKey) && !dryRun && Boolean(data.clientEmail?.trim());

  const whatsappText = generateWhatsAppMessage(event, data, studio);
  const whatsappLink = createWhatsAppWebLink(data.clientPhone, whatsappText);

  let emailSubject = "";
  let emailHtml = "";
  let emailText = "";

  if (event === "confirmed") {
    const res = generateBookingConfirmedEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  } else if (event === "rescheduled") {
    const res = generateBookingRescheduledEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  } else if (event === "reminder") {
    const res = generateBookingReminderEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  } else if (event === "completed") {
    const res = generateBookingCompletedEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  } else if (event === "cancelled") {
    const res = generateBookingCancelledEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  } else {
    const res = generateRequestReceivedEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
    emailText = res.text;
  }

  let deliveredLive = false;
  let emailId: string | null = null;
  let deliveryError: string | null = null;
  let liveDeliveryResult: Record<string, unknown> | null = null;

  if (shouldAttemptLive && resendApiKey && data.clientEmail) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [data.clientEmail.trim()],
          reply_to: replyToEmail,
          subject: emailSubject,
          html: emailHtml,
          text: emailText,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      liveDeliveryResult = json;

      if (res.ok && typeof json.id === "string") {
        deliveredLive = true;
        emailId = json.id;
      } else {
        deliveryError =
          (typeof json.message === "string" && json.message) ||
          (typeof json.error === "string" && json.error) ||
          `Resend rejected delivery (HTTP ${res.status})`;
        console.error("Resend delivery rejected:", res.status, json);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown delivery error";
      console.error("Resend delivery failed:", err);
      deliveryError = message;
      liveDeliveryResult = { error: message };
    }
  }

  return {
    mode: shouldAttemptLive ? "live" : "test",
    event,
    deliveredLive,
    emailId,
    deliveryError,
    liveDeliveryResult,
    email: {
      to: data.clientEmail,
      from: fromEmail,
      subject: emailSubject,
      html: emailHtml,
      text: emailText,
    },
    whatsapp: {
      to: data.clientPhone,
      text: whatsappText,
      link: whatsappLink,
    },
    timestamp: new Date().toISOString(),
  };
}

/**
 * 5. Internal Studio Owner Alert Email (New Online Booking Request)
 */
export function generateStudioNewBookingAlertEmail(
  data: BookingNotificationData,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const studio = resolveStudio(studioInput);
  const ref = data.bookingRef || "Pending";
  const fullDate = formatFriendlyDate(data.requestedDate);
  const shortDate = formatShortDate(data.requestedDate);
  const artistDisplay = formatArtistForTable(data.preferredArtist);

  const timeDisplay = formatEmailTimeWindow(data.requestedTimeSlot);
  const unassigned = isUnassignedTimeSlot(data.requestedTimeSlot);
  const subject = `New Booking Request (${ref}) — ${data.clientName} · ${shortDate}`;
  const preheader = unassigned
    ? `${data.clientName} requested ${shortDate} (${formatTimeSlotDisplay(data.requestedTimeSlot)}) — assign a time slot in Admin.`
    : `${data.clientName} requested ${shortDate} (${data.requestedTimeSlot}) with ${artistDisplay}.`;

  const clientWaLink = createWhatsAppWebLink(
    data.clientPhone,
    `Hello ${data.clientName}, thank you for requesting a session (${ref}) at ${studio.name} for ${shortDate}.`
  );

  const summaryRows = renderSummaryRows([
    { label: "Client Name", value: data.clientName },
    { label: "Requested Date", value: fullDate, highlight: "#34d399" },
    { label: unassigned ? "Time Preference" : "Time Window", value: timeDisplay },
    { label: "Requested Artist", value: artistDisplay },
    { label: "Placement", value: data.placement?.trim() || "Consult in studio" },
    { label: "Estimated Size", value: data.size?.trim() || "Consult in studio" },
    { label: "Client Email", value: data.clientEmail?.trim() || "Not provided" },
    { label: "Phone / WhatsApp", value: data.clientPhone?.trim() || "Not provided" },
  ]);

  const bodyHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;margin-bottom:20px;">
      ${summaryRows}
    </table>
    ${
      data.concept?.trim()
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;margin-bottom:18px;">
            <tr>
              <td style="padding:16px 20px;">
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.18em;color:#a1a1aa;font-weight:700;margin-bottom:6px;">
                  Tattoo Concept
                </div>
                <div style="font-size:13px;line-height:1.65;color:#e4e4e7;">
                  ${escapeHtml(data.concept.trim())}
                </div>
              </td>
            </tr>
          </table>`
        : ""
    }
    ${
      data.healthNotes?.trim()
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#1c160d;border:1px solid #78350f;border-radius:12px;margin-bottom:22px;">
            <tr>
              <td style="padding:14px 18px;">
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.18em;color:#fbbf24;font-weight:700;margin-bottom:4px;">
                  Client Health &amp; Skin Notes
                </div>
                <div style="font-size:13px;line-height:1.6;color:#fde68a;">
                  ${escapeHtml(data.healthNotes.trim())}
                </div>
              </td>
            </tr>
          </table>`
        : ""
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="center">
          <a href="${SITE_URL}/admin" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#ffffff;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">
            Review in Admin Desk
          </a>
          ${
            clientWaLink
              ? `<a href="${escapeHtml(clientWaLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#10b981;color:#09090b;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:13px 22px;border-radius:999px;margin:5px;">WhatsApp Client</a>`
              : ""
          }
        </td>
      </tr>
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: "New Online Booking Request",
    eyebrowColor: "#34d399",
    heading: data.clientName,
    badgeText: `Pending Review • Ref ${ref}`,
    badgeBg: "#422006",
    badgeBorder: "#b45309",
    badgeColor: "#fde68a",
    bodyHtml,
    footerNote: "Tip: Hit Reply on this email to respond directly to the client's inbox.",
    studio,
  });

  const text = [
    `New Online Booking Request (${ref})`,
    "",
    `Client: ${data.clientName}`,
    `Date: ${fullDate}`,
    `${unassigned ? "Time Preference" : "Time"}: ${timeDisplay}`,
    `Artist: ${artistDisplay}`,
    `Placement: ${data.placement?.trim() || "Consult"} | Size: ${data.size?.trim() || "Consult"}`,
    `Email: ${data.clientEmail?.trim() || "Not provided"}`,
    `Phone / WhatsApp: ${data.clientPhone?.trim() || "Not provided"}`,
    data.concept?.trim() ? `\nConcept:\n${data.concept.trim()}` : "",
    data.healthNotes?.trim() ? `\nHealth & Skin Notes:\n${data.healthNotes.trim()}` : "",
    "",
    `Review in Admin Desk: ${SITE_URL}/admin`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

/**
 * Dispatches an email alert to the studio inbox when `RESEND_API_KEY` is configured.
 * Silently returns preview mode when Resend is not yet connected.
 */
export async function dispatchStudioAlertEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const recipient = (process.env.STUDIO_ALERT_EMAIL || studio.email || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();

  const { subject, html, text } = generateStudioNewBookingAlertEmail(data, studio);

  if (!resendApiKey || !recipient) {
    return { deliveredLive: false, to: recipient, subject, error: null as string | null };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        reply_to: data.clientEmail?.trim() || undefined,
        subject,
        html,
        text,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      deliveredLive: res.ok && typeof json.id === "string",
      to: recipient,
      subject,
      emailId: typeof json.id === "string" ? json.id : null,
      error: res.ok
        ? null
        : (typeof json.message === "string" ? json.message : `HTTP ${res.status}`),
    };
  } catch (err) {
    console.error("Studio alert email delivery failed:", err);
    return {
      deliveredLive: false,
      to: recipient,
      subject,
      error: err instanceof Error ? err.message : "Delivery failed",
    };
  }
}

/**
 * 6. Live Verification Test Email from Admin -> Studio Info
 */
export async function sendTestStudioEmail(
  recipientEmail: string,
  studioInput: StudioInfo = DEFAULT_STUDIO
) {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const studio = resolveStudio(studioInput);
  const to = recipientEmail.trim();

  if (!resendApiKey) {
    return {
      ok: false,
      fromEmail,
      to,
      emailId: null as string | null,
      error: "RESEND_API_KEY is not configured in Vercel environment variables yet.",
    };
  }

  const kathmanduNow = new Intl.DateTimeFormat("en-US", {
    timeZone: STUDIO_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date());

  const subject = `Email Automation Verified — ${studio.name}`;
  const preheader = `Your live Resend email pipeline for ${studio.name} is active and authenticated.`;

  const bodyHtml = `
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#d4d4d8;text-align:center;">
      Your automated email pipeline is live and authenticated. Clients now receive instant booking receipts, confirmations with Google Calendar links, and post-session aftercare guides.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:8px 20px;">
      ${renderSummaryRows([
        { label: "Sender", value: fromEmail },
        { label: "Reply-To Inbox", value: studio.email || to },
        { label: "Verified At (Kathmandu)", value: kathmanduNow, highlight: "#34d399" },
      ])}
    </table>
  `;

  const html = renderEmailShell({
    title: subject,
    preheader,
    eyebrow: "Resend Live Connection",
    eyebrowColor: "#34d399",
    heading: "Email Automation Is Live",
    badgeText: "Authenticated • Ready",
    badgeBg: "#064e3b",
    badgeBorder: "#059669",
    badgeColor: "#a7f3d0",
    bodyHtml,
    studio,
  });

  const text = [
    `${studio.name} — Email Automation Verified`,
    "",
    "Your automated email pipeline is live and authenticated.",
    `Sender: ${fromEmail}`,
    `Reply-To Inbox: ${studio.email || to}`,
    `Verified At (Kathmandu): ${kathmanduNow}`,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        reply_to: studio.email || undefined,
        subject,
        html,
        text,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok && typeof json.id === "string") {
      return {
        ok: true,
        fromEmail,
        to,
        emailId: json.id,
        error: null as string | null,
      };
    }

    return {
      ok: false,
      fromEmail,
      to,
      emailId: null as string | null,
      error:
        (typeof json.message === "string" && json.message) ||
        `Resend returned HTTP ${res.status}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      fromEmail,
      to,
      emailId: null as string | null,
      error: err instanceof Error ? err.message : "Network error sending test email",
    };
  }
}
