"use client";

import { useActionState, useState, useTransition } from "react";
import { removeAnthropicKey, saveAnthropicKey, startTopUp, type ActionResult } from "@/app/actions";
import { quietButton } from "./PushToggle";

type Props = {
  payer: "own" | "free" | "credits" | "none";
  keyHint: string | null;
  creditLabel: string;
  topUpLabel: string;
  lastScanCost: string | null;
  canPay: boolean;
  demo: boolean;
};

/** Sources page: whose Claude key reads your emails, and how to add credits or your own key. */
export function AccessCard({ payer, keyHint, creditLabel, topUpLabel, lastScanCost, canPay, demo }: Props) {
  const [keyState, saveKey, savingKey] = useActionState<ActionResult | null, FormData>(saveAnthropicKey, null);
  const [payResult, setPayResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [showKeyForm, setShowKeyForm] = useState(false);

  const status =
    payer === "own"
      ? { title: `Your Anthropic key ••••${keyHint}`, detail: "Scans use your own key, so Tally never charges you." }
      : payer === "free"
        ? { title: "Free", detail: demo ? "The demo inbox is read at no cost." : "Tally covers the cost of reading for this account." }
        : payer === "credits"
          ? { title: `${creditLabel} in credits`, detail: "Each scan takes off what Claude actually cost to read it." }
          : { title: "No credits", detail: "Top up or add your own Anthropic key to scan your inbox and bank statements with Claude." };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-display text-xl font-bold">
            {status.title}
            <span className={`h-2.5 w-2.5 rounded-full ${payer === "none" ? "bg-warn" : "bg-mint"}`} aria-hidden />
          </p>
          <p className="text-sm text-ink-2">{status.detail}</p>
          {lastScanCost && <p className="mt-1 text-xs text-ink-2">Last scan cost {lastScanCost}.</p>}
        </div>
        {payer !== "own" && payer !== "free" && !demo && (
          <button
            className="btn btn-primary"
            disabled={pending || !canPay}
            onClick={() =>
              start(async () => {
                setPayResult(null);
                // On success the action sends the browser to Paystack, so this only returns on an error.
                setPayResult(await startTopUp());
              })
            }
          >
            {pending ? "Opening Paystack..." : topUpLabel}
          </button>
        )}
        {payer === "own" && (
          <button className={quietButton} disabled={pending} onClick={() => start(() => removeAnthropicKey())}>
            Remove key
          </button>
        )}
      </div>
      {payResult && !payResult.ok && <p className="text-sm font-semibold text-warn">{payResult.message}</p>}
      {!canPay && payer !== "own" && payer !== "free" && !demo && (
        <p className="text-xs text-ink-2">Card and M-Pesa payments are not switched on yet. You can still use your own key.</p>
      )}

      {payer !== "own" && !demo && (
        <div className="rounded-xl border-2 border-line">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold"
            aria-expanded={showKeyForm}
            onClick={() => setShowKeyForm(!showKeyForm)}
          >
            <span>Use your own Anthropic key instead</span>
            <span className={`text-ink-2 transition ${showKeyForm ? "rotate-180" : ""}`} aria-hidden>
              ▾
            </span>
          </button>
          {showKeyForm && (
            <form action={saveKey} className="space-y-2 border-t-2 border-line px-4 py-3">
              <p className="text-xs text-ink-2">
                Create a key at console.anthropic.com. Anthropic bills you directly for what your scans use, and Tally charges nothing.
                The key is stored encrypted and never shown again.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className="input flex-1"
                  name="apiKey"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="sk-ant-..."
                  required
                  aria-label="Anthropic API key"
                />
                <button className="btn btn-primary" disabled={savingKey}>
                  {savingKey ? "Checking..." : "Save key"}
                </button>
              </div>
              {keyState && <p className={`text-sm font-semibold ${keyState.ok ? "text-ink" : "text-warn"}`}>{keyState.message}</p>}
            </form>
          )}
        </div>
      )}
    </div>
  );
}
