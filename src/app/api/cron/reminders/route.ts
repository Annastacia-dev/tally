import { NextResponse } from "next/server";
import { runReminders } from "@/lib/reminders";
import { resumeStalledScans } from "@/lib/scan";

export const maxDuration = 300;

// Called daily by Vercel Cron (see vercel.json). Vercel sends
// "Authorization: Bearer $CRON_SECRET" when CRON_SECRET is set.
// Also restarts any inbox scan whose request died part way.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const resumed = await resumeStalledScans();
  const sent = await runReminders();
  return NextResponse.json({ ok: true, sent, resumed });
}
