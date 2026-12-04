"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { DrivePicker } from "./DrivePicker";
import { scanInbox, uploadStatement, type ActionResult } from "@/app/actions";

function Result({ r }: { r: ActionResult | null }) {
  if (!r) return null;
  return <p className={`mt-3 rounded-2xl px-3 py-2 text-sm ${r.ok ? "bg-mint/15" : "bg-warn/15"}`}>{r.ok ? "🎉 " : "⚠️ "}{r.message}</p>;
}

type Running = { processed: number; found: number } | null;

export function ScanButton({ label, running }: { label: string; running: Running }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  if (running) return <ScanProgress running={running} />;
  return (
    <div>
      <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => setResult(await scanInbox()))}>
        {pending ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            Reading your receipts...
          </>
        ) : (
          label
        )}
      </button>
      <Result r={result} />
    </div>
  );
}

/** A background scan in progress. Refreshes the page every few seconds until it is done. */
function ScanProgress({ running }: { running: NonNullable<Running> }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [router]);
  const pct = running.found ? Math.min(100, Math.round((running.processed / running.found) * 100)) : 0;
  return (
    <div className="max-w-md" role="status" aria-live="polite">
      <div className="flex items-baseline justify-between text-sm font-semibold">
        <span className="flex items-center gap-2">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
          Reading your receipts
        </span>
        <span className="tabular-nums text-ink-2">
          {running.processed.toLocaleString()} of {running.found.toLocaleString()}
        </span>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full border-2 border-edge bg-surface-2">
        <div className="h-full bg-accent transition-all duration-700" style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <p className="mt-2 text-xs text-ink-2">This runs in the background. You can leave the page; new finds show up as they are read.</p>
    </div>
  );
}

type Drive = { clientId: string; apiKey: string } | null;

export function StatementUpload({ demo, kind, drive }: { demo: boolean; kind: "mpesa" | "bank"; drive: Drive }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(uploadStatement, null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [fromDrive, setFromDrive] = useState<string | null>(null);
  const [hasFile, setHasFile] = useState(false);
  const [password, setPassword] = useState("");
  // M-Pesa statements are always locked, so the password is required for them;
  // other PDFs only once Tally has found the file is locked.
  const needsPassword = kind === "mpesa" || Boolean(state?.needsPassword);
  const ready = hasFile && (!needsPassword || password.trim() !== "");
  // A PDF picked in Google Drive goes into the same file field as one chosen from this device.
  const useDriveFile = (file: File) => {
    const dt = new DataTransfer();
    dt.items.add(file);
    if (fileInput.current) fileInput.current.files = dt.files;
    setFromDrive(file.name);
    setHasFile(true);
  };
  return (
    <div>
      <form
        action={action}
        className="space-y-3"
        onSubmit={(e) => {
          // Once the page is ready, submit by hand so a failed upload (say, a
          // missing password) keeps the chosen file. Before that, the action
          // above still posts the form, so the password never goes in a URL.
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          startTransition(() => action(form));
        }}
      >
        <input type="hidden" name="kind" value={kind} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex flex-1 cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-line px-4 py-3 text-sm text-ink-2 hover:border-accent">
            <span className="text-xl" aria-hidden>📄</span>
            <input
              ref={fileInput}
              type="file"
              name="statement"
              accept="application/pdf"
              className="w-full text-sm file:hidden"
              onChange={(e) => {
                setFromDrive(null);
                setHasFile(Boolean(e.currentTarget.files?.length));
              }}
            />
          </label>
          <button
            className="btn btn-primary"
            disabled={pending || !ready}
            title={!hasFile ? "Choose a PDF first" : !ready ? "Enter the PDF password first" : undefined}
          >
            {pending ? "Reading..." : kind === "mpesa" ? "Upload M-Pesa statement" : "Upload bank statement"}
          </button>
        </div>
        {drive && !demo && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="text-ink-2">or</span>
            <DrivePicker clientId={drive.clientId} apiKey={drive.apiKey} onFile={useDriveFile} />
            {fromDrive && <span className="text-xs font-semibold text-ink">Picked {fromDrive}. {needsPassword ? "Add the password, then upload." : "Add the password if it has one, then upload."}</span>}
          </p>
        )}
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className={`font-semibold ${state?.needsPassword ? "text-warn" : "text-ink-2"}`}>PDF password</span>
          <input
            type="password"
            name="password"
            autoComplete="off"
            required={needsPassword}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`input max-w-56 py-1.5 ${state?.needsPassword ? "border-warn" : ""}`}
            placeholder={kind === "mpesa" ? "From the Safaricom SMS" : "If the PDF has one"}
          />
          <span className="text-xs text-ink-2">Only used to open the file. Never saved.</span>
        </label>
      </form>
      {demo && (
        <form action={action} className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="sample" value={kind} />
          <span className="text-ink-2">or</span>
          <button className="font-semibold text-accent underline-offset-2 hover:underline" disabled={pending}>
            try a sample {kind === "mpesa" ? "M-Pesa" : "bank"} statement
          </button>
        </form>
      )}
      <Result r={state} />
    </div>
  );
}
