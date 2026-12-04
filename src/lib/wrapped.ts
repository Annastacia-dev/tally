// Wrapped: a year of payments turned into a few stats, from any mix of
// sources. Pure functions, so they can be tested without a database.

export type WrapItem = {
  source: string; // email | mpesa | bank | manual
  kind: "subscription" | "purchase";
  key: string; // groups payments to the same merchant
  name: string;
  amount: number; // already in the home currency
  at: Date;
  category: string | null;
  tags: string[];
};

export type Ranked = { name: string; total: number; count: number };

export type WrappedStats = {
  total: number;
  count: number;
  perDay: number;
  merchants: number;
  top: Ranked[]; // by amount
  regular: Ranked | null; // paid most often
  biggest: { name: string; amount: number; at: string } | null;
  months: { label: string; total: number }[];
  busiestMonth: { label: string; total: number } | null;
  quietestMonth: { label: string; total: number } | null;
  favouriteDay: { day: string; count: number } | null;
  timeOfDay: { label: "morning" | "afternoon" | "evening" | "night"; share: number } | null;
  subscriptions: { total: number; count: number; share: number; top: Ranked | null };
  tags: Ranked[];
  categories: Ranked[];
  bySource: { source: string; total: number; count: number }[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Merchant names from M-Pesa can carry the account number ("IM BANK C2B Acc.
 * 0010 5877"). Drop it, so the same merchant is one place in Wrapped.
 */
export function cleanName(name: string) {
  return name.replace(/\s+Acc\b.*$/i, "").trim() || name;
}

/** Date parts in the app's time zone. */
export function partsIn(d: Date, timeZone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "long",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { year: Number(p.year), month: Number(p.month) - 1, day: Number(p.day), weekday: p.weekday as string, hour: Number(p.hour) % 24 };
}

function rank(items: WrapItem[], by: (i: WrapItem) => string | string[] | null, nameOf?: (i: WrapItem) => string): Ranked[] {
  const map = new Map<string, Ranked>();
  for (const i of items) {
    const keys = by(i);
    for (const k of Array.isArray(keys) ? keys : keys ? [keys] : []) {
      const r = map.get(k) ?? { name: nameOf ? nameOf(i) : k, total: 0, count: 0 };
      r.total += i.amount;
      r.count += 1;
      map.set(k, r);
    }
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/**
 * The same payment can be seen in two sources (an M-Pesa line and its
 * receipt email). Count it once: same merchant, same amount, within a day.
 */
export function dedupe(items: WrapItem[], timeZone: string): WrapItem[] {
  const seen = new Set<string>();
  const out: WrapItem[] = [];
  const dayKey = (d: Date) => {
    const p = partsIn(d, timeZone);
    return `${p.year}-${p.month}-${p.day}`;
  };
  for (const i of [...items].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const amount = Math.round(i.amount);
    const near = [-1, 0, 1].some((o) => seen.has(`${i.key}:${amount}:${dayKey(new Date(i.at.getTime() + o * 86_400_000))}`));
    if (near) continue;
    seen.add(`${i.key}:${amount}:${dayKey(i.at)}`);
    out.push(i);
  }
  return out;
}

/**
 * Stats for one year. `days` is how many days the year covers so far, and
 * `openMonth` the month still under way (0 to 11), which is never called the quietest.
 */
export function computeWrapped(
  raw: WrapItem[],
  { timeZone, days, openMonth }: { timeZone: string; days: number; openMonth?: number },
): WrappedStats | null {
  const items = dedupe(raw, timeZone).filter((i) => i.amount > 0);
  if (items.length === 0) return null;

  const total = items.reduce((s, i) => s + i.amount, 0);
  const top = rank(items, (i) => i.key, (i) => i.name);

  const months = MONTHS.map((label) => ({ label, total: 0 }));
  const weekdays = new Map<string, number>();
  const slots = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  for (const i of items) {
    const p = partsIn(i.at, timeZone);
    months[p.month].total += i.amount;
    weekdays.set(p.weekday, (weekdays.get(p.weekday) ?? 0) + 1);
    const h = p.hour;
    const slot = h < 5 || h >= 21 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
    slots[slot] += 1;
  }
  const active = months.filter((m) => m.total > 0);
  const busiestMonth = active.reduce<(typeof months)[number] | null>((a, m) => (!a || m.total > a.total ? m : a), null);
  const closed = active.filter((m) => m !== months[openMonth ?? -1]);
  const quietestMonth = closed.length > 1 ? closed.reduce((a, m) => (m.total < a.total ? m : a)) : null;
  const [day, dayCount] = [...weekdays.entries()].sort((a, b) => b[1] - a[1])[0];
  const [slot, slotCount] = (Object.entries(slots) as [keyof typeof slots, number][]).sort((a, b) => b[1] - a[1])[0];

  const subs = items.filter((i) => i.kind === "subscription");
  const subTotal = subs.reduce((s, i) => s + i.amount, 0);
  const biggest = items.reduce((a, i) => (i.amount > a.amount ? i : a));
  const regular = [...top].sort((a, b) => b.count - a.count || b.total - a.total)[0];

  return {
    total,
    count: items.length,
    perDay: total / Math.max(1, days),
    merchants: top.length,
    top: top.slice(0, 5),
    regular: regular.count > 1 ? regular : null,
    biggest: { name: biggest.name, amount: biggest.amount, at: biggest.at.toISOString() },
    months,
    busiestMonth,
    quietestMonth,
    favouriteDay: { day, count: dayCount },
    timeOfDay: { label: slot, share: slotCount / items.length },
    subscriptions: {
      total: subTotal,
      count: new Set(subs.map((s) => s.key)).size,
      share: subTotal / total,
      top: rank(subs, (i) => i.key, (i) => i.name)[0] ?? null,
    },
    tags: rank(subs, (i) => i.tags).slice(0, 4),
    // "Other" says nothing about what was bought, so it is left off this list.
    categories: rank(
      items.filter((i) => i.kind === "purchase" && i.category && i.category !== "Other"),
      (i) => i.category,
    ).slice(0, 4),
    bySource: rank(items, (i) => i.source).map((r) => ({ source: r.name, total: r.total, count: r.count })),
  };
}
