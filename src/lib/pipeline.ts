import { prisma } from "./db";
import { addCycle, inferSubscription, type Cycle } from "./cycles";
import type Anthropic from "@anthropic-ai/sdk";
import { charge, claudeFor } from "./access";
import { extract, MODEL, type EmailInput } from "./extract";
import { findBankRecurring, readBankStatement } from "./bank";
import { counterpartyOf, findRecurring, parseStatementText, pdfToText } from "./mpesa";
import { mentionsMoney } from "./prefilter";
import { cleanServiceName, displayName, purchaseCategory, serviceKey, serviceMeta } from "./services";
import { planBank, planMpesa } from "./statement-store";

// Glue between sources (email, M-Pesa, bank) and the Subscription table.

const MIN_CONFIDENCE = 0.5;

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await fn(items[i]);
        } catch (err) {
          next = items.length; // stop the other workers picking up new items
          throw err;
        }
      }
    }),
  );
  return out;
}

/** Emails already read for this user: stored charges plus everything a scan has read. */
export async function alreadyRead(userId: string) {
  const [charges, read] = await Promise.all([
    prisma.charge.findMany({ where: { userId, source: "email" }, select: { sourceRef: true } }),
    prisma.readEmail.findMany({ where: { userId }, select: { messageId: true } }),
  ]);
  return new Set([...charges.map((c) => c.sourceRef), ...read.map((r) => r.messageId)]);
}

export type ReadResult = { newCharges: number; purchases: number; skipped: number; inputTokens: number; outputTokens: number };

/**
 * Load each email, run extraction and store the charges and purchases we find.
 * Emails are loaded and extracted a few at a time, so a batch that stops part
 * way (for example on a Gmail rate limit) keeps what it already found.
 */
export async function readEmails(
  userId: string,
  ids: string[],
  load: (id: string) => Promise<EmailInput>,
  claude: Anthropic | null,
  onProgress?: (processed: number, tokens: { inputTokens: number; outputTokens: number }) => Promise<unknown>,
): Promise<ReadResult> {
  // Skip emails read in earlier scans, before spending quota on them.
  const seen = await alreadyRead(userId);
  const todo = ids.filter((id) => !seen.has(id));

  let processed = ids.length - todo.length;
  let stored = 0;
  let skipped = 0;
  let purchases = 0;
  const tokens = { inputTokens: 0, outputTokens: 0 };
  try {
    await mapLimit(todo, 4, async (id) => {
      const email = await load(id);
      // No amount of money means no charge to find: do not pay Claude to read it.
      if (!mentionsMoney(email)) {
        await prisma.readEmail.createMany({ data: [{ userId, messageId: id }], skipDuplicates: true });
        skipped++;
        processed++;
        return;
      }
      const { x, by, usage } = await extract(email, claude);
      tokens.inputTokens += usage.inputTokens;
      tokens.outputTokens += usage.outputTokens;
      // Only count an email as read once Claude has read it (or when Claude is
      // not set up), so a fallback result is retried by a later scan.
      if (by === "claude" || !claude) {
        await prisma.readEmail.createMany({ data: [{ userId, messageId: id }], skipDuplicates: true });
      }
    processed++;
    if (processed % 5 === 0) await onProgress?.(processed, tokens);
    if (!x || !x.service_name || x.amount <= 0 || x.confidence < MIN_CONFIDENCE) return;
    const chargedAt = new Date(x.charge_date);
    if (!x.is_subscription_charge) {
      if (!x.is_one_off_purchase) return;
      const merchant = displayName(cleanServiceName(x.service_name));
      await prisma.purchase.createMany({
        data: [
          {
            userId,
            source: "email",
            sourceRef: email.id,
            merchant,
            merchantKey: serviceKey(merchant),
            item: x.plan || null,
            category: purchaseCategory(merchant, x.plan),
            amount: x.amount,
            currency: x.currency.toUpperCase(),
            at: isNaN(chargedAt.getTime()) ? new Date(email.date) : chargedAt,
            snippet: `${email.subject}\n${email.body.slice(0, 400)}`,
          },
        ],
        skipDuplicates: true,
      });
      purchases++;
      return;
    }

    await prisma.charge.create({
      data: {
        userId,
        source: "email",
        sourceRef: email.id,
        serviceName: displayName(cleanServiceName(x.service_name)),
        serviceKey: serviceKey(cleanServiceName(x.service_name)),
        amount: x.amount,
        currency: x.currency.toUpperCase(),
        plan: x.plan || null,
        chargedAt: isNaN(chargedAt.getTime()) ? new Date(email.date) : chargedAt,
        cycleHint: x.billing_cycle,
        confidence: x.confidence,
        snippet: `${email.subject}\n${email.body.slice(0, 400)}`,
      },
    });
    stored++;
    });
  } finally {
    // Keep whatever was found, even if the batch stopped part way.
    await onProgress?.(processed, tokens);
    if (stored > 0) await rebuildSubscriptions(userId);
  }
  return { newCharges: stored, purchases, skipped, ...tokens };
}

export type StatementResult = {
  kind: "mpesa" | "bank";
  reader: "mpesa" | "claude" | "rules";
  transactions: number;
  recurring: number;
  newCharges: number;
  purchases: number;
};

type StatementPurchase = { ref: string; merchant: string; amount: number; currency: string; at: Date; snippet: string };

// Bank rows that are moving money around rather than buying something.
const NOT_A_PURCHASE = /\b(atm|cash withdrawal|transfer|trf|salary|loan|reversal|interest|charges?|fee|tax|levy)\b/i;

function purchaseRow(userId: string, source: "mpesa" | "bank", r: StatementPurchase) {
  const merchant = displayName(cleanServiceName(r.merchant));
  return {
    userId,
    source,
    sourceRef: r.ref,
    merchant,
    merchantKey: serviceKey(merchant),
    category: purchaseCategory(merchant),
    amount: r.amount,
    currency: r.currency,
    at: r.at,
    snippet: r.snippet,
  };
}

type StatementCharge = {
  ref: string;
  serviceName: string;
  serviceKey: string;
  amount: number;
  currency: string;
  at: Date;
  cycle: string;
  confidence: number;
  snippet: string;
};

/** Read an M-Pesa or bank statement PDF and store charges for recurring payments. */
export async function ingestStatement(
  userId: string,
  pdf: Uint8Array,
  kind: "mpesa" | "bank",
  password?: string,
): Promise<StatementResult> {
  const text = await pdfToText(pdf, password);

  // M-Pesa statements have a fixed layout we can parse exactly.
  const mpesa = parseStatementText(text);
  if (kind === "mpesa" && mpesa.length === 0) {
    throw new Error("This does not look like an M-Pesa statement. If it is from a bank or card, upload it under Bank or card statement.");
  }
  if (kind === "bank" && mpesa.length > 0) {
    throw new Error("This is an M-Pesa statement. Upload it under M-Pesa statement instead.");
  }
  if (kind === "mpesa") {
    const recurring = findRecurring(mpesa);
    const charges = recurring.flatMap((r) =>
      r.txns.map((t) => ({
        ref: t.receipt,
        serviceName: r.serviceName,
        serviceKey: r.serviceKey,
        amount: t.withdrawn,
        currency: "KES",
        at: t.at,
        cycle: r.cycle,
        confidence: r.confidence,
        snippet: t.details,
      })),
    );
    // Paybill and till payments that do not repeat. Money sent to people is left out.
    const inRecurring = new Set(recurring.flatMap((r) => r.txns.map((t) => t.receipt)));
    const { newCharges, purchases } = await storeStatement(
      userId,
      "mpesa",
      charges,
      mpesa.flatMap((t) => {
        const cp = t.status === "Completed" && t.withdrawn > 0 && !inRecurring.has(t.receipt) ? counterpartyOf(t.details) : null;
        return cp ? [{ ref: t.receipt, merchant: cp.name, amount: t.withdrawn, currency: "KES", at: t.at, snippet: t.details }] : [];
      }),
    );
    return { kind: "mpesa", reader: "mpesa", transactions: mpesa.length, recurring: recurring.length, newCharges, purchases };
  }

  // Bank layouts vary, so Claude reads them when the user has a key or credits;
  // otherwise the built-in rules do their best, at no charge.
  const access = await claudeFor(userId);
  const claude = access.payer === "none" ? null : access.client;
  const { txns, reader, usage } = await readBankStatement(text, claude);
  if (access.payer !== "none") await charge(userId, access.payer, usage, MODEL);
  if (txns.length === 0) {
    throw new Error("No transactions found. Upload a full bank or card statement PDF covering at least three months.");
  }
  const recurring = findBankRecurring(txns);
  const charges = recurring.flatMap((r) =>
    r.txns.map((t) => ({
      ref: t.ref,
      serviceName: r.serviceName,
      serviceKey: r.serviceKey,
      amount: t.amount,
      currency: t.currency,
      at: t.at,
      cycle: r.cycle,
      confidence: r.confidence,
      snippet: t.description,
    })),
  );
  const inRecurring = new Set(recurring.flatMap((r) => r.txns.map((t) => t.ref)));
  const { newCharges, purchases } = await storeStatement(
    userId,
    "bank",
    charges,
    txns
      .filter((t) => !inRecurring.has(t.ref) && !NOT_A_PURCHASE.test(t.description))
      .map((t) => ({ ref: t.ref, merchant: t.payee, amount: t.amount, currency: t.currency, at: t.at, snippet: t.description })),
  );
  return { kind: "bank", reader, transactions: txns.length, recurring: recurring.length, newCharges, purchases };
}

/** Store what a statement adds, skipping payments already stored from an earlier statement. */
async function storeStatement(userId: string, source: "mpesa" | "bank", charges: StatementCharge[], rows: StatementPurchase[]) {
  const dates = [...charges, ...rows].map((r) => r.at.getTime());
  if (dates.length === 0) return { newCharges: 0, purchases: 0 };
  // A day either side, so a row on the edge of the range is still compared.
  const range = { gte: new Date(Math.min(...dates) - 86_400_000), lte: new Date(Math.max(...dates) + 86_400_000) };
  const [storedCharges, storedPurchases] = await Promise.all([
    prisma.charge.findMany({ where: { userId, source, chargedAt: range }, select: { id: true, sourceRef: true, chargedAt: true, amount: true } }),
    prisma.purchase.findMany({ where: { userId, source, at: range }, select: { id: true, sourceRef: true, at: true, amount: true } }),
  ]);
  const stored = {
    charges: storedCharges.map((c) => ({ id: c.id, ref: c.sourceRef, at: c.chargedAt, amount: c.amount })),
    purchases: storedPurchases.map((p) => ({ id: p.id, ref: p.sourceRef, at: p.at, amount: p.amount })),
  };
  const plan = source === "mpesa" ? planMpesa(stored, charges, rows) : planBank(stored, charges, rows);
  // One round trip each instead of one per row: statements can hold hundreds of rows.
  await prisma.$transaction([
    prisma.purchase.deleteMany({ where: { userId, id: { in: plan.dropPurchases } } }),
    prisma.charge.createMany({
      data: plan.addCharges.map((c) => ({
        userId,
        source,
        sourceRef: c.ref,
        serviceName: c.serviceName,
        serviceKey: c.serviceKey,
        amount: c.amount,
        currency: c.currency,
        chargedAt: c.at,
        cycleHint: c.cycle,
        confidence: c.confidence,
        snippet: c.snippet,
      })),
      skipDuplicates: true,
    }),
    prisma.purchase.createMany({ data: plan.addPurchases.map((r) => purchaseRow(userId, source, r)), skipDuplicates: true }),
  ]);
  await rebuildSubscriptions(userId);
  return { newCharges: plan.addCharges.length, purchases: plan.addPurchases.length };
}

/** Re-derive every subscription from its charges. Keeps user edits and decisions. */
export async function rebuildSubscriptions(userId: string, now = new Date()) {
  const charges = await prisma.charge.findMany({ where: { userId }, orderBy: { chargedAt: "asc" } });
  const byKey = new Map<string, typeof charges>();
  for (const c of charges) {
    const list = byKey.get(c.serviceKey) ?? [];
    list.push(c);
    byKey.set(c.serviceKey, list);
  }

  for (const [key, list] of byKey) {
    const inferred = inferSubscription(list, now);
    if (!inferred) continue;
    const existing = await prisma.subscription.findUnique({ where: { userId_key: { userId, key } } });
    const meta = serviceMeta(key);
    const sources = [...new Set(list.map((c) => c.source))];
    const latestName = list[list.length - 1].serviceName;

    const derived = {
      lastChargedAt: inferred.lastChargedAt,
      possiblyCancelled: inferred.possiblyCancelled,
      sources,
      confidence: inferred.confidence,
    };

    let sub;
    if (existing) {
      // If the user edited the price or cycle, keep their values and only
      // move the renewal date forward from the latest charge.
      const cycle = existing.edited ? existing.cycle : inferred.cycle;
      sub = await prisma.subscription.update({
        where: { id: existing.id },
        data: {
          ...derived,
          ...(existing.edited
            ? {}
            : { amount: inferred.amount, currency: inferred.currency, cycle, plan: inferred.plan, name: latestName }),
          nextRenewalAt: existing.edited
            ? addCycle(inferred.lastChargedAt, cycle as Cycle)
            : inferred.nextRenewalAt,
        },
      });
    } else {
      sub = await prisma.subscription.create({
        data: {
          userId,
          key,
          name: latestName,
          amount: inferred.amount,
          currency: inferred.currency,
          cycle: inferred.cycle,
          plan: inferred.plan,
          nextRenewalAt: inferred.nextRenewalAt,
          domain: meta.domain,
          category: meta.category,
          ...derived,
        },
      });
    }
    await prisma.charge.updateMany({ where: { userId, serviceKey: key }, data: { subscriptionId: sub.id } });
  }
}
