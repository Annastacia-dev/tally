// Currency helpers. Totals are shown in the user's home currency (KES by default).
// Rates live in the ExchangeRate table and are loaded by lib/rates.ts before a
// page converts anything; this file only holds them, so client code can still
// use formatMoney without pulling in the database.

// Used until the table has been read (and if it cannot be).
const FALLBACK_RATES_TO_KES: Record<string, number> = {
  KES: 1,
  USD: 129,
  EUR: 140,
  GBP: 164,
  ZAR: 7.1,
  UGX: 0.035,
  TZS: 0.05,
};

let current: Record<string, number> = FALLBACK_RATES_TO_KES;

/** Replace the rates in use (KES per unit). Called by lib/rates.ts. */
export function setRates(rates: Record<string, number>) {
  current = { ...FALLBACK_RATES_TO_KES, ...rates, KES: 1 };
}

/** Live rates as KES per unit, from a feed that gives units per KES. */
export function ratesFromFeed(perKes: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { KES: 1 };
  for (const [code, n] of Object.entries(perKes)) if (n > 0) out[code.toUpperCase()] = 1 / n;
  return out;
}

export function convert(amount: number, from: string, to = "KES"): number {
  const fromRate = current[from.toUpperCase()] ?? 1;
  const toRate = current[to.toUpperCase()] ?? 1;
  return (amount * fromRate) / toRate;
}

export const CYCLE_PER_YEAR: Record<string, number> = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  yearly: 1,
  unknown: 12,
};

export function yearlyCost(amount: number, cycle: string) {
  return amount * (CYCLE_PER_YEAR[cycle] ?? 12);
}

export function formatMoney(amount: number, currency = "KES", opts: { compact?: boolean } = {}) {
  const digits = currency === "KES" || amount >= 1000 ? 0 : 2;
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
    notation: opts.compact ? "compact" : "standard",
  }).format(amount);
}
