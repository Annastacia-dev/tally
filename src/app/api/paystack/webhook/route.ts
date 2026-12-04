import { NextResponse } from "next/server";
import { settlePayment, validWebhook } from "@/lib/paystack";

// Paystack posts payment events here. The signature is checked on the raw
// body, and the payment is then confirmed with Paystack's verify API before
// any credits are added, so a forged event cannot add credits.
export async function POST(request: Request) {
  const raw = Buffer.from(await request.arrayBuffer());
  if (!validWebhook(raw, request.headers)) return NextResponse.json({ error: "bad signature" }, { status: 401 });

  const event = JSON.parse(raw.toString("utf8")) as { event?: string; data?: { reference?: string } };
  if (event.event === "charge.success" && event.data?.reference) {
    try {
      await settlePayment(event.data.reference);
    } catch (err) {
      // Answer with an error so Paystack retries later.
      console.error("[paystack] webhook settle failed", err);
      return NextResponse.json({ error: "retry" }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
