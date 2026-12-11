import { redirect } from "next/navigation";
import { requireUser } from "@/auth";
import { AccessCard } from "@/components/AccessCard";
import { RemindersCard } from "@/components/RemindersCard";
import { StatementUpload, ScanButton } from "@/components/SourceActions";
import { UploadHistory } from "@/components/UploadHistory";
import { fmtDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { costUsd, EMAIL_MODEL, hasClaude, MODEL } from "@/lib/extract";
import { claudeFor, TOP_UP_KES } from "@/lib/access";
import { hasPaystack } from "@/lib/paystack";
import { pushPublicKey } from "@/lib/push";
import { resumeStalledScans } from "@/lib/scan";
import { resetData } from "../../actions";

export const maxDuration = 300;

/** Credits are small amounts, so always show the cents. */
const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PAYMENT_NOTE: Record<string, { ok: boolean; text: string }> = {
  success: { ok: true, text: "Payment received. Your credits have been added." },
  pending: { ok: true, text: "Payment is still processing. Your credits will appear as soon as Paystack confirms it." },
  failed: { ok: false, text: "The payment did not go through, so no credits were added." },
  unknown: { ok: false, text: "We could not find that payment. If you were charged, contact us with the Paystack receipt." },
};

export default async function Sources({ searchParams }: PageProps<"/sources">) {
  const user = await requireUser();
  if (!user) redirect("/");
  // Google Drive picker for statements: needs the OAuth client id and a browser API key.
  const drive =
    process.env.AUTH_GOOGLE_ID && process.env.GOOGLE_PICKER_API_KEY
      ? { clientId: process.env.AUTH_GOOGLE_ID, apiKey: process.env.GOOGLE_PICKER_API_KEY }
      : null;
  const paymentParam = (await searchParams).payment;
  const paymentNote = typeof paymentParam === "string" ? PAYMENT_NOTE[paymentParam] : undefined;
  const access = await claudeFor(user);
  const [lastEmail, uploads, google] = await Promise.all([
    prisma.scan.findFirst({ where: { userId: user.id, kind: { in: ["gmail", "fixtures"] } }, orderBy: { startedAt: "desc" } }),
    prisma.scan.findMany({
      where: { userId: user.id, kind: { in: ["mpesa", "bank"] }, status: "done" },
      orderBy: { startedAt: "desc" },
      select: { id: true, kind: true, fileName: true, startedAt: true, finishedAt: true },
      take: 50,
    }),
    prisma.account.findFirst({ where: { userId: user.id, provider: "google" } }),
  ]);
  const running = lastEmail?.status === "running" ? lastEmail : null;
  // If the request reading this scan died, start it again.
  if (running) await resumeStalledScans(user.id);
  const lastFinds =
    lastEmail?.status === "done" && lastEmail.newCharges + lastEmail.purchases > 0
      ? ` · found ${lastEmail.newCharges} new charge${lastEmail.newCharges === 1 ? "" : "s"}${lastEmail.purchases ? ` and ${lastEmail.purchases} purchase${lastEmail.purchases === 1 ? "" : "s"}` : ""}`
      : "";
  const lastTokens = lastEmail ? lastEmail.inputTokens + lastEmail.outputTokens : 0;
  const lastCost = lastEmail ? costUsd(lastEmail, lastEmail.model ?? MODEL) : null;
  const lastScanCost = lastTokens
    ? ` · used ${lastTokens.toLocaleString()} tokens${lastCost !== null ? `, about US$${lastCost.toFixed(2)}` : ""}`
    : "";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Sources</h1>
        <p className="text-ink-2">Where Tally looks for your subscriptions.</p>
      </div>

      {paymentNote && (
        <p className={`rounded-2xl border-2 border-edge px-4 py-3 text-sm font-semibold ${paymentNote.ok ? "bg-mint/20" : "bg-warn/15"}`} role="status">
          {paymentNote.text}
        </p>
      )}

      {hasClaude() || user.anthropicKeyEnc ? (
        <section className="card p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lime/40 text-2xl" aria-hidden>✨</span>
            <div className="min-w-0 flex-1">
              <h2 className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-2">Reading with Claude</h2>
              <AccessCard
                payer={access.payer}
                keyHint={user.anthropicKeyHint}
                creditLabel={kes(Math.max(0, user.creditKes))}
                topUpLabel={`Top up KES ${TOP_UP_KES}`}
                lastScanCost={lastEmail && lastEmail.costKes > 0 ? kes(lastEmail.costKes) : null}
                canPay={hasPaystack()}
                demo={user.isDemo}
              />
            </div>
          </div>
        </section>
      ) : null}

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-2xl" aria-hidden>📧</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold">{user.isDemo ? "Sample inbox" : "Gmail"}</h2>
            <p className="text-sm text-ink-2">
              {user.isDemo
                ? "Demo mode reads a built-in set of receipts, renewal notices and a few junk emails."
                : google
                  ? `Connected as ${user.email}. We search the last 18 months for receipts, invoices and renewal emails.`
                  : "Sign in with Google to connect your inbox."}
            </p>
            <p className="mt-1 text-xs text-ink-2">
              Extraction: {hasClaude() ? `Claude (${EMAIL_MODEL})` : "built-in rules (set ANTHROPIC_API_KEY to use Claude)"}
              {lastEmail && ` · last scan ${fmtDate(lastEmail.startedAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, ${lastEmail.status}`}
              {lastFinds}
              {lastScanCost}
            </p>
            {lastEmail?.status === "failed" && lastEmail.error && (
              <p className="mt-1 text-xs font-semibold text-warn">{lastEmail.error.slice(0, 200)}</p>
            )}
            <div className="mt-4">
              <ScanButton
                label={lastEmail ? "Scan again" : user.isDemo ? "Scan sample inbox" : "Scan my inbox"}
                running={running && { processed: running.processed, found: running.found }}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint/20 text-2xl" aria-hidden>📱</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold">M-Pesa statement</h2>
            <p className="text-sm text-ink-2">
              Many subscriptions are paid by paybill or till and have no email receipt. Open the M-PESA app, go to{" "}
              <b>Statements</b> and request a full statement, then upload the PDF. We look for payments you make on a regular
              schedule. M-Pesa locks the PDF with a password, which Safaricom sends you by SMS: enter it with the file.
            </p>
            <p className="mt-1 text-xs text-ink-2">Read on our server. Nothing is sent to Claude.</p>
            <div className="mt-4">
              <StatementUpload demo={user.isDemo} kind="mpesa" drive={drive} />
              <UploadHistory uploads={uploads.filter((u) => u.kind === "mpesa")} />
            </div>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-pink/20 text-2xl" aria-hidden>🏦</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold">Bank or card statement</h2>
            <p className="text-sm text-ink-2">
              Catches subscriptions paid by card or debit order. Download a statement covering at least three months from your
              bank&apos;s app or website and upload the PDF, with its password if it has one.
            </p>
            <p className="mt-1 text-xs text-ink-2">
              {hasClaude()
                ? "Bank layouts vary, so the statement text is sent to Claude, which lists the payments out."
                : "Read with built-in rules (set ANTHROPIC_API_KEY to use Claude for any bank layout)."}
            </p>
            <div className="mt-4">
              <StatementUpload demo={user.isDemo} kind="bank" drive={drive} />
              <UploadHistory uploads={uploads.filter((u) => u.kind === "bank")} />
            </div>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sun/25 text-2xl" aria-hidden>⏰</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold">Reminders</h2>
            <p className="mb-4 text-sm text-ink-2">A heads-up before you are charged, so you can cancel what you no longer use.</p>
            <RemindersCard
              email={user.email}
              remindersOn={user.remindersOn}
              days={user.remindDaysBefore}
              publicKey={pushPublicKey()}
              demo={user.isDemo}
            />
          </div>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-ink-2">
        <span>Coming later: a forwarding address, so you can forward receipts without connecting Gmail.</span>
        <form action={resetData}>
          <button className="font-semibold text-warn hover:underline">Clear my data</button>
        </form>
      </section>
    </div>
  );
}
