import Link from "next/link";
import { fmtDate, isoDay } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { dismissedPurchases } from "@/lib/dismissed";
import { convert, formatMoney } from "@/lib/money";
import { loadRates } from "@/lib/rates";
import { brandColor, purchaseCategory, serviceMeta } from "@/lib/services";
import { isTransfer } from "@/lib/transfers";
import { PurchaseBoard } from "./PurchaseBoard";
import { CountPurchase, RestorePurchase } from "./PurchaseRow";

const SOURCE_LABEL: Record<string, string> = { email: "Email", mpesa: "M-Pesa", bank: "Bank" };

/** Home, Purchases tab: one-off payments found in emails and statements. */
export async function PurchasesView({ userId, userName, home, now }: { userId: string; userName?: string | null; home: string; now: Date }) {
  await loadRates();
  const since = new Date(now);
  since.setMonth(since.getMonth() - 11, 1);
  const [all, dismissed] = await Promise.all([
    prisma.purchase.findMany({
      where: { userId, at: { gte: since } },
      orderBy: { at: "desc" },
    }),
    prisma.charge.findMany({
      where: { userId, chargedAt: { gte: since }, subscription: { status: "dismissed" } },
      include: { subscription: { select: { name: true } } },
    }),
  ]);
  const purchases = [
    ...all
      .filter((p) => !p.hidden && !isTransfer(p, userName))
      .map((p) => ({ ...p, category: p.category ?? purchaseCategory(p.merchant, p.item), subscriptionId: null })),
    ...dismissedPurchases(dismissed, userName),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const removed = all.filter((p) => p.hidden);
  const transfers = all.filter((p) => !p.hidden && isTransfer(p, userName));

  if (all.length === 0 && purchases.length === 0) {
    return (
      <div className="card mx-auto mt-6 max-w-lg p-8 text-center">
        <div className="text-5xl" aria-hidden>🧾</div>
        <h2 className="mt-4 font-display text-2xl font-bold">No purchases yet</h2>
        <p className="mt-2 text-ink-2">
          One-off payments show up here: orders, rides, meals and till payments. Scan your inbox or upload a statement to find them.
        </p>
        <Link href="/sources" className="btn btn-primary mt-6">
          Add a source
        </Link>
      </div>
    );
  }

  const inHome = (p: { amount: number; currency: string }) => convert(p.amount, p.currency, home);
  // The last 12 months, oldest first.
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() - (11 - i), 15);
    return { key: isoDay(d).slice(0, 7), label: fmtDate(d, { month: "short" }) };
  });

  const listed = purchases.map((p) => ({
    id: p.id,
    subscriptionId: p.subscriptionId,
    merchant: p.merchant,
    merchantKey: p.merchantKey,
    item: p.item,
    amount: p.amount,
    currency: p.currency,
    category: p.category,
    day: isoDay(p.at),
    dayLabel: fmtDate(p.at, { day: "numeric", month: "short" }),
    monthLabel: fmtDate(p.at, { month: "long", year: "numeric" }),
    amountLabel: formatMoney(p.amount, p.currency),
    sourceLabel: SOURCE_LABEL[p.source] ?? p.source,
    inHome: inHome(p),
    last30: now.getTime() - p.at.getTime() <= 30 * 86_400_000,
    color: brandColor(p.merchantKey),
    domain: serviceMeta(p.merchantKey).domain ?? null,
  }));

  return (
    <div className="space-y-5">
      <PurchaseBoard purchases={listed} months={months} home={home} />

      {transfers.length > 0 && (
        <details className="card group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm font-semibold">
            <span>
              Transfers, not counted ({transfers.length}) · {formatMoney(transfers.reduce((t, p) => t + inHome(p), 0), home)}
            </span>
            <span className="text-ink-2 transition group-open:rotate-180" aria-hidden>▾</span>
          </summary>
          <p className="border-t-2 border-line px-5 pt-3 text-xs text-ink-2">
            Money sent to people, moved between accounts or paid to a loan. If one was really a purchase, count it.
          </p>
          <ul className="max-h-96 overflow-y-auto py-2">
            {transfers.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{p.merchant}</span>
                  <span className="text-ink-2"> · {fmtDate(p.at, { day: "numeric", month: "short" })} · {formatMoney(p.amount, p.currency)}</span>
                </span>
                <CountPurchase id={p.id} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {removed.length > 0 && (
        <details className="card group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm font-semibold">
            <span>Removed ({removed.length})</span>
            <span className="text-ink-2 transition group-open:rotate-180" aria-hidden>▾</span>
          </summary>
          <ul className="border-t-2 border-line">
            {removed.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{p.merchant}</span>
                  <span className="text-ink-2"> · {fmtDate(p.at, { day: "numeric", month: "short" })} · {formatMoney(p.amount, p.currency)}</span>
                </span>
                <RestorePurchase id={p.id} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
