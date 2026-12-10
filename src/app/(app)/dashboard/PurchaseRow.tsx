"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { countPurchase, setPurchaseHidden, updatePurchase, type ActionResult } from "@/app/actions";
import { PURCHASE_CATEGORIES } from "@/lib/services";

export type PurchaseRowData = {
  id: string;
  subscriptionId: string | null; // set when Tally first took it for a subscription
  merchant: string;
  item: string | null;
  amount: number;
  currency: string;
  category: string;
  day: string; // yyyy-mm-dd in Nairobi time
  dayLabel: string;
  amountLabel: string;
  sourceLabel: string;
};

/**
 * One purchase in the list. Tap it to fix the details or remove it. One that
 * Tally first took for a subscription opens that page, where it can be undone.
 */
export function PurchaseRow({ p, logo }: { p: PurchaseRowData; logo: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const look = "flex w-full items-center gap-3 px-5 py-2.5 text-left transition hover:bg-surface-2";
  const content = (
    <>
      {logo}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{p.merchant}</p>
        <p className="truncate text-xs text-ink-2">
          {p.dayLabel}
          {p.item && ` · ${p.item}`} · {p.category} · {p.sourceLabel}
        </p>
      </div>
      <p className="shrink-0 font-display font-bold tabular-nums">{p.amountLabel}</p>
    </>
  );
  if (p.subscriptionId)
    return (
      <li>
        <Link href={`/dashboard/subscriptions/${p.subscriptionId}`} className={look}>
          {content}
        </Link>
      </li>
    );
  return (
    <li>
      <button type="button" onClick={() => setOpen(true)} className={look}>
        {content}
      </button>
      {open && <PurchaseDialog p={p} onClose={() => setOpen(false)} />}
    </li>
  );
}

function PurchaseDialog({ p, onClose }: { p: PurchaseRowData; onClose: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(updatePurchase, null);
  const [removing, startRemove] = useTransition();
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose}>
      <div className="card w-full max-w-lg p-5" role="dialog" aria-label={`Edit ${p.merchant}`} onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-4 font-display text-lg font-bold">Edit purchase</h3>
        <form action={action} className="grid grid-cols-2 gap-3">
          <input type="hidden" name="id" value={p.id} />
          <label className="col-span-2">
            <span className="mb-1 block text-xs font-semibold text-ink-2">Merchant</span>
            <input className="input" name="merchant" defaultValue={p.merchant} required />
          </label>
          <label className="col-span-2">
            <span className="mb-1 block text-xs font-semibold text-ink-2">What it was (optional)</span>
            <input className="input" name="item" defaultValue={p.item ?? ""} placeholder="e.g. Wireless earbuds" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold text-ink-2">Amount</span>
            <input className="input" name="amount" type="number" step="0.01" min="0" defaultValue={p.amount} required />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold text-ink-2">Currency</span>
            <select className="input" name="currency" defaultValue={p.currency}>
              {[...new Set([p.currency, "KES", "USD", "EUR", "GBP", "ZAR"])].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold text-ink-2">Category</span>
            <select className="input" name="category" defaultValue={p.category}>
              {PURCHASE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold text-ink-2">Date</span>
            <input className="input" name="at" type="date" defaultValue={p.day} required />
          </label>
          <div className="col-span-2 mt-1 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" disabled={pending || removing}>
              {pending ? "Saving..." : "Save"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="ml-auto text-sm font-semibold text-warn hover:underline disabled:opacity-50"
              disabled={pending || removing}
              onClick={() =>
                startRemove(async () => {
                  await setPurchaseHidden(p.id, true);
                  onClose();
                })
              }
            >
              {removing ? "Removing..." : "Remove"}
            </button>
          </div>
          {state && !state.ok && <p className="col-span-2 text-sm text-warn">{state.message}</p>}
        </form>
        <p className="mt-3 text-xs text-ink-2">Not a purchase? Remove it. Tally will not add it back on the next scan.</p>
      </div>
    </div>
  );
}

/** For a payment left out as a transfer that was really a purchase. */
export function CountPurchase({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50"
      disabled={pending}
      onClick={() => start(() => countPurchase(id))}
    >
      {pending ? "Saving..." : "Count it"}
    </button>
  );
}

/** A removed purchase, with a way to bring it back. */
export function RestorePurchase({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="rounded-lg px-2.5 py-1 text-xs font-bold text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50"
      disabled={pending}
      onClick={() => start(() => setPurchaseHidden(id, false))}
    >
      {pending ? "Restoring..." : "Restore"}
    </button>
  );
}
