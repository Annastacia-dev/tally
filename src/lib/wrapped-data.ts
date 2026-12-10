import { prisma } from "./db";
import { TZ } from "./dates";
import { dismissedPurchases } from "./dismissed";
import { convert } from "./money";
import { loadRates } from "./rates";
import { isTransfer } from "./transfers";
import { cleanName, computeWrapped, partsIn, type WrapItem } from "./wrapped";

export const WRAP_SOURCES = ["email", "mpesa", "bank", "manual"] as const;

/** Every payment the user has, as Wrapped items in the home currency. */
async function allItems(userId: string, home: string): Promise<WrapItem[]> {
  await loadRates();
  const [charges, purchases, user] = await Promise.all([
    prisma.charge.findMany({
      where: { userId },
      include: { subscription: { select: { name: true, key: true, tags: true, category: true, status: true } } },
    }),
    prisma.purchase.findMany({ where: { userId, hidden: false } }),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  // Payments for something that is not a subscription are purchases.
  const dismissed = charges.filter((c) => c.subscription?.status === "dismissed");
  const bought = [...purchases.filter((p) => !isTransfer(p, user?.name)), ...dismissedPurchases(dismissed, user?.name)];
  return [
    ...charges.filter((c) => c.subscription?.status !== "dismissed").map((c) => ({
      source: c.source,
      kind: "subscription" as const,
      key: c.subscription?.key ?? c.serviceKey,
      name: cleanName(c.subscription?.name ?? c.serviceName),
      amount: convert(c.amount, c.currency, home),
      at: c.chargedAt,
      category: c.subscription?.category ?? null,
      tags: c.subscription?.tags ?? [],
    })),
    ...bought.map((p) => ({
      source: p.source,
      kind: "purchase" as const,
      key: `purchase:${cleanName(p.merchant).toLowerCase()}`,
      name: cleanName(p.merchant),
      amount: convert(p.amount, p.currency, home),
      at: p.at,
      category: p.category,
      tags: [],
    })),
  ];
}

/**
 * Wrapped for one year and the chosen sources. Also returns which years and
 * sources have payments, for the pickers. `year` and `sources` fall back to
 * the latest year and every source with data in it.
 */
export async function loadWrapped(userId: string, home: string, want: { year?: number; sources?: string[] }, now = new Date()) {
  const items = await allItems(userId, home);
  const yearOf = (d: Date) => partsIn(d, TZ).year;
  const years = [...new Set(items.map((i) => yearOf(i.at)))].sort((a, b) => b - a);
  const thisYear = yearOf(now);
  const year = want.year && years.includes(want.year) ? want.year : (years.find((y) => y <= thisYear) ?? years[0] ?? thisYear);

  const inYear = items.filter((i) => yearOf(i.at) === year);
  const available = WRAP_SOURCES.filter((s) => inYear.some((i) => i.source === s));
  const chosen = want.sources?.filter((s) => (available as readonly string[]).includes(s));
  const sources = chosen && chosen.length > 0 ? chosen : [...available];

  // Days covered: the whole year, or up to today for the current one.
  const start = Date.UTC(year, 0, 1);
  const end = year === thisYear ? now.getTime() : Date.UTC(year + 1, 0, 1);
  const days = Math.max(1, Math.round((end - start) / 86_400_000));

  const stats = computeWrapped(
    inYear.filter((i) => sources.includes(i.source)),
    { timeZone: TZ, days, openMonth: year === thisYear ? partsIn(now, TZ).month : undefined },
  );
  return { year, years, available, sources, stats, partial: year === thisYear };
}
