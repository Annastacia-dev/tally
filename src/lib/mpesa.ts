import type { Cycle } from "./cycles";
import { detectRecurring } from "./recurring";
import { displayName, serviceKey } from "./services";

// Parses the text of a Safaricom M-Pesa full statement and finds recurring
// payments: the same paybill or till, similar amounts, regular gaps.

export type MpesaTxn = {
  receipt: string;
  at: Date;
  details: string;
  status: string;
  paidIn: number;
  withdrawn: number;
};

export type Counterparty = {
  kind: "paybill" | "till";
  number: string;
  name: string;
  account: string | null;
};

export type RecurringPayment = {
  counterparty: Counterparty;
  serviceName: string;
  serviceKey: string;
  cycle: Cycle;
  txns: MpesaTxn[];
  confidence: number;
};

const num = (s: string) => Math.abs(Number(s.replace(/,/g, "")));

// Older statements print Paid In, Withdrawn and Balance on every row. Newer
// ones leave the empty column out, so a row has a signed amount and the
// balance: negative is money out, positive is money in.
const ROW =
  /\b([A-Z0-9]{10})\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})\s+(.+?)\s+(Completed|Failed|Reversed|Cancelled)\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})(?:\s+(-?[\d,]+\.\d{2}))?/g;

export function parseStatementText(text: string): MpesaTxn[] {
  const flat = text.replace(/\s+/g, " ");
  const out: MpesaTxn[] = [];
  for (const m of flat.matchAll(ROW)) {
    out.push({
      receipt: m[1],
      // M-Pesa times are East Africa Time (UTC+3).
      at: new Date(`${m[2]}T${m[3]}+03:00`),
      details: m[4].trim(),
      status: m[5],
      ...(m[8] !== undefined
        ? { paidIn: num(m[6]), withdrawn: num(m[7]) }
        : m[6].startsWith("-")
          ? { paidIn: 0, withdrawn: num(m[6]) }
          : { paidIn: num(m[6]), withdrawn: 0 }),
    });
  }
  return out;
}

export function counterpartyOf(details: string): Counterparty | null {
  // The account can contain spaces ("Acc. 0010 5877 7861 50"), so it runs to the end.
  const paybill = details.match(/Pay ?Bill(?: Online)? to (\d{4,7}) - (.+?)(?: Acc\. ?(.+))?$/i);
  if (paybill) return { kind: "paybill", number: paybill[1], name: paybill[2].trim(), account: paybill[3] ?? null };
  const till = details.match(/(?:Merchant Payment|Buy Goods)(?: Online)? to (\d{4,8}) - (.+)$/i);
  if (till) return { kind: "till", number: till[1], name: till[2].trim(), account: null };
  return null;
}

export function findRecurring(txns: MpesaTxn[]): RecurringPayment[] {
  const completed = txns.filter((t) => t.status === "Completed");
  const groups = detectRecurring(completed, {
    key: (t) => {
      const cp = counterpartyOf(t.details);
      return cp ? `${cp.kind}:${cp.number}:${cp.account ?? ""}` : null;
    },
    amount: (t) => t.withdrawn,
    at: (t) => t.at,
  });
  return groups.map((g) => {
    const cp = counterpartyOf(g.items[0].details)!;
    return {
      counterparty: cp,
      serviceName: displayName(cp.name),
      serviceKey: serviceKey(cp.name),
      cycle: g.cycle,
      txns: g.items,
      confidence: g.confidence,
    };
  });
}

/** Thrown when a statement PDF is locked and the password is missing or wrong. */
export class PdfPasswordError extends Error {
  constructor(readonly reason: "missing" | "wrong") {
    super(
      reason === "missing"
        ? "This PDF is locked with a password. Enter the password and upload again. For M-Pesa statements, Safaricom sends the password by SMS."
        : "That password did not open the PDF. Check it and try again.",
    );
  }
}

/**
 * Text of a statement PDF. The password, if any, is only used to open the
 * file here and is never stored. Throws a readable error for locked or
 * scanned files.
 */
export async function pdfToText(data: Uint8Array, password?: string): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  let text: string;
  try {
    // pdf.js takes over the buffer it is given, so pass a copy and leave the caller's intact.
    const pdf = await getDocumentProxy(data.slice(), password ? { password } : {});
    ({ text } = await extractText(pdf, { mergePages: true }));
  } catch (err) {
    if (err instanceof Error && /password/i.test(`${err.name} ${err.message}`)) {
      // pdf.js: code 1 means a password is needed, 2 means the one given is wrong.
      const code = (err as { code?: number }).code;
      throw new PdfPasswordError(password && code !== 1 ? "wrong" : "missing");
    }
    throw new Error("Could not read this file. Is it a PDF statement?");
  }
  if (text.replace(/\s/g, "").length < 50) {
    throw new Error("This PDF has no readable text (it may be a scan or photo). Download the statement as a PDF from your bank or the M-PESA app instead.");
  }
  return text;
}
