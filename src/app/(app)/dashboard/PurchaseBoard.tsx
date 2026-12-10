"use client";

import { useState } from "react";
import { ServiceLogo } from "@/components/ServiceLogo";
import { SpendChart } from "@/components/SpendChart";
import { formatMoney } from "@/lib/money";
import { matchesSearch } from "@/lib/purchase-search";
import { PurchaseList, type ListedPurchase } from "./PurchaseList";

const CATEGORY_COLOR = ["bg-accent", "bg-mint", "bg-pink", "bg-sun", "bg-lime", "bg-ink-2", "bg-line"];

const sum = (list: ListedPurchase[]) => list.reduce((t, p) => t + p.inHome, 0);

function byCategory(list: ListedPurchase[]) {
  const totals = new Map<string, number>();
  for (const p of list) totals.set(p.category, (totals.get(p.category) ?? 0) + p.inHome);
  return [...totals].sort((a, b) => b[1] - a[1]);
}

function SmallCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-2">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
    </div>
  );
}

/**
 * The search box and everything it filters: the totals, the chart, where the
 * money goes and the list. `months` are the 12 shown, oldest first, so the last is this month.
 */
export function PurchaseBoard({ purchases, months, home }: { purchases: ListedPurchase[]; months: { key: string; label: string }[]; home: string }) {
  const [typed, setTyped] = useState("");
  const query = typed.trim();
  const found = purchases.filter((p) => matchesSearch(p, query));

  const inMonth = (key: string) => sum(found.filter((p) => p.day.startsWith(key)));
  const chart = months.map((m) => ({ ...m, total: inMonth(m.key) }));
  const monthTotal = chart[chart.length - 1].total;
  const last30 = found.filter((p) => p.last30);
  const yearTotal = sum(found);

  const merchants = new Map<string, { p: ListedPurchase; total: number; count: number }>();
  for (const p of found) {
    const m = merchants.get(p.merchantKey) ?? { p, total: 0, count: 0 };
    m.total += p.inHome;
    m.count++;
    merchants.set(p.merchantKey, m);
  }
  const top = [...merchants.values()].sort((a, b) => b.total - a.total).slice(0, 5);

  // A category keeps its colour while searching.
  const order = byCategory(purchases).map(([c]) => c);
  const colorOf = (c: string) => CATEGORY_COLOR[order.indexOf(c) % CATEGORY_COLOR.length];
  const categories = byCategory(found);

  const purchaseCount = (n: number) => `${n.toLocaleString()} ${n === 1 ? "purchase" : "purchases"}`;

  return (
    <>
      <div>
        <input
          type="search"
          className="input"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Search name, amount or month"
          aria-label="Search purchases"
        />
        <p className="sr-only" role="status">
          {query && `${purchaseCount(found.length)}, ${formatMoney(yearTotal, home)}`}
        </p>
      </div>

      {found.length > 0 && (
        <>
          <section className="grid gap-4 md:grid-cols-3">
            <div className="relative overflow-hidden rounded-[1.25rem] border-2 border-edge bg-lime p-6 text-[#17142b] shadow-[6px_6px_0_var(--edge)] md:col-span-2">
              <p className="break-words text-sm font-semibold opacity-80">{query ? `Spent on "${query}" in the past 12 months` : "Spent on one-off purchases this month"}</p>
              <p className="mt-1 font-display text-5xl font-extrabold tracking-tight [font-stretch:75%] sm:text-7xl">
                {formatMoney(query ? yearTotal : monthTotal, home)}
              </p>
              <p className="mt-3 text-sm font-semibold opacity-80">
                {query ? `${purchaseCount(found.length)}, ${found.length === 1 ? "on" : "the latest on"} ${found[0].dayLabel}.` : `${purchaseCount(last30.length)} in the last 30 days.`}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-1">
              <SmallCard label="Last 30 days" value={formatMoney(sum(last30), home)} />
              {query ? <SmallCard label="This month" value={formatMoney(monthTotal, home)} /> : <SmallCard label="Past 12 months" value={formatMoney(yearTotal, home)} />}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-5 lg:items-start">
            <div className="card min-w-0 p-5 lg:col-span-3">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-display text-lg font-bold">Spend by month</h2>
                <span className="text-xs text-ink-2">in {home}</span>
              </div>
              <SpendChart months={chart} currency={home} />
            </div>
            <div className="card min-w-0 p-5 lg:col-span-2">
              <h2 className="mb-3 font-display text-lg font-bold">Where it goes</h2>
              {yearTotal > 0 && (
                <div className="mb-5">
                  <div className="flex h-3 overflow-hidden rounded-full border-2 border-edge" aria-hidden>
                    {categories.map(([c, total]) => (
                      <div key={c} className={colorOf(c)} style={{ width: `${(total / yearTotal) * 100}%` }} />
                    ))}
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {categories.map(([c, total]) => (
                      <li key={c} className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${colorOf(c)}`} aria-hidden />
                        <span className="font-semibold">{c}</span>
                        <span className="tabular-nums text-ink-2">{Math.round((total / yearTotal) * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className="space-y-3">
                {top.map(({ p, total, count }) => (
                  <li key={p.merchantKey} className="flex items-center gap-3">
                    <ServiceLogo name={p.merchant} color={p.color} domain={p.domain} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.merchant}</p>
                      <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(4, (total / top[0].total) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-sm font-bold tabular-nums">{formatMoney(total, home)}</p>
                      <p className="text-xs text-ink-2">{count}×</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}

      {/* A new search starts the list from the top again. */}
      <PurchaseList key={query} purchases={found} home={home} empty={query ? `Nothing matches "${query}".` : "No purchases to count here."} />
    </>
  );
}
