"use client";

import { useState } from "react";
import { ServiceLogo } from "@/components/ServiceLogo";
import { formatMoney } from "@/lib/money";
import { matchesSearch } from "@/lib/purchase-search";
import { PurchaseRow, type PurchaseRowData } from "./PurchaseRow";

export type ListedPurchase = PurchaseRowData & { monthLabel: string; inHome: number; color: string; domain: string | null };

// How many rows to draw at once, so the page stays light. Search covers them all.
const PAGE = 60;

/** Purchases grouped by month, newest first, with a search box. */
export function PurchaseList({ purchases, home }: { purchases: ListedPurchase[]; home: string }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const searching = query.trim() !== "";
  const found = purchases.filter((p) => matchesSearch(p, query));
  const total = found.reduce((t, p) => t + p.inHome, 0);

  // Month totals cover every match, including rows not drawn yet.
  const monthTotal = new Map<string, number>();
  for (const p of found) monthTotal.set(p.monthLabel, (monthTotal.get(p.monthLabel) ?? 0) + p.inHome);
  const groups = new Map<string, ListedPurchase[]>();
  for (const p of found.slice(0, limit)) groups.set(p.monthLabel, [...(groups.get(p.monthLabel) ?? []), p]);

  const search = (value: string) => {
    setQuery(value);
    setLimit(PAGE);
  };

  return (
    <section className="card">
      {purchases.length > 0 && (
        <div className="border-b-2 border-line p-4">
          <input
            type="search"
            className="input"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search name, amount or month"
            aria-label="Search purchases"
          />
          <p className={searching ? "mt-2 text-sm text-ink-2" : "sr-only"} role="status">
            {searching && (
              <>
                {found.length.toLocaleString()} {found.length === 1 ? "purchase" : "purchases"} · <b className="text-ink">{formatMoney(total, home)}</b> in the past year
              </>
            )}
          </p>
        </div>
      )}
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
      {found.length > limit && (
        <div className="border-t-2 border-line px-5 py-3 text-center text-xs text-ink-2">
          Showing {limit} of {found.length.toLocaleString()}.{" "}
          <button type="button" className="font-bold text-accent hover:underline" onClick={() => setLimit(limit + PAGE)}>
            Show more
          </button>
        </div>
      )}
      {found.length === 0 && (
        <p className="px-5 py-6 text-center text-sm text-ink-2">{searching ? `Nothing matches "${query.trim()}".` : "No purchases to count here."}</p>
      )}
    </section>
  );
}
