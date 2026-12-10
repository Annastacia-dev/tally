// Statement rows that move money rather than spend it: to the user's own
// accounts, to a person, or to pay off a loan. Counting them would count the
// same money twice, once when it leaves the bank and again when it is spent
// from M-Pesa. They stay stored and are left out when reading, so the rules can
// improve without a new upload.

export type StatementRow = {
  source: string;
  merchant: string;
  snippet: string | null;
  edited: boolean; // the user changed it or said to count it, so their word wins
};

const PHONE = /(?<!\d)(?:\+?254|0)[17]\d{8}(?!\d)/;
// Paybills run by banks. "Lipa na KCB" and the like also take shop payments.
const BANK_PAYBILL = /\b(bank|equity|kcb|ncba|absa|stanbic|dtb)\b/i;

const words = (s: string) => s.toLowerCase().match(/[a-z]+/g) ?? [];

/** Every part of the user's name, at least two, appears in the payee. */
function isOwnName(payee: string, ownName: string | null | undefined) {
  const own = words(ownName ?? "").filter((w) => w.length > 1);
  const there = new Set(words(payee));
  return own.length >= 2 && own.every((w) => there.has(w));
}

export function isTransfer(p: StatementRow, ownName?: string | null): boolean {
  if (p.edited) return false;
  const text = (p.snippet ?? "").trim();

  if (p.source === "bank") {
    if (isOwnName(p.merchant, ownName) || /\bpersonal transf/i.test(text)) return true;
    // "254700000000/MPESA Payment to 254700000000". Paybills and tills are shops.
    if (/\bm-?pesa\b/i.test(text) && PHONE.test(text) && !/\b(pay ?bill|till|buy ?goods)\b/i.test(text)) return true;
    // "00100000000000/": sent to an account, with no reason given.
    if (/^\d{10,}\/?$/.test(text)) return true;
    return /\bloan (re)?payment\b|\bdebit from payoff source\b/i.test(`${p.merchant} ${text}`);
  }

  if (p.source === "mpesa") {
    // A full account number is a deposit to that account. Shop tills on a bank's paybill are shorter.
    const m = text.match(/^Pay ?Bill(?: Online)? to \d+ - (.+?) Acc\. ?(.+)$/i);
    return Boolean(m && BANK_PAYBILL.test(m[1]) && m[2].replace(/\D/g, "").length >= 10);
  }
  return false;
}
