"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, signIn, signOut } from "@/auth";
import { addCycle, type Cycle } from "@/lib/cycles";
import { withBase } from "@/lib/base-path";
import { isoDay } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { PdfPasswordError } from "@/lib/mpesa";
import { ingestStatement } from "@/lib/pipeline";
import { startScan } from "@/lib/scan";
import { claudeFor, TOP_UP_KES } from "@/lib/access";
import { EMAIL_MODEL, hasClaude } from "@/lib/extract";
import { hasPaystack, startPayment } from "@/lib/paystack";
import { seal } from "@/lib/secret-box";
import { isDeviceInput, pushToUser, removeDevice, saveDevice } from "@/lib/push";
import { appUrl, runReminders, sendTestEmail } from "@/lib/reminders";
import { displayName, PURCHASE_CATEGORIES, serviceKey, serviceMeta } from "@/lib/services";

export type ActionResult = { ok: boolean; message: string; needsPassword?: boolean };

async function me() {
  const user = await requireUser();
  if (!user) redirect("/");
  return user;
}

function refresh() {
  revalidatePath("/dashboard");
  revalidatePath("/review");
  revalidatePath("/sources");
}

export async function signInGoogle() {
  await signIn("google", { redirectTo: withBase("/sources") });
}

export async function signInDemo() {
  await signIn("demo", { redirectTo: withBase("/sources") });
}

export async function signOutAction() {
  await signOut({ redirectTo: withBase("/") });
}

export async function scanInbox(): Promise<ActionResult> {
  const user = await me();
  const access = await claudeFor(user);
  if (access.payer === "none" && hasClaude()) return { ok: false, message: access.reason };
  // Emails are read in the background; the Sources page shows progress.
  try {
    const scan = await startScan(user);
    refresh();
    return scan.found
      ? { ok: true, message: `Reading ${scan.found} emails in the background. You can leave this page; Tally keeps going.` }
      : { ok: true, message: "No new billing emails since your last scan." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function uploadStatement(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await me();
  const kind = form.get("kind") === "bank" ? "bank" : "mpesa";
  try {
    let bytes: Uint8Array;
    let fileName: string;
    const sample = form.get("sample");
    if (sample === "mpesa") {
      const { sampleStatementPdf } = await import("@/fixtures/mpesa-statement");
      bytes = new Uint8Array(await sampleStatementPdf());
      fileName = "Sample M-Pesa statement";
    } else if (sample === "bank") {
      const { sampleBankStatementPdf } = await import("@/fixtures/bank-statement");
      bytes = new Uint8Array(await sampleBankStatementPdf());
      fileName = "Sample bank statement";
    } else {
      const file = form.get("statement");
      if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF first." };
      bytes = new Uint8Array(await file.arrayBuffer());
      // Only the name is kept, for the upload history. The PDF itself is not stored.
      fileName = file.name.slice(0, 200) || "Statement.pdf";
    }
    const password = String(form.get("password") ?? "").trim() || undefined;
    const res = await ingestStatement(user.id, bytes, kind, password);
    await prisma.scan.create({ data: { userId: user.id, kind: res.kind, fileName, status: "done", finishedAt: new Date() } });
    refresh();
    const what = res.kind === "mpesa" ? "M-Pesa statement" : "bank statement";
    return {
      ok: true,
      message: `Read your ${what}: ${res.transactions} payments out, ${res.recurring} recurring, ${res.purchases} new one-off purchases.`,
    };
  } catch (err) {
    if (err instanceof PdfPasswordError) return { ok: false, message: err.message, needsPassword: true };
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function setStatus(id: string, status: "confirmed" | "dismissed" | "detected") {
  const user = await me();
  await prisma.subscription.updateMany({ where: { id, userId: user.id }, data: { status } });
  refresh();
  revalidatePath(`/dashboard/subscriptions/${id}`);
}

/**
 * Mark a subscription cancelled, or undo it. A cancelled one leaves the
 * totals and reminders, and its payment history stays.
 */
export async function setCancelled(id: string, cancelled: boolean, form?: FormData) {
  const user = await me();
  // An optional day the user really cancelled, as YYYY-MM-DD. Empty, invalid,
  // today or later means now. A past day is stored at noon UTC, which falls on
  // that same day in Kenyan time.
  const now = new Date();
  const day = String(form?.get("cancelledOn") ?? "");
  let cancelledAt = now;
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day < isoDay(now)) {
    const d = new Date(`${day}T12:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2000) cancelledAt = d;
  }
  const trial = cancelled && form?.get("trial") === "on";
  await prisma.subscription.updateMany({
    where: { id, userId: user.id },
    data: cancelled ? { cancelledAt, trial } : { cancelledAt: null, trial: false },
  });
  refresh();
  revalidatePath(`/dashboard/subscriptions/${id}`);
}

const MAX_TAGS = 8;

/** Add a label of the user's own, such as Rent, to a subscription. */
export async function addTag(id: string, raw: string): Promise<ActionResult> {
  const user = await me();
  const tag = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  if (!tag) return { ok: false, message: "Type a tag first." };
  const sub = await prisma.subscription.findFirst({ where: { id, userId: user.id }, select: { tags: true } });
  if (!sub) return { ok: false, message: "That subscription is gone." };
  if (sub.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return { ok: true, message: "Already tagged." };
  if (sub.tags.length >= MAX_TAGS) return { ok: false, message: `Up to ${MAX_TAGS} tags per subscription.` };
  await prisma.subscription.update({ where: { id }, data: { tags: [...sub.tags, tag] } });
  refresh();
  revalidatePath(`/dashboard/subscriptions/${id}`);
  return { ok: true, message: `Tagged ${tag}.` };
}

export async function removeTag(id: string, tag: string) {
  const user = await me();
  const sub = await prisma.subscription.findFirst({ where: { id, userId: user.id }, select: { tags: true } });
  if (!sub) return;
  await prisma.subscription.update({ where: { id }, data: { tags: sub.tags.filter((t) => t !== tag) } });
  refresh();
  revalidatePath(`/dashboard/subscriptions/${id}`);
}

export async function confirmAll() {
  const user = await me();
  await prisma.subscription.updateMany({ where: { userId: user.id, status: "detected" }, data: { status: "confirmed" } });
  refresh();
}

function parseForm(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  const amount = Number(form.get("amount"));
  const currency = String(form.get("currency") ?? "KES").toUpperCase();
  const cycle = String(form.get("cycle") ?? "monthly") as Cycle;
  const next = String(form.get("nextRenewalAt") ?? "");
  return { name, amount, currency, cycle, nextRenewalAt: next ? new Date(`${next}T09:00:00+03:00`) : null };
}

export async function updateSubscription(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await me();
  const id = String(form.get("id"));
  const v = parseForm(form);
  if (!v.name || !(v.amount > 0)) return { ok: false, message: "Name and a positive amount are required." };
  await prisma.subscription.updateMany({
    where: { id, userId: user.id },
    data: { ...v, edited: true, status: "confirmed", possiblyCancelled: false },
  });
  refresh();
  revalidatePath(`/dashboard/subscriptions/${id}`);
  return { ok: true, message: "Saved" };
}

export async function addManual(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await me();
  const v = parseForm(form);
  if (!v.name || !(v.amount > 0)) return { ok: false, message: "Name and a positive amount are required." };
  const key = serviceKey(v.name);
  const meta = serviceMeta(key);
  const nextRenewalAt = v.nextRenewalAt ?? addCycle(new Date(), v.cycle);
  await prisma.subscription.upsert({
    where: { userId_key: { userId: user.id, key } },
    create: {
      userId: user.id,
      key,
      ...v,
      name: displayName(v.name),
      nextRenewalAt,
      manual: true,
      edited: true,
      status: "confirmed",
      sources: ["manual"],
      domain: meta.domain,
      category: meta.category,
    },
    update: { ...v, nextRenewalAt, edited: true, status: "confirmed" },
  });
  refresh();
  return { ok: true, message: `Added ${displayName(v.name)}` };
}

/** Save the user's own Anthropic key, after checking with Anthropic that it works. */
export async function saveAnthropicKey(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await me();
  if (user.isDemo) return { ok: false, message: "Sign in with Google to use your own key." };
  const apiKey = String(form.get("apiKey") ?? "").trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(apiKey)) return { ok: false, message: "That does not look like an Anthropic API key (it starts with sk-ant-)." };
  try {
    // A free call that fails if the key is wrong or cannot use the email model.
    await new Anthropic({ apiKey, maxRetries: 1 }).models.retrieve(EMAIL_MODEL);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return { ok: false, message: "Anthropic rejected that key. Check it and try again." };
    if (err instanceof Anthropic.PermissionDeniedError || err instanceof Anthropic.NotFoundError) {
      return { ok: false, message: `That key cannot use ${EMAIL_MODEL}, the model Tally reads emails with.` };
    }
    return { ok: false, message: "Could not reach Anthropic to check the key. Try again in a moment." };
  }
  await prisma.user.update({ where: { id: user.id }, data: { anthropicKeyEnc: seal(apiKey), anthropicKeyHint: apiKey.slice(-4) } });
  refresh();
  return { ok: true, message: "Saved. Scans now use your key and are never charged." };
}

export async function removeAnthropicKey() {
  const user = await me();
  await prisma.user.update({ where: { id: user.id }, data: { anthropicKeyEnc: null, anthropicKeyHint: null } });
  refresh();
}

/** Send the user to Paystack to buy credits. */
export async function startTopUp(): Promise<ActionResult> {
  const user = await me();
  if (user.isDemo || !user.email) return { ok: false, message: "Sign in with Google to buy credits." };
  if (!hasPaystack()) return { ok: false, message: "Payments are not set up yet (no PAYSTACK_SECRET_KEY)." };
  let url: string;
  try {
    url = await startPayment({ id: user.id, email: user.email }, TOP_UP_KES, `${appUrl()}/api/paystack/callback`);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
  redirect(url);
}

export async function updatePurchase(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await me();
  const id = String(form.get("id"));
  const merchant = String(form.get("merchant") ?? "").trim();
  const amount = Number(form.get("amount"));
  const currency = String(form.get("currency") ?? "KES").toUpperCase();
  const category = String(form.get("category") ?? "");
  const day = String(form.get("at") ?? "");
  const item = String(form.get("item") ?? "").trim();
  if (!merchant || !(amount > 0)) return { ok: false, message: "A merchant and a positive amount are required." };
  if (!(PURCHASE_CATEGORIES as readonly string[]).includes(category)) return { ok: false, message: "Pick a category." };
  const at = day ? new Date(`${day}T12:00:00+03:00`) : null;
  if (at && isNaN(at.getTime())) return { ok: false, message: "That date looks wrong." };
  await prisma.purchase.updateMany({
    where: { id, userId: user.id },
    data: {
      merchant: displayName(merchant),
      merchantKey: serviceKey(merchant),
      item: item || null,
      amount,
      currency,
      category,
      ...(at && { at }),
      edited: true,
    },
  });
  refresh();
  return { ok: true, message: "Saved" };
}

/** Removing a purchase only hides it, so a later scan does not bring it back. */
export async function setPurchaseHidden(id: string, hidden: boolean) {
  const user = await me();
  await prisma.purchase.updateMany({ where: { id, userId: user.id }, data: { hidden } });
  refresh();
}

/** Count a payment Tally took for a transfer. Marked as edited, so it stays counted. */
export async function countPurchase(id: string) {
  const user = await me();
  await prisma.purchase.updateMany({ where: { id, userId: user.id }, data: { edited: true } });
  refresh();
}

export async function updateSettings(form: FormData) {
  const user = await me();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      remindDaysBefore: Math.max(0, Math.min(30, Number(form.get("remindDaysBefore") ?? 3))),
      remindersOn: form.get("remindersOn") === "on",
    },
  });
  refresh();
}

export async function sendTestReminder(): Promise<ActionResult> {
  const user = await me();
  if (user.isDemo || !user.email) return { ok: false, message: "Sign in with Google to send a test email." };
  try {
    const res = await sendTestEmail({ email: user.email, name: user.name });
    return {
      ok: true,
      message: res.dryRun ? "No BREVO_API_KEY set, so the test email was only logged." : `Test email sent to ${user.email}.`,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function savePushDevice(device: unknown, userAgent?: string): Promise<ActionResult> {
  const user = await me();
  if (!isDeviceInput(device)) return { ok: false, message: "That push subscription looks wrong." };
  await saveDevice(user.id, device, userAgent);
  return { ok: true, message: "Notifications are on for this device." };
}

export async function removePushDevice(endpoint: string): Promise<ActionResult> {
  const user = await me();
  await removeDevice(user.id, String(endpoint));
  return { ok: true, message: "Notifications are off for this device." };
}

export async function sendTestPush(): Promise<ActionResult> {
  const user = await me();
  const reached = await pushToUser(user.id, {
    title: "Netflix renews in 3 days (test)",
    body: "KES 1,100 will be charged. This is a test notification from Tally.",
    url: "/dashboard",
    tag: "tally-test",
  });
  return reached
    ? { ok: true, message: `Test notification sent to ${reached} device${reached === 1 ? "" : "s"}.` }
    : { ok: false, message: "No device has notifications on yet." };
}

export async function sendRemindersNow(): Promise<ActionResult> {
  const user = await me();
  if (user.isDemo) return { ok: false, message: "Demo accounts never get emails. Sign in with Google to try reminders." };
  const sent = await runReminders(new Date(), user.id);
  return {
    ok: true,
    message: sent.length
      ? `${sent.length} reminder(s) ${sent.every((s) => s.dryRun) ? "logged (no BREVO_API_KEY, dry run)" : "sent"}${sent.some((s) => s.pushed) ? ", with notifications" : ""}.`
      : "Nothing renews inside your reminder window.",
  };
}

export async function resetData() {
  const user = await me();
  await prisma.charge.deleteMany({ where: { userId: user.id } });
  await prisma.purchase.deleteMany({ where: { userId: user.id } });
  await prisma.subscription.deleteMany({ where: { userId: user.id } });
  await prisma.scan.deleteMany({ where: { userId: user.id } });
  await prisma.readEmail.deleteMany({ where: { userId: user.id } });
  refresh();
}
