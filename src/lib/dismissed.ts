import { purchaseCategory } from "./services";
import { isTransfer } from "./transfers";

// When the user says something is not a subscription, the money was still
// spent, so its payments count as purchases. They stay stored as charges and
// are turned into purchases when reading, so Undo puts everything back and a
// new upload does not add them twice.

type Charge = {
  id: string;
  source: string;
  serviceName: string;
  serviceKey: string;
  amount: number;
  currency: string;
  plan: string | null;
  chargedAt: Date;
  snippet: string | null;
  subscriptionId: string | null;
  subscription: { name: string } | null;
};

const DAY = 86_400_000;

/**
 * Two records of one payment: an invoice and a receipt email, or an email and
 * the statement line. Two lines on the same statement are two payments.
 */
function samePayment(a: Charge, b: Charge) {
  return (
    a.serviceKey === b.serviceKey &&
    a.currency === b.currency &&
    a.amount === b.amount &&
    Math.abs(a.chargedAt.getTime() - b.chargedAt.getTime()) <= DAY &&
    (a.source !== b.source || a.source === "email")
  );
}

/** Payments of dismissed subscriptions, as purchases. Transfers are left out. */
export function dismissedPurchases(charges: Charge[], ownName?: string | null) {
  const kept: Charge[] = [];
  // Statement lines first, so an email that repeats one is the record dropped.
  const ordered = [...charges].sort((a, b) => Number(a.source === "email") - Number(b.source === "email"));
  for (const c of ordered) {
    if (isTransfer({ source: c.source, merchant: c.serviceName, snippet: c.snippet, edited: false }, ownName)) continue;
    if (!kept.some((k) => samePayment(k, c))) kept.push(c);
  }
  return kept.map((c) => {
    const merchant = c.subscription?.name ?? c.serviceName;
    return {
      id: c.id,
      subscriptionId: c.subscriptionId,
      source: c.source,
      merchant,
      merchantKey: c.serviceKey,
      item: c.plan,
      category: purchaseCategory(merchant, c.plan),
      amount: c.amount,
      currency: c.currency,
      at: c.chargedAt,
    };
  });
}
