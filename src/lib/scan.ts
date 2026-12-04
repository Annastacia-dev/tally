import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { fixtureEmails } from "@/fixtures/emails";
import { prisma } from "./db";
import { charge, claudeFor } from "./access";
import { EMAIL_MODEL, hasClaude, type EmailInput } from "./extract";
import { accessToken, fetchEmail, listBillingMessageIds } from "./gmail";
import { alreadyRead, readEmails, rebuildSubscriptions } from "./pipeline";
import { pushToUser } from "./push";
import { appUrl } from "./reminders";

// Inbox scans run in the background. Starting one saves the ids of the
// matching emails on the Scan; then each request reads them a batch at a time
// for a few minutes and hands what is left to a fresh request, so a scan of
// any size finishes even after the page is closed. Demo accounts read the
// built-in sample inbox the same way.

const BATCH = Number(process.env.SCAN_BATCH || 40);
// Reading time per request, inside the 300 s limit.
const BUDGET_MS = Number(process.env.SCAN_BUDGET_SECONDS || 210) * 1000;
const LOCK_MS = 290_000;

const INBOX_KINDS = ["gmail", "fixtures"];

/** Start an inbox scan, or return the one already running for this user. */
export async function startScan(user: { id: string; isDemo: boolean }) {
  const running = await prisma.scan.findFirst({
    where: { userId: user.id, kind: { in: INBOX_KINDS }, status: "running" },
    orderBy: { startedAt: "desc" },
  });
  if (running) {
    continueScan(running.id);
    return running;
  }
  const seen = await alreadyRead(user.id);
  let ids: string[];
  if (user.isDemo) {
    ids = fixtureEmails().map((e) => e.id).filter((id) => !seen.has(id));
  } else {
    const months = Number(process.env.SCAN_MONTHS || 18);
    const max = Number(process.env.SCAN_MAX_EMAILS || 2000);
    ({ ids } = await listBillingMessageIds(user.id, months, max, seen));
  }
  const scan = await prisma.scan.create({
    data: {
      userId: user.id,
      kind: user.isDemo ? "fixtures" : "gmail",
      model: EMAIL_MODEL,
      found: ids.length,
      pending: ids,
      ...(ids.length === 0 && { status: "done", finishedAt: new Date() }),
    },
  });
  if (ids.length) continueScan(scan.id);
  return scan;
}

/** How to load one email of this scan: from Gmail, or from the sample inbox. */
async function loaderFor(scan: { kind: string; userId: string; startedAt: Date }): Promise<(id: string) => Promise<EmailInput>> {
  if (scan.kind === "fixtures") {
    const emails = new Map(fixtureEmails(scan.startedAt).map((e) => [e.id, e]));
    return async (id) => {
      const e = emails.get(id);
      if (!e) throw new Error(`Sample email ${id} not found`);
      return e;
    };
  }
  const token = await accessToken(scan.userId);
  return (id) => fetchEmail(token, id);
}

/**
 * Read emails for this scan until the time budget runs out. Returns "more"
 * if emails are left, "done" when finished and "busy" if another request
 * holds the scan.
 */
export async function runScanBatch(scanId: string): Promise<"more" | "done" | "busy"> {
  const now = new Date();
  const claimed = await prisma.scan.updateMany({
    where: { id: scanId, status: "running", OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { lockedUntil: new Date(now.getTime() + LOCK_MS) },
  });
  if (claimed.count === 0) return "busy";
  const scan = await prisma.scan.findUniqueOrThrow({ where: { id: scanId } });

  try {
    const load = await loaderFor(scan);
    const started = Date.now();
    let pending = scan.pending;
    while (pending.length > 0 && Date.now() - started < BUDGET_MS) {
      // Checked before every batch: credits can run out, or a key be added, mid-scan.
      const access = await claudeFor(scan.userId);
      if (access.payer === "none" && hasClaude()) throw new Error(`Stopped: ${access.reason} Emails already read are kept.`);
      const payer = access.payer === "none" ? null : access.payer;
      const claude = access.payer === "none" ? null : access.client;
      if (payer && payer !== scan.payer) await prisma.scan.update({ where: { id: scanId }, data: { payer } });

      const batch = pending.slice(0, BATCH);
      const done = scan.processed + (scan.pending.length - pending.length);
      // Charge credits as tokens are used, so a batch that fails part way is still paid for.
      let billed = { inputTokens: 0, outputTokens: 0 };
      const res = await readEmails(scan.userId, batch, load, claude, async (n, tokens) => {
        const delta = { inputTokens: tokens.inputTokens - billed.inputTokens, outputTokens: tokens.outputTokens - billed.outputTokens };
        billed = { ...tokens };
        const kes = payer ? await charge(scan.userId, payer, delta, EMAIL_MODEL) : 0;
        await prisma.scan.update({ where: { id: scanId }, data: { processed: done + n, ...(kes && { costKes: { increment: kes } }) } });
      });
      pending = pending.slice(batch.length);
      await prisma.scan.update({
        where: { id: scanId },
        data: {
          pending,
          processed: done + batch.length,
          newCharges: { increment: res.newCharges },
          purchases: { increment: res.purchases },
          skipped: { increment: res.skipped },
          inputTokens: { increment: res.inputTokens },
          outputTokens: { increment: res.outputTokens },
        },
      });
    }

    if (pending.length > 0) {
      await prisma.scan.update({ where: { id: scanId }, data: { lockedUntil: null } });
      return "more";
    }
    await rebuildSubscriptions(scan.userId);
    const finished = await prisma.scan.update({
      where: { id: scanId },
      data: { status: "done", finishedAt: new Date(), lockedUntil: null },
    });
    await notifyDone(finished);
    return "done";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.scan.update({ where: { id: scanId }, data: { status: "failed", error: message, finishedAt: new Date(), lockedUntil: null } });
    await rebuildSubscriptions(scan.userId);
    return "done";
  }
}

/** Tell the user's devices a long scan has finished, since they may have left the page. */
async function notifyDone(scan: { userId: string; found: number; newCharges: number; purchases: number }) {
  if (scan.found < BATCH) return;
  const parts = [`${scan.newCharges} new charge${scan.newCharges === 1 ? "" : "s"}`];
  if (scan.purchases) parts.push(`${scan.purchases} purchase${scan.purchases === 1 ? "" : "s"}`);
  await pushToUser(scan.userId, {
    title: "Inbox scan finished",
    body: `Read ${scan.found} emails and found ${parts.join(" and ")}.`,
    url: "/review",
    tag: "tally-scan",
  }).catch(() => 0);
}

/** Signature that lets the continue endpoint trust a scan id sent by this app. */
export function scanToken(scanId: string) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`scan:${scanId}`).digest("hex");
}

export function validScanToken(scanId: string, token: string) {
  const want = Buffer.from(scanToken(scanId));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * After the current response, read a batch of this scan; if emails are left,
 * start a fresh request for the next batch so no request hits its time limit.
 */
export function continueScan(scanId: string) {
  after(async () => {
    if ((await runScanBatch(scanId)) !== "more") return;
    await fetch(`${appUrl()}/api/scan/continue`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${scanToken(scanId)}` },
      body: JSON.stringify({ scanId }),
      signal: AbortSignal.timeout(15_000),
    }).catch((err) => console.error("could not continue scan", scanId, err));
  });
}

/** Pick up scans whose request died part way (its lock ran out). */
export async function resumeStalledScans(userId?: string) {
  const stalled = await prisma.scan.findMany({
    where: { kind: { in: INBOX_KINDS }, status: "running", ...(userId && { userId }), OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] },
    select: { id: true },
  });
  stalled.forEach((s) => continueScan(s.id));
  return stalled.length;
}
