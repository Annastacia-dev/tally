"use client";

import { useState } from "react";
import { ServiceLogo } from "@/components/ServiceLogo";
import { formatMoney } from "@/lib/money";
import { PurchaseRow, type PurchaseRowData } from "./PurchaseRow";

export type ListedPurchase = PurchaseRowData & {
  merchantKey: string;
  monthLabel: string;
  inHome: number; // amount in the home currency
  last30: boolean; // in the last 30 days
  color: string;
  domain: string | null;
};

// How many rows to draw at once, so the page stays light.
const PAGE = 60;

/** Purchases grouped by month, newest first. */
export function PurchaseList({ purchases, home, empty }: { purchases: ListedPurchase[]; home: string; empty: string }) {
  const [limit, setLimit] = useState(PAGE);

  // Month totals cover the whole month, including rows not drawn yet.
  const monthTotal = new Map<string, number>();
  for (const p of purchases) monthTotal.set(p.monthLabel, (monthTotal.get(p.monthLabel) ?? 0) + p.inHome);
  const groups = new Map<string, ListedPurchase[]>();
  for (const p of purchases.slice(0, limit)) groups.set(p.monthLabel, [...(groups.get(p.monthLabel) ?? []), p]);

  return (
    <section className="card">
      {[...groups].map(([label, items], i) => (
        <div key={label} className={i ? "border-t-2 border-line" : ""}>
          <div className="flex items-baseline justify-between px-5 pb-1 pt-4">
            <h2 className="font-display font-bold">{label}</h2>
            <span className="text-sm font-semibold tabular-nums text-ink-2">{formatMoney(monthTotal.get(label) ?? 0, home)}</span>
          </div>
          <ul>
            {items.map((p) => (
              <PurchaseRow key={p.id} p={p} logo={<ServiceLogo name={p.merchant} color={p.color} domain={p.domain} size={36} />} />
            ))}
          </ul>
        </div>
      ))}
      {purchases.length > limit && (
        <div className="border-t-2 border-line px-5 py-3 text-center text-xs text-ink-2">
          Showing {limit} of {purchases.length.toLocaleString()}.{" "}
          <button type="button" className="font-bold text-accent hover:underline" onClick={() => setLimit(limit + PAGE)}>
            Show more
          </button>
        </div>
      )}
      {purchases.length === 0 && <p className="px-5 py-6 text-center text-sm text-ink-2">{empty}</p>}
    </section>
  );
}
