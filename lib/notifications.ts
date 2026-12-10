/**
 * Art Heals Studio — Notification Dispatcher & Preview Engine
 *
 * Supports both "Testing / Preview Mode" (simulates & previews formatted emails & WhatsApp links)
 * and "Live Production Mode" (triggered when RESEND_API_KEY is set and dryRun is false).
 */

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

const DEFAULT_STUDIO: StudioInfo = {
  studioName: "Art Heals Tattoo Studio",
  phone: "+977 9800000000",
  email: "Artheals.111@gmail.com",
  address: "Thamel, Kathmandu, Nepal",
  googleMapsUrl: "https://www.google.com/maps/place/Art+Heals.+Tattoo+and+Gallery/",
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

/**
 * Generates branded HTML email for Client: Booking Request Received
 */
export function generateRequestReceivedEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const subject = `Booking Request Received [${data.bookingRef || "Art Heals"}]`;
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 40px 20px; }
    .container { max-width: 560px; margin: 0 auto; background: #121215; border: 1px solid #27272a; border-radius: 16px; padding: 36px; }
    .header { text-align: center; border-bottom: 1px solid #27272a; padding-bottom: 24px; margin-bottom: 28px; }
    .title { font-size: 22px; font-weight: 300; letter-spacing: 0.05em; color: #ffffff; margin: 8px 0; }
    .subtitle { font-size: 11px; text-transform: uppercase; letter-spacing: 0.25em; color: #71717a; }
    .badge { display: inline-block; background: #27272a; color: #e4e4e7; font-size: 11px; padding: 4px 12px; border-radius: 9999px; margin-top: 12px; letter-spacing: 0.1em; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #27272a; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #a1a1aa; }
    .val { color: #ffffff; font-weight: 500; text-align: right; }
    .notice { font-size: 12px; color: #a1a1aa; line-height: 1.6; margin-top: 20px; padding: 16px; background: #1c1917; border-left: 3px solid #d97706; border-radius: 4px; }
    .footer { text-align: center; font-size: 11px; color: #71717a; margin-top: 32px; border-top: 1px solid #27272a; padding-top: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="subtitle">${escapeHtml(studio.studioName || "Art Heals Tattoo & Gallery")}</div>
      <h1 class="title">Booking Request Received</h1>
      <div class="badge">Reference: ${escapeHtml(data.bookingRef || "Pending")}</div>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #d4d4d8;">
      Greetings ${escapeHtml(data.clientName)},<br><br>
      Thank you for submitting your vision to Art Heals. We have received your appointment request and our resident masters are reviewing your concept against our studio schedule.
    </p>

    <div class="card">
      <div class="row"><span class="label">Requested Date</span><span class="val">${escapeHtml(data.requestedDate)}</span></div>
      <div class="row"><span class="label">Time Slot</span><span class="val">${escapeHtml(data.requestedTimeSlot)}</span></div>
      <div class="row"><span class="label">Artist Preference</span><span class="val">${escapeHtml(data.preferredArtist || "Any Resident")}</span></div>
      <div class="row"><span class="label">Placement</span><span class="val">${escapeHtml(data.placement || "To be discussed")}</span></div>
      <div class="row"><span class="label">Scale</span><span class="val">${escapeHtml(data.size || "Custom")}</span></div>
    </div>

    <div class="notice">
      <strong>Next Steps:</strong> You will receive a final confirmation via email and WhatsApp within 24 hours once the studio approves the slot and session layout.
    </div>

    <div class="footer">
      ${escapeHtml(studio.studioName || "Art Heals Studio")}<br>
      ${escapeHtml(studio.address || "Thamel, Kathmandu, Nepal")}<br>
      ${escapeHtml(studio.email || "Artheals.111@gmail.com")}
    </div>
  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}

/**
 * Generates branded HTML email for Client: Booking Confirmed
 */
export function generateBookingConfirmedEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const subject = `Session Confirmed: ${data.requestedDate} at ${studio.studioName || "Art Heals Studio"}`;
  const mapsHref = sanitizeHttpUrl(
    studio.googleMapsUrl,
    DEFAULT_STUDIO.googleMapsUrl || "https://maps.google.com"
  );
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 40px 20px; }
    .container { max-width: 560px; margin: 0 auto; background: #121215; border: 1px solid #27272a; border-radius: 16px; padding: 36px; }
    .header { text-align: center; border-bottom: 1px solid #27272a; padding-bottom: 24px; margin-bottom: 28px; }
    .title { font-size: 22px; font-weight: 300; letter-spacing: 0.05em; color: #ffffff; margin: 8px 0; }
    .subtitle { font-size: 11px; text-transform: uppercase; letter-spacing: 0.25em; color: #10b981; font-weight: 600; }
    .badge { display: inline-block; background: #064e3b; color: #a7f3d0; font-size: 11px; padding: 4px 12px; border-radius: 9999px; margin-top: 12px; letter-spacing: 0.1em; border: 1px solid #059669; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #27272a; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #a1a1aa; }
    .val { color: #ffffff; font-weight: 500; text-align: right; }
    .prep-box { background: #18181b; border: 1px solid #3f3f46; border-radius: 12px; padding: 20px; margin-top: 24px; }
    .prep-title { font-size: 12px; text-transform: uppercase; letter-spacing: 0.15em; color: #ffffff; font-weight: 600; margin-bottom: 12px; }
    .prep-list { font-size: 12px; color: #a1a1aa; line-height: 1.8; margin: 0; padding-left: 18px; }
    .btn { display: inline-block; background: #ffffff; color: #000000; text-decoration: none; padding: 12px 28px; border-radius: 9999px; font-size: 11px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; margin-top: 24px; text-align: center; }
    .footer { text-align: center; font-size: 11px; color: #71717a; margin-top: 32px; border-top: 1px solid #27272a; padding-top: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="subtitle">${escapeHtml(studio.studioName || "Art Heals Tattoo & Gallery")}</div>
      <h1 class="title">Your Tattoo Session is Confirmed</h1>
      <div class="badge">Ref: ${escapeHtml(data.bookingRef || "Confirmed")}</div>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #d4d4d8;">
      Dear ${escapeHtml(data.clientName)},<br><br>
      We are pleased to confirm your tattoo appointment at ${escapeHtml(studio.studioName || "Art Heals Studio")}. Your session has been officially reserved on our atelier calendar.
    </p>

    <div class="card">
      <div class="row"><span class="label">Date</span><span class="val" style="color:#10b981;">${escapeHtml(data.requestedDate)}</span></div>
      <div class="row"><span class="label">Time Slot</span><span class="val">${escapeHtml(data.requestedTimeSlot)}</span></div>
      <div class="row"><span class="label">Artist</span><span class="val">${escapeHtml(data.preferredArtist || "Resident Master")}</span></div>
      <div class="row"><span class="label">Placement</span><span class="val">${escapeHtml(data.placement || "Custom")}</span></div>
      <div class="row"><span class="label">Location</span><span class="val">${escapeHtml(studio.address || "Thamel, Kathmandu")}</span></div>
    </div>

    <div class="prep-box">
      <div class="prep-title">Session Preparation Protocol</div>
      <ul class="prep-list">
        <li>Please arrive 15 minutes prior to your allocated session.</li>
        <li>Ensure you have had a wholesome meal within 2 hours of arrival.</li>
        <li>Stay thoroughly hydrated throughout the 24 hours prior.</li>
        <li>Avoid alcohol, aspirin, and strenuous sun exposure 48 hours prior.</li>
        <li>Wear comfortable, loose-fitting clothing allowing access to the placement area.</li>
      </ul>
    </div>

    <div style="text-align: center;">
      <a href="${escapeHtml(mapsHref)}" class="btn" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
    </div>

    <div class="footer">
      ${escapeHtml(studio.studioName || "Art Heals Studio")}<br>
      ${escapeHtml(studio.address || "Thamel, Kathmandu, Nepal")} • ${escapeHtml(studio.phone || "+977 9800000000")}
    </div>
  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}

/**
 * Generates branded HTML email for Client: Booking Cancelled / Declined
 */
export function generateBookingCancelledEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const subject = `Appointment Update [${data.bookingRef || "Art Heals"}]`;
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 40px 20px; }
    .container { max-width: 560px; margin: 0 auto; background: #121215; border: 1px solid #27272a; border-radius: 16px; padding: 36px; }
    .header { text-align: center; border-bottom: 1px solid #27272a; padding-bottom: 24px; margin-bottom: 28px; }
    .title { font-size: 22px; font-weight: 300; letter-spacing: 0.05em; color: #ffffff; margin: 8px 0; }
    .subtitle { font-size: 11px; text-transform: uppercase; letter-spacing: 0.25em; color: #f43f5e; font-weight: 600; }
    .badge { display: inline-block; background: #4c0519; color: #fda4af; font-size: 11px; padding: 4px 12px; border-radius: 9999px; margin-top: 12px; letter-spacing: 0.1em; border: 1px solid #be123c; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #27272a; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #a1a1aa; }
    .val { color: #ffffff; font-weight: 500; text-align: right; }
    .footer { text-align: center; font-size: 11px; color: #71717a; margin-top: 32px; border-top: 1px solid #27272a; padding-top: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="subtitle">${escapeHtml(studio.studioName || "Art Heals Tattoo & Gallery")}</div>
      <h1 class="title">Appointment Update</h1>
      <div class="badge">Ref: ${escapeHtml(data.bookingRef || "Update")}</div>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #d4d4d8;">
      Hi ${escapeHtml(data.clientName)},<br><br>
      Unfortunately, your booking request for <strong>${escapeHtml(data.requestedDate)}</strong> (${escapeHtml(data.requestedTimeSlot)}) could not be accommodated due to schedule constraints or artist availability.
    </p>

    <div class="card">
      <div class="row"><span class="label">Requested Date</span><span class="val">${escapeHtml(data.requestedDate)}</span></div>
      <div class="row"><span class="label">Time Slot</span><span class="val">${escapeHtml(data.requestedTimeSlot)}</span></div>
      <div class="row"><span class="label">Artist</span><span class="val">${escapeHtml(data.preferredArtist || "Any Resident")}</span></div>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #a1a1aa;">
      Please visit our booking page to choose an alternative date or reach out directly via WhatsApp or email so we can find a convenient time for your piece.
    </p>

    <div class="footer">
      ${escapeHtml(studio.studioName || "Art Heals Studio")}<br>
      ${escapeHtml(studio.address || "Thamel, Kathmandu, Nepal")} • ${escapeHtml(studio.phone || "+977 9800000000")}
    </div>
  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}

/**
 * Generates formatted text for WhatsApp
 */
export function generateWhatsAppMessage(
  event: "received" | "confirmed" | "cancelled",
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
): string {
  if (event === "confirmed") {
    return `*ART HEALS TATTOO STUDIO* — Session Confirmed
Reference: ${data.bookingRef || "Confirmed"}

Hi ${data.clientName},
Your tattoo session at Art Heals is officially confirmed!

Date: ${data.requestedDate}
Time: ${data.requestedTimeSlot}
Artist: ${data.preferredArtist || "Resident Master"}
Location: ${studio.address || "Thamel, Kathmandu, Nepal"}
Google Maps: ${studio.googleMapsUrl || "https://maps.google.com"}

*Pre-Session Protocol:*
• Please arrive 15 mins early
• Eat a full meal before arriving & hydrate well
• Avoid alcohol/blood thinners for 48h

We look forward to creating your piece!
Art Heals Atelier`;
  }

  if (event === "cancelled") {
    return `*ART HEALS TATTOO STUDIO* — Appointment Update
Reference: ${data.bookingRef || "AH"}

Hi ${data.clientName},
Your booking request for ${data.requestedDate} (${data.requestedTimeSlot}) could not be accommodated due to schedule constraints or artist availability.

Please visit our booking page to choose an alternative date or reply to this chat to discuss custom timing.

Warm regards,
Art Heals Team`;
  }

  // "received"
  return `*ART HEALS TATTOO STUDIO* — Request Received
Reference: ${data.bookingRef || "Pending"}

Hi ${data.clientName},
We've received your tattoo booking request for ${data.requestedDate} (${data.requestedTimeSlot}).

Our resident artists are reviewing your concept and will confirm availability within 24 hours.

Art Heals Atelier Kathmandu`;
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
 * Unified notification dispatcher.
 * In Preview/Testing Mode (`dryRun: true` or missing `RESEND_API_KEY`): returns preview payload without sending.
 * In Production Mode: sends via Resend only when `RESEND_API_KEY`, `!dryRun`, and `clientEmail` are present.
 */
export async function dispatchNotification(
  event: "received" | "confirmed" | "cancelled",
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO,
  options: DispatchOptions = {}
) {
  const dryRun = options.dryRun === true;
  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "Art Heals Studio <onboarding@resend.dev>";
  const shouldDeliverLive = Boolean(resendApiKey) && !dryRun && Boolean(data.clientEmail?.trim());

  const whatsappText = generateWhatsAppMessage(event, data, studio);
  const whatsappLink = createWhatsAppWebLink(data.clientPhone, whatsappText);

  let emailSubject = "";
  let emailHtml = "";

  if (event === "confirmed") {
    const res = generateBookingConfirmedEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
  } else if (event === "cancelled") {
    const res = generateBookingCancelledEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
  } else {
    const res = generateRequestReceivedEmail(data, studio);
    emailSubject = res.subject;
    emailHtml = res.html;
  }

  let liveDeliveryResult: Record<string, unknown> | null = null;

  if (shouldDeliverLive && resendApiKey && data.clientEmail) {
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
          subject: emailSubject,
          html: emailHtml,
        }),
      });
      liveDeliveryResult = (await res.json()) as Record<string, unknown>;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown delivery error";
      console.error("Resend delivery failed:", err);
      liveDeliveryResult = { error: message };
    }
  }

  return {
    mode: shouldDeliverLive ? "live" : "test",
    event,
    deliveredLive: shouldDeliverLive,
    liveDeliveryResult,
    email: {
      to: data.clientEmail,
      subject: emailSubject,
      html: emailHtml,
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
 * Generates an internal Studio Owner Alert Email whenever a new online booking arrives.
 */
export function generateStudioNewBookingAlertEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const subject = `New Booking Request [${data.bookingRef || "Art Heals"}] — ${data.clientName}`;
  const clientWaLink = createWhatsAppWebLink(
    data.clientPhone,
    `Hi ${data.clientName}, thank you for requesting a session (${data.bookingRef}) at ${studio.studioName || "Art Heals"} on ${data.requestedDate} (${data.requestedTimeSlot})!`
  );

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#09090b;color:#f4f4f5;margin:0;padding:32px 16px;">
  <div style="max-width:560px;margin:0 auto;background:#121215;border:1px solid #27272a;border-radius:16px;padding:32px;">
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.25em;color:#10b981;font-weight:700;margin-bottom:8px;">
      New Online Booking Request
    </div>
    <h1 style="font-size:22px;font-weight:400;margin:0 0 18px;color:#ffffff;">
      ${escapeHtml(data.clientName)} &bull; ${escapeHtml(data.bookingRef || "Pending")}
    </h1>
    <div style="background:#18181b;border:1px solid #27272a;border-radius:12px;padding:18px;font-size:13px;line-height:1.7;">
      <div><strong>Date:</strong> ${escapeHtml(data.requestedDate)}</div>
      <div><strong>Time Slot:</strong> ${escapeHtml(data.requestedTimeSlot)}</div>
      <div><strong>Artist:</strong> ${escapeHtml(data.preferredArtist || "Any Resident")}</div>
      <div><strong>Placement / Size:</strong> ${escapeHtml(data.placement || "Consult")} &bull; ${escapeHtml(data.size || "Consult")}</div>
      <div><strong>Email:</strong> ${escapeHtml(data.clientEmail || "Not provided")}</div>
      <div><strong>Phone / WhatsApp:</strong> ${escapeHtml(data.clientPhone || "Not provided")}</div>
      ${data.concept ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #27272a;"><strong>Concept:</strong> ${escapeHtml(data.concept)}</div>` : ""}
    </div>
    <div style="margin-top:24px;display:flex;gap:12px;flex-wrap:wrap;">
      <a href="https://arthealstattoo.com/admin" style="display:inline-block;background:#ffffff;color:#000000;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;">
        Review in Admin Desk
      </a>
      ${
        clientWaLink
          ? `<a href="${escapeHtml(clientWaLink)}" style="display:inline-block;background:#10b981;color:#000000;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;">WhatsApp Client</a>`
          : ""
      }
    </div>
  </div>
</body>
</html>
  `.trim();

  return { subject, html };
}

/**
 * Dispatches an email alert to the studio inbox when `RESEND_API_KEY` is configured.
 * Silently returns preview mode when Resend is not yet connected.
 */
export async function dispatchStudioAlertEmail(
  data: BookingNotificationData,
  studio: StudioInfo = DEFAULT_STUDIO
) {
  const resendApiKey = process.env.RESEND_API_KEY;
  const recipient = (process.env.STUDIO_ALERT_EMAIL || studio.email || "").trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "Art Heals Studio <onboarding@resend.dev>";

  const { subject, html } = generateStudioNewBookingAlertEmail(data, studio);

  if (!resendApiKey || !recipient) {
    return { deliveredLive: false, to: recipient, subject };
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
      }),
    });
    return { deliveredLive: res.ok, to: recipient, subject };
  } catch (err) {
    console.error("Studio alert email delivery failed:", err);
    return { deliveredLive: false, to: recipient, subject };
  }
}
