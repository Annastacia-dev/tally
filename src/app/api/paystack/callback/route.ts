import { NextResponse } from "next/server";
import { settlePayment } from "@/lib/paystack";
import { appUrl } from "@/lib/reminders";

// Paystack sends the user back here after checkout, with ?reference=...
// Check the payment, add the credits if it went through, and return to Sources.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";
  let status = "unknown";
  if (reference) {
    try {
      status = await settlePayment(reference);
    } catch (err) {
      console.error("[paystack] verify failed", err);
      status = "pending";
    }
  }
  const back = new URL(`${appUrl()}/sources`);
  back.searchParams.set("payment", status);
  return NextResponse.redirect(back);
}
