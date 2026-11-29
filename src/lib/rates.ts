import { prisma } from "./db";
import { ratesFromFeed, setRates } from "./money";

// Exchange rates, kept in the ExchangeRate table. The free ExchangeRate-API
// feed (open.er-api.com) refreshes the table every 12 hours; a row marked
// manual is a rate set by hand and the feed leaves it alone. Each server
// reads the table at most every 10 minutes.

const FEED = "https://open.er-api.com/v6/latest/KES";
const REFRESH_MS = 12 * 3600_000;
const READ_MS = 10 * 60_000;
const RETRY_MS = 5 * 60_000;

let readAt = 0;
let triedFeedAt = 0;
let info: { live: boolean; updatedAt: Date | null } = { live: false, updatedAt: null };

/** Fetch today's rates and store them, leaving manual rows as they are. */
async function refreshFromFeed() {
  triedFeedAt = Date.now();
  const res = await fetch(FEED, { cache: "no-store", signal: AbortSignal.timeout(4000) });
  const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
  if (json.result !== "success" || !json.rates?.USD) throw new Error("exchange rate feed returned no rates");
  const manual = new Set((await prisma.exchangeRate.findMany({ where: { manual: true }, select: { currency: true } })).map((r) => r.currency));
  const rows = Object.entries(ratesFromFeed(json.rates))
    .filter(([currency]) => !manual.has(currency))
    .map(([currency, kesPerUnit]) => ({ currency, kesPerUnit }));
  await prisma.$transaction([
    prisma.exchangeRate.deleteMany({ where: { manual: false } }),
    prisma.exchangeRate.createMany({ data: rows }),
  ]);
}

/**
 * Load the rates before converting. Safe to call on every request: it reads
 * the table every 10 minutes and goes to the feed only when the table is more
 * than 12 hours old. If the feed or the database fails, the rates already
 * held stay in use.
 */
export async function loadRates() {
  if (Date.now() - readAt < READ_MS) return;
  try {
    let rows = await prisma.exchangeRate.findMany();
    const newest = Math.max(0, ...rows.filter((r) => !r.manual).map((r) => r.updatedAt.getTime()));
    const stale = Date.now() - newest > REFRESH_MS;
    if (stale && process.env.FX_LIVE !== "off" && Date.now() - triedFeedAt > RETRY_MS) {
      try {
        await refreshFromFeed();
        rows = await prisma.exchangeRate.findMany();
      } catch (err) {
        console.error("[rates] feed failed, using stored rates", err);
      }
    }
    setRates(Object.fromEntries(rows.map((r) => [r.currency, r.kesPerUnit])));
    const fresh = Math.max(0, ...rows.filter((r) => !r.manual).map((r) => r.updatedAt.getTime()));
    info = { live: Date.now() - fresh <= REFRESH_MS * 2, updatedAt: fresh ? new Date(fresh) : null };
    readAt = Date.now();
  } catch (err) {
    console.error("[rates] could not read stored rates", err);
  }
}

/** Where the rates in use came from, for a footnote. */
export function ratesInfo() {
  return info;
}
