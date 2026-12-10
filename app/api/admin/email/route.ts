import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/requireStaff";
import { getSiteSettings } from "@/lib/supabase/queries";
import { getEmailAutomationStatus, sendTestStudioEmail } from "@/lib/notifications";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const settings = await getSiteSettings();
    const status = getEmailAutomationStatus(settings?.email);
    return NextResponse.json({ success: true, ...status });
  } catch (err: unknown) {
    console.error("Failed to read email automation status:", err);
    return NextResponse.json(
      { error: "Failed to check email automation status" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireStaff(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const settings = await getSiteSettings();
    const rawTo =
      typeof body.to === "string" && body.to.trim()
        ? body.to.trim()
        : settings?.email || auth.staff.email;

    if (!rawTo || !EMAIL_REGEX.test(rawTo)) {
      return NextResponse.json(
        { error: "Please enter a valid recipient email address." },
        { status: 400 }
      );
    }

    const result = await sendTestStudioEmail(rawTo, {
      studioName: settings?.studioName,
      phone: settings?.phone,
      email: settings?.email,
      address: settings?.address,
      googleMapsUrl: settings?.googleMapsUrl,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          ...result,
          success: false,
          error: result.error || "Test email could not be delivered",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to send test email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
