"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/money";
import type { WrappedStats } from "@/lib/wrapped";

// The Wrapped story: one big stat per slide, tap or use the arrow keys to move.

const SOURCE_NAME: Record<string, string> = { email: "Email", mpesa: "M-Pesa", bank: "Bank", manual: "Added by hand" };
const DARK = "#17142b";

type Slide = { bg: string; fg: string; body: React.ReactNode };

export function sourceList(sources: string[]) {
  const names = sources.map((s) => SOURCE_NAME[s] ?? s);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-bold uppercase tracking-widest opacity-75">{children}</p>;
}

/** The slide's headline number, smaller when it is long so it never runs off the card. */
function Big({ children }: { children: string }) {
  const size = children.length > 13 ? "text-3xl" : children.length > 10 ? "text-4xl" : "text-5xl";
  return <p className={`font-display font-bold leading-none tabular-nums ${size}`}>{children}</p>;
}

export function WrappedStory({
  stats,
  year,
  sources,
  home,
  partial,
}: {
  stats: WrappedStats;
  year: number;
  sources: string[];
  home: string;
  partial: boolean;
}) {
  const money = useCallback((n: number) => formatMoney(n, home), [home]);
  const slides = useMemo(() => buildSlides(stats, year, sources, money, partial), [stats, year, sources, money, partial]);
  const [at, setAt] = useState(0);
  const [copied, setCopied] = useState(false);
  const go = useCallback((d: number) => setAt((i) => Math.min(slides.length - 1, Math.max(0, i + d))), [slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const share = async () => {
    const text = [
      `My ${year} Tally Wrapped (${sourceList(sources)}):`,
      `${money(stats.total)} across ${stats.count} payments`,
      stats.top[0] && `Top: ${stats.top[0].name}`,
      stats.busiestMonth && `Busiest month: ${stats.busiestMonth.label}`,
    ]
      .filter(Boolean)
      .join("\n");
    if (navigator.share) await navigator.share({ text }).catch(() => undefined);
    else {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    }
  };

  const slide = slides[at];
  const last = at === slides.length - 1;

  return (
    <div
      className="relative mx-auto flex aspect-[9/16] max-h-[78vh] w-full max-w-sm select-none flex-col overflow-hidden rounded-3xl border-2 border-edge shadow-[6px_6px_0_var(--edge)] transition-colors duration-500"
      style={{ background: slide.bg, color: slide.fg }}
      role="region"
      aria-roledescription="carousel"
      aria-label={`${year} Wrapped, slide ${at + 1} of ${slides.length}`}
    >
      <div className="flex gap-1 p-3" aria-hidden>
        {slides.map((_, i) => (
          <span key={i} className="h-1 flex-1 rounded-full" style={{ background: slide.fg, opacity: i <= at ? 0.9 : 0.25 }} />
        ))}
      </div>

      <div key={at} className="wrapped-in flex flex-1 flex-col justify-center gap-4 px-7 pb-16">
        {slide.body}
      </div>

      {/* Tap the left third to go back, the rest to go on. Keyboard users have the arrow keys. */}
      <button type="button" tabIndex={-1} aria-label="Previous" className="absolute inset-y-0 left-0 w-1/3 outline-none" onClick={() => go(-1)} disabled={at === 0} />
      <button type="button" tabIndex={-1} aria-label="Next" className="absolute inset-y-0 right-0 w-2/3 outline-none" onClick={() => go(1)} disabled={last} />

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-4 text-sm font-bold">
        <span className="opacity-70">
          {at + 1} / {slides.length}
        </span>
        {last ? (
          <span className="relative z-10 flex gap-2">
            <button type="button" onClick={() => setAt(0)} className="rounded-full border-2 px-3 py-1" style={{ borderColor: slide.fg }}>
              Replay
            </button>
            <button type="button" onClick={share} className="rounded-full px-3 py-1" style={{ background: slide.fg, color: slide.bg }}>
              {copied ? "Copied" : "Share"}
            </button>
          </span>
        ) : (
          <span className="opacity-70">Tap to continue</span>
        )}
      </div>
    </div>
  );
}

function buildSlides(s: WrappedStats, year: number, sources: string[], money: (n: number) => string, partial: boolean): Slide[] {
  const out: Slide[] = [];
  const add = (bg: string, body: React.ReactNode, fg = DARK) => out.push({ bg, fg, body });
  const maxMonth = Math.max(...s.months.map((m) => m.total), 1);

  add(
    "#7c5cff",
    <>
      <Kicker>Tally Wrapped</Kicker>
      <p className="font-display text-6xl font-bold leading-none">{year}</p>
      <p className="text-lg font-semibold">
        Your year in payments, from {sourceList(sources)}
        {partial && " so far"}.
      </p>
    </>,
    "#ffffff",
  );

  add(
    "#ffb547",
    <>
      <Kicker>You spent</Kicker>
      <Big>{money(s.total)}</Big>
      <p className="text-lg font-semibold">
        across {s.count.toLocaleString()} payments to {s.merchants.toLocaleString()} places.
      </p>
      <p className="text-lg font-semibold">That is about {money(s.perDay)} a day.</p>
    </>,
  );

  if (s.top.length > 0) {
    add(
      "#19c39a",
      <>
        <Kicker>Where your money went</Kicker>
        <ol className="space-y-3">
          {s.top.map((m, i) => (
            <li key={m.name} className="flex items-baseline gap-3">
              <span className={`font-display font-bold tabular-nums ${i === 0 ? "text-4xl" : "text-2xl opacity-70"}`}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-bold ${i === 0 ? "text-2xl" : "text-lg"}`}>{m.name}</span>
                <span className="text-sm font-semibold opacity-75">
                  {money(m.total)} · {m.count} {m.count === 1 ? "payment" : "payments"}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </>,
    );
  }

  if (s.regular) {
    add(
      "#ffa6d5",
      <>
        <Kicker>Your regular</Kicker>
        <p className="font-display text-4xl font-bold leading-tight">{s.regular.name}</p>
        <p className="text-lg font-semibold">
          You paid them <b>{s.regular.count} times</b>, {money(s.regular.total)} in all.
        </p>
      </>,
    );
  }

  if (s.biggest) {
    add(
      "#d9f56b",
      <>
        <Kicker>Biggest single payment</Kicker>
        <Big>{money(s.biggest.amount)}</Big>
        <p className="text-lg font-semibold">
          to {s.biggest.name} on{" "}
          {new Date(s.biggest.at).toLocaleDateString("en-KE", { day: "numeric", month: "long" })}.
        </p>
      </>,
    );
  }

  if (s.busiestMonth) {
    add(
      "#ece7ff",
      <>
        <Kicker>Month by month</Kicker>
        <div className="flex h-36 gap-1" aria-hidden>
          {s.months.map((m) => (
            <div key={m.label} className="flex h-full flex-1 flex-col items-center gap-1">
              <div className="relative w-full flex-1">
              <div
                className="absolute inset-x-0 bottom-0 rounded-t-md"
                style={{
                  height: `${Math.max(2, (m.total / maxMonth) * 100)}%`,
                  background: m.label === s.busiestMonth!.label ? "#7c5cff" : DARK,
                  opacity: m.total ? 1 : 0.15,
                }}
              />
              </div>
              <span className="text-[10px] font-bold">{m.label[0]}</span>
            </div>
          ))}
        </div>
        <p className="text-lg font-semibold">
          <b>{s.busiestMonth.label}</b> was your biggest month, at {money(s.busiestMonth.total)}.
          {s.quietestMonth && (
            <>
              {" "}
              <b>{s.quietestMonth.label}</b> was the quietest.
            </>
          )}
        </p>
      </>,
    );
  }

  if (s.favouriteDay && s.timeOfDay) {
    const time = { morning: "in the morning", afternoon: "in the afternoon", evening: "in the evening", night: "at night" }[s.timeOfDay.label];
    add(
      "#ffb547",
      <>
        <Kicker>Your habits</Kicker>
        <p className="font-display text-4xl font-bold leading-tight">{s.favouriteDay.day}s</p>
        <p className="text-lg font-semibold">are when you pay for things most.</p>
        <p className="text-lg font-semibold">
          And {Math.round(s.timeOfDay.share * 100)}% of your payments happen {time}.
        </p>
      </>,
    );
  }

  if (s.subscriptions.count > 0) {
    add(
      "#19c39a",
      <>
        <Kicker>Subscriptions and regular bills</Kicker>
        <Big>{money(s.subscriptions.total)}</Big>
        <p className="text-lg font-semibold">
          on {s.subscriptions.count} {s.subscriptions.count === 1 ? "subscription" : "subscriptions"}, {Math.round(s.subscriptions.share * 100)}% of
          everything you spent.
        </p>
        {s.subscriptions.top && <p className="font-semibold opacity-80">The biggest was {s.subscriptions.top.name}.</p>}
        {s.tags.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {s.tags.map((t) => (
              <li key={t.name} className="rounded-full border-2 px-3 py-1 text-sm font-bold" style={{ borderColor: DARK }}>
                {t.name}: {money(t.total)}
              </li>
            ))}
          </ul>
        )}
      </>,
    );
  }

  if (s.categories.length > 0) {
    const max = s.categories[0].total;
    add(
      "#ffa6d5",
      <>
        <Kicker>What you bought</Kicker>
        <ul className="space-y-3">
          {s.categories.map((c) => (
            <li key={c.name}>
              <div className="flex justify-between text-sm font-bold">
                <span>{c.name}</span>
                <span>{money(c.total)}</span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-black/10">
                <div className="h-3 rounded-full" style={{ width: `${(c.total / max) * 100}%`, background: DARK }} />
              </div>
            </li>
          ))}
        </ul>
      </>,
    );
  }

  if (s.bySource.length > 1) {
    add(
      "#d9f56b",
      <>
        <Kicker>Where Tally saw it</Kicker>
        <ul className="space-y-2">
          {s.bySource.map((b) => (
            <li key={b.source} className="flex items-baseline justify-between gap-3">
              <span className="text-2xl font-bold">{SOURCE_NAME[b.source] ?? b.source}</span>
              <span className="font-semibold">
                {money(b.total)} · {b.count}
              </span>
            </li>
          ))}
        </ul>
      </>,
    );
  }

  add(
    "#7c5cff",
    <>
      <Kicker>
        {year} in short{partial && ", so far"}
      </Kicker>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Fact label="Spent" value={money(s.total)} />
        <Fact label="Payments" value={s.count.toLocaleString()} />
        {s.top[0] && <Fact label="Top place" value={s.top[0].name} />}
        {s.busiestMonth && <Fact label="Biggest month" value={s.busiestMonth.label} />}
        {s.favouriteDay && <Fact label="Favourite day" value={s.favouriteDay.day} />}
        {s.subscriptions.count > 0 && <Fact label="Subscriptions" value={money(s.subscriptions.total)} />}
      </dl>
      <p className="text-sm font-semibold opacity-80">From {sourceList(sources)}.</p>
    </>,
    "#ffffff",
  );
  return out;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold uppercase tracking-wider opacity-70">{label}</dt>
      <dd className="truncate font-display text-xl font-bold">{value}</dd>
    </div>
  );
}
