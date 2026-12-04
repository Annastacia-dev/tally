import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "./db";

// Paystack top-ups. The flow:
//   1. startPayment() creates a Payment row and a Paystack transaction, and
//      returns Paystack's checkout URL.
//   2. The user pays (card or M-Pesa) and Paystack sends them back to
//      /api/paystack/callback, and separately posts a webhook to
//      /api/paystack/webhook.
//   3. Both call settlePayment(), which asks Paystack's verify API for the
//      real result and adds the credits once, whichever arrives first.
// Amounts go to Paystack in the currency's subunit: KES 200 is 20000 cents.

const API = "https://api.paystack.co";

export function hasPaystack() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
}

async function paystack<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "content-type": "application/json", ...init?.headers },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || !json.status || !json.data) throw new Error(`Paystack: ${json.message ?? res.status}`);
  return json.data;
}

/** Start a top-up and return the Paystack checkout URL to send the user to. */
export async function startPayment(user: { id: string; email: string }, amountKes: number, callbackUrl: string) {
  const reference = `tally_${Date.now().toString(36)}_${randomBytes(6).toString("hex")}`;
  await prisma.payment.create({ data: { userId: user.id, reference, amountKes } });
  const data = await paystack<{ authorization_url: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: user.email,
      amount: String(Math.round(amountKes * 100)),
      currency: "KES",
      reference,
      callback_url: callbackUrl,
      metadata: JSON.stringify({ userId: user.id, purpose: "tally-credits" }),
    }),
  });
  return data.authorization_url;
}

type Verified = { status: string; reference: string; amount: number; currency: string; paid_at: string | null };

/**
 * Check a payment with Paystack and, if it succeeded for the full amount,
 * add the credits. Safe to call more than once: credits are added only on the
 * first call that sees the payment pending. Returns the payment's status.
 */
export async function settlePayment(reference: string): Promise<"success" | "pending" | "failed" | "unknown"> {
  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) return "unknown";
  if (payment.status !== "pending") return payment.status as "success" | "failed";

  const tx = await paystack<Verified>(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (tx.status === "success") {
    const paidInFull = tx.currency === "KES" && tx.amount >= Math.round(payment.amountKes * 100);
    if (!paidInFull) {
      await prisma.payment.updateMany({ where: { id: payment.id, status: "pending" }, data: { status: "failed" } });
      return "failed";
    }
    // Mark it paid and add the credits together, and only if it is still pending,
    // so the callback and the webhook cannot both add them.
    const credited = await prisma.$transaction(async (db) => {
      const marked = await db.payment.updateMany({
        where: { id: payment.id, status: "pending" },
        data: { status: "success", paidAt: tx.paid_at ? new Date(tx.paid_at) : new Date() },
      });
      if (marked.count === 0) return false;
      await db.user.update({ where: { id: payment.userId }, data: { creditKes: { increment: payment.amountKes } } });
      return true;
    });
    if (credited) return "success";
    // Another request settled it first; report what it recorded.
    const now = await prisma.payment.findUnique({ where: { reference }, select: { status: true } });
    return (now?.status ?? "unknown") as "success" | "pending" | "failed" | "unknown";
  }
  if (tx.status === "failed" || tx.status === "abandoned" || tx.status === "reversed") {
    await prisma.payment.updateMany({ where: { id: payment.id, status: "pending" }, data: { status: "failed" } });
    return "failed";
  }
  return "pending";
}

const TOLERANCE_SECONDS = 300;

/**
 * True if a webhook really came from Paystack. Uses the Paystack-Signature
 * header and PAYSTACK_WEBHOOK_SECRET (whsec_...) when that secret is set,
 * otherwise the older x-paystack-signature header, signed with the secret key.
 */
export function validWebhook(rawBody: Buffer, headers: Headers, now = Math.floor(Date.now() / 1000)): boolean {
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  if (webhookSecret) {
    const header = headers.get("paystack-signature");
    if (!header) return false;
    let t: number | null = null;
    const sigs: string[] = [];
    for (const part of header.split(",")) {
      const i = part.indexOf("=");
      if (i === -1) continue;
      const key = part.slice(0, i).trim();
      const value = part.slice(i + 1).trim();
      if (key === "t") {
        if (t !== null || !/^[0-9]+$/.test(value)) return false;
        t = Number(value);
      } else if (key === "v1") {
        const j = value.indexOf(":");
        if (j !== -1) sigs.push(value.slice(j + 1));
      }
    }
    if (t === null || sigs.length === 0 || Math.abs(now - t) > TOLERANCE_SECONDS) return false;
    const expected = createHmac("sha512", webhookSecret).update(`${t}.`).update(rawBody).digest();
    return sigs.some((hex) => /^[0-9a-f]{128}$/.test(hex) && timingSafeEqual(expected, Buffer.from(hex, "hex")));
  }

  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  const signature = headers.get("x-paystack-signature") ?? "";
  if (!secret || !/^[0-9a-f]{128}$/.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
