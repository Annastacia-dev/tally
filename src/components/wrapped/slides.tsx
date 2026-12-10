import { createContext, useContext, useEffect, useState } from "react";
import type { WrappedStats } from "@/lib/wrapped";
import { Art, Burst, CREAM, Donut, Flick, GOLD, INK, LILAC, LIME, type Part, type Tone } from "./Art";
import type { Sfx } from "./sound";

// What each Wrapped slide shows. Every card sits on the same dark stage, with
// ribbons behind, one tilted paper panel for the main number, and dark tiles
// for the smaller facts. Sizes are in card units (see .w-scale in globals.css).

export type Slide = { id: string; tone: Tone; confetti?: boolean; sfx: Sfx; body: React.ReactNode };

const SOURCE_NAME: Record<string, string> = { email: "Email", mpesa: "M-Pesa", bank: "Bank", manual: "Added by hand" };
const GREEN = "#1f9d58";
const VIOLET = "#8657f0";

export function sourceList(sources: string[]) {
  const names = sources.map((s) => SOURCE_NAME[s] ?? s);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** True while a card is being saved as an image: everything shows in its final state. */
export const Still = createContext(false);

/** Delay for staggered entrances. */
const d = (seconds: number) => ({ "--d": `${seconds}s` }) as React.CSSProperties;

function Rise({ at, className = "", children }: { at: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`w-rise ${className}`} style={d(at)}>
      {children}
    </div>
  );
}

/** The headline: plain words, then one that glows. */
function Title({ children, glow, className = "text-4xl" }: { children?: React.ReactNode; glow: string; className?: string }) {
  return (
    <Rise at={0.1}>
      <h2 className={`font-display font-extrabold leading-[0.95] tracking-tight ${className}`} style={{ color: CREAM }}>
        {children && <span className="block">{children}</span>}
        <span className="w-glow block pb-1 pr-2 italic">{glow}</span>
      </h2>
    </Rise>
  );
}

/** The tilted sheet that carries the slide's main fact. Set the tilt with a rotate class. */
function Paper({ color = CREAM, at = 0.3, className = "", children }: { color?: string; at?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`w-slap relative rounded-3xl p-5 ${className}`} style={{ ...d(at), background: color, color: INK }}>
      {children}
    </div>
  );
}

/** A dark tile for a smaller fact. */
function Tile({ label, value, note, at, className = "", children }: { label: string; value?: string; note?: string; at: number; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`w-rise relative min-w-0 rounded-2xl border border-white/10 bg-[#1b1a22] p-3 text-white ${className}`} style={d(at)}>
      <p className="text-xs font-semibold text-white/75">{label}</p>
      {value && <p className={`line-clamp-2 break-words font-display font-extrabold leading-tight ${value.length > 13 ? "text-sm" : "text-xl"}`}>{value}</p>}
      {note && <p className="truncate text-xs text-white/75">{note}</p>}
      {children}
    </div>
  );
}

/** Counts up to a number when the slide opens. */
function useCountUp(target: number, ms = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = instant ? 1 : Math.min(1, (now - start) / ms);
      setValue(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}

/** A number that counts up, and is set smaller when long so it never runs off the card. */
function Big({ value, format }: { value: number; format: (n: number) => string }) {
  const still = useContext(Still);
  const counted = useCountUp(value);
  const final = format(value);
  const size = final.length > 14 ? "text-3xl" : final.length > 11 ? "text-4xl" : "text-5xl";
  return (
    <p className={`whitespace-nowrap font-display font-extrabold leading-none tracking-tight tabular-nums ${size}`} aria-label={final}>
      {format(still ? value : counted)}
    </p>
  );
}

/**
 * Spending by kind: subscriptions and the named kinds of purchase. Payments
 * with no kind are left out, since they would swamp the chart and say nothing.
 */
function kinds(s: WrappedStats): Part[] {
  const colors = [VIOLET, GOLD, "#fb6aa6", "#5b8def"];
  return [
    { name: "Subscriptions", value: s.subscriptions.total, color: GREEN },
    ...s.categories.map((c, i) => ({ name: c.name, value: c.total, color: colors[i % colors.length] })),
  ].filter((p) => p.value > 0);
}

const percent = (share: number) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);

function Legend({ parts, total, className = "" }: { parts: Part[]; total: number; className?: string }) {
  return (
    <ul className={className}>
      {parts.map((p, i) => (
        <li key={p.name} className="w-rise flex items-center gap-2" style={d(0.5 + i * 0.1)}>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
          <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
          <span className="font-extrabold tabular-nums">{percent(p.value / total)}</span>
        </li>
      ))}
    </ul>
  );
}

export function buildSlides(s: WrappedStats, year: number, sources: string[], money: (n: number) => string, partial: boolean): Slide[] {
  const out: Slide[] = [];
  const count = (n: number) => Math.round(n).toLocaleString();
  const times = (n: number) => `${count(n)} ${n === 1 ? "payment" : "payments"}`;
  const parts = kinds(s);
  const sorted = parts.reduce((sum, p) => sum + p.value, 0);

  out.push({
    id: "intro",
    sfx: "chime",
    tone: "green",
    body: (
      <>
        <Art name="phone" className="absolute -right-10 top-36 w-72" />
        <Title glow="Wrapped" className="text-6xl">
          Your year,
        </Title>
        <Rise at={0.35} className="mt-3">
          <span className="inline-block rounded-full border-2 px-4 py-0.5 font-display text-2xl font-extrabold" style={{ borderColor: CREAM, color: CREAM }}>
            {year}
          </span>
        </Rise>
        <Paper at={0.6} color={LIME} className="mt-auto w-56 -rotate-4">
          <p className="font-display text-2xl font-extrabold leading-tight">Every payment, tallied{partial && " so far"}.</p>
          <p className="mt-1 text-sm font-semibold">From {sourceList(sources)}</p>
        </Paper>
      </>
    ),
  });

  out.push({
    id: "total-spent",
    sfx: "coinRoll",
    tone: "green",
    body: (
      <>
        <Title glow="you spent." className="text-5xl">
          Here is what
        </Title>
        <div className="relative z-10 -mb-10 ml-auto mt-auto w-44">
          <Flick className="absolute -left-10 top-4 w-12" />
          <Art name="wallet" className="w-full" />
        </div>
        <Paper className="-mx-1 -rotate-3 pb-6 pt-8">
          <p className="text-lg font-bold">Total spent</p>
          <Big value={s.total} format={money} />
          <p className="mt-2 text-base font-semibold">About {money(s.perDay)} a day</p>
        </Paper>
        <div className="mb-auto mt-5 grid grid-cols-2 gap-3">
          <Tile at={0.7} label="Payments" value={count(s.count)} />
          <Tile at={0.85} label="Places paid" value={count(s.merchants)} />
        </div>
      </>
    ),
  });

  if (s.top.length > 0) {
    const [first, ...rest] = s.top;
    out.push({
      id: "top-places",
      sfx: "chaChing",
      tone: "gold",
      body: (
        <>
          <Title glow="money went.">Where your</Title>
          <div className="relative mt-auto">
            <Art name="trophy" className="absolute -right-2 -top-18 z-10 w-28" />
            <Paper className="-rotate-3 pt-6">
              <p className="text-sm font-bold">Number one</p>
              <p className="line-clamp-2 break-words font-display text-3xl font-extrabold leading-none">{first.name}</p>
              <p className="mt-2 text-base font-semibold">
                {money(first.total)} in {times(first.count)}
              </p>
            </Paper>
          </div>
          <ol start={2} className="mb-auto mt-5 space-y-2">
            {rest.map((m, i) => (
              <li key={m.name} className="w-rise relative flex items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-[#1b1a22] px-3 py-2 text-white" style={d(0.6 + i * 0.12)}>
                <span className="w-grow-x absolute inset-y-0 left-0 bg-[#a3480f]/60" style={{ ...d(0.8 + i * 0.12), width: `${(m.total / first.total) * 100}%` }} />
                <span className="relative font-display text-2xl font-extrabold" style={{ color: GOLD }}>
                  {i + 2}
                </span>
                <span className="relative min-w-0 flex-1 truncate text-sm font-bold">{m.name}</span>
                <span className="relative text-sm font-semibold tabular-nums">{money(m.total)}</span>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }

  if (s.regular) {
    out.push({
      id: "your-regular",
      sfx: "coins",
      tone: "violet",
      body: (
        <>
          <Title glow="going back." className="text-5xl">
            You kept
          </Title>
          <Art name="heart" className="-mb-8 ml-auto mt-auto w-40" />
          <div className="mb-auto pb-5">
            <Paper color={LILAC} className="rotate-2 py-7">
              <Big value={s.regular.count} format={(n) => `${count(n)} times`} />
              <p className="mt-3 text-base font-semibold">you paid</p>
              <p className="line-clamp-2 break-words font-display text-3xl font-extrabold leading-none">{s.regular.name}</p>
            </Paper>
          </div>
          <Tile at={0.8} label="All those visits came to" value={money(s.regular.total)} note={`About ${money(s.regular.total / s.regular.count)} each time`} />
        </>
      ),
    });
  }

  if (s.biggest) {
    out.push({
      id: "biggest-payment",
      sfx: "chaChing",
      tone: "green",
      body: (
        <>
          <Title glow="big one." className="text-5xl">
            Then came the
          </Title>
          <div className="relative mx-auto -mb-12 mt-auto w-64">
            <Burst color={VIOLET} className="w-full" />
            <Art name="receipt" className="absolute inset-9" />
          </div>
          <Paper className="mb-auto -rotate-3 py-6">
            <p className="text-sm font-bold">Biggest single payment</p>
            <Big value={s.biggest.amount} format={money} />
            <p className="mt-2 line-clamp-2 text-base font-semibold">
              {s.biggest.name}, {new Date(s.biggest.at).toLocaleDateString("en-KE", { day: "numeric", month: "long" })}
            </p>
          </Paper>
        </>
      ),
    });
  }

  if (s.busiestMonth) {
    const max = s.busiestMonth.total;
    out.push({
      id: "month-by-month",
      sfx: "bars",
      tone: "violet",
      body: (
        <>
          <Title glow="month by month." className="text-4xl">
            The year,
          </Title>
          <div className="relative mt-auto">
            <Art name="calendar" className="absolute right-0 -top-7 z-10 w-28" />
            <Paper color={LILAC} className="-mx-2 -rotate-2 px-4">
              <p className="text-sm font-bold">Biggest month</p>
              <p className="font-display text-4xl font-extrabold leading-none">{s.busiestMonth.label}</p>
              <div className="mt-4 flex h-40 gap-1.5" aria-hidden>
                {s.months.map((m, i) => (
                  <div key={m.label} className="flex h-full flex-1 flex-col items-center gap-1">
                    <div className="relative w-full flex-1">
                      <div
                        className="w-grow absolute inset-x-0 bottom-0 rounded-full"
                        style={{
                          ...d(0.5 + i * 0.05),
                          height: `${Math.max(5, (m.total / max) * 100)}%`,
                          background: m.label === s.busiestMonth!.label ? GREEN : INK,
                          opacity: m.total ? 1 : 0.15,
                        }}
                      />
                    </div>
                    <span className="text-xs font-bold">{m.label[0]}</span>
                  </div>
                ))}
              </div>
            </Paper>
          </div>
          <div className="mb-auto mt-5 grid grid-cols-2 gap-3">
            <Tile at={1} label={`Spent in ${s.busiestMonth.label}`} value={money(s.busiestMonth.total)} />
            {s.quietestMonth && <Tile at={1.15} label={`Quietest, ${s.quietestMonth.label}`} value={money(s.quietestMonth.total)} />}
          </div>
        </>
      ),
    });
  }

  if (s.favouriteDay && s.timeOfDay) {
    const slot = s.timeOfDay.label;
    const dark = slot === "night" || slot === "evening";
    const who = { morning: "Early bird.", afternoon: "Afternoon spender.", evening: "Evening spender.", night: "Night owl." }[slot];
    const when = { morning: "in the morning", afternoon: "in the afternoon", evening: "in the evening", night: "at night" }[slot];
    out.push({
      id: "habits",
      sfx: "chime",
      tone: dark ? "violet" : "gold",
      body: (
        <>
          <Title glow={`${s.favouriteDay.day}.`} className="text-5xl">
            Your day is
          </Title>
          <Rise at={0.3} className="mt-2">
            <p className="text-base font-semibold text-white">{times(s.favouriteDay.count)}, more than any other day.</p>
          </Rise>
          <Donut
            className="mx-auto my-auto w-48"
            width={11}
            parts={[
              { name: "share", value: s.timeOfDay.share, color: dark ? LILAC : LIME },
              { name: "rest", value: 1 - s.timeOfDay.share, color: "#2a2834" },
            ]}
          >
            <Art name={dark ? "moon" : "sun"} className="w-28" />
          </Donut>
          <Paper color={dark ? LILAC : LIME} className="rotate-2">
            <p className="font-display text-3xl font-extrabold leading-none">{who}</p>
            <p className="mt-2 text-base font-semibold">
              {percent(s.timeOfDay.share)} of your payments happen {when}.
            </p>
          </Paper>
        </>
      ),
    });
  }

  if (s.subscriptions.count > 0) {
    out.push({
      id: "subscriptions",
      sfx: "coins",
      tone: "green",
      body: (
        <>
          <Title glow="on repeat." className="text-5xl">
            Your money
          </Title>
          <Art name="cards" className="relative z-10 -mb-8 ml-auto mt-auto w-32" />
          <Paper className="-rotate-3 py-6">
            <p className="text-sm font-bold">Subscriptions and regular bills</p>
            <Big value={s.subscriptions.total} format={money} />
            <p className="mt-2 text-base font-semibold">{percent(s.subscriptions.share)} of everything you spent</p>
          </Paper>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Tile at={0.7} label="How many" value={count(s.subscriptions.count)} />
            {s.subscriptions.top && <Tile at={0.85} label="The biggest" value={s.subscriptions.top.name} />}
          </div>
          <ul className="mb-auto mt-3 flex flex-wrap gap-2">
            {s.tags.slice(0, 3).map((t, i) => (
              <li key={t.name} className="w-rise max-w-full truncate rounded-full px-3 py-1 text-xs font-bold" style={{ ...d(1 + i * 0.12), background: LIME, color: INK }}>
                {t.name} {money(t.total)}
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (s.categories.length > 0) {
    out.push({
      id: "what-you-bought",
      sfx: "register",
      tone: "violet",
      body: (
        <>
          <Title glow="broken down." className="text-5xl">
            Your spending,
          </Title>
          <div className="relative my-auto">
            <div className="absolute -right-3 top-3 z-10 w-36">
              <Burst color={GOLD} className="w-full" />
              <Art name="bag" className="absolute inset-7" />
            </div>
            <Paper color={LILAC} className="-mx-1 rotate-1">
              <Donut parts={parts} className="w-40" />
              <Legend parts={parts} total={sorted} className="mt-4 space-y-1.5 text-base" />
              <p className="mt-3 text-xs font-semibold">Of the {money(sorted)} Tally could sort by kind.</p>
            </Paper>
          </div>
        </>
      ),
    });
  }

  if (s.bySource.length > 1) {
    const color = [CREAM, LILAC, LIME, GOLD];
    const max = s.bySource[0].total;
    out.push({
      id: "sources",
      sfx: "coins",
      tone: "gold",
      body: (
        <>
          <Title glow="Tally found it." className="text-4xl">
            Where
          </Title>
          {s.bySource.length < 4 && <Art name="lens" className="-mb-4 ml-auto mt-auto w-32" />}
          <ul className="my-auto space-y-3">
            {s.bySource.map((b, i) => (
              <li
                key={b.source}
                className={`w-slap rounded-2xl px-4 py-3 ${i % 2 ? "rotate-1" : "-rotate-2"}`}
                style={{ ...d(0.3 + i * 0.15), background: color[i % color.length], color: INK }}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-2xl font-extrabold">{SOURCE_NAME[b.source] ?? b.source}</span>
                  <span className="text-base font-bold tabular-nums">{money(b.total)}</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-black/15">
                  <div className="w-grow-x h-full rounded-full" style={{ ...d(0.6 + i * 0.15), width: `${(b.total / max) * 100}%`, background: INK }} />
                </div>
                <p className="mt-1 text-xs font-semibold">{times(b.count)}</p>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  const mainSource = s.bySource.length > 1 ? s.bySource[0] : null;
  out.push({
    id: "summary",
    sfx: "finale",
    tone: "green",
    confetti: true,
    body: (
      <div className="flex h-full flex-col justify-between">
        <Title glow={partial ? "so far." : "wrapped."} className="text-4xl">
          {`${year},`}
        </Title>
        <Paper at={0.25} className="-mx-1 -rotate-2 py-3">
          <p className="text-sm font-bold">Total spent</p>
          <p className="whitespace-nowrap font-display text-3xl font-extrabold leading-tight tabular-nums">{money(s.total)}</p>
          <p className="text-xs font-semibold">{times(s.count)}</p>
          <Art name="wallet" className="absolute -top-7 right-1 w-24" />
        </Paper>
        <div className="grid grid-cols-2 gap-2">
          {s.top[0] && <Tile at={0.4} label="Top place" value={s.top[0].name} note={money(s.top[0].total)} />}
          {mainSource ? (
            <Tile at={0.5} label="Most came from" value={SOURCE_NAME[mainSource.source] ?? mainSource.source} note={`${percent(mainSource.total / s.total)} of your spending`} />
          ) : (
            s.busiestMonth && <Tile at={0.5} label="Biggest month" value={s.busiestMonth.label} note={money(s.busiestMonth.total)} />
          )}
        </div>
        {parts.length > 0 && (
          <Paper color={LILAC} at={0.6} className="-mx-1 flex rotate-1 items-center gap-4 px-4 py-3">
            <Donut parts={parts} className="w-24 shrink-0" />
            <div className="min-w-0 flex-1 text-xs">
              <Legend parts={parts} total={sorted} />
              <p className="mt-1 font-semibold">Of {money(sorted)} sorted by kind</p>
            </div>
          </Paper>
        )}
        <div className="grid grid-cols-2 gap-2">
          {s.biggest && <Tile at={0.8} label="Biggest payment" value={money(s.biggest.amount)} note={s.biggest.name} />}
          {s.favouriteDay && <Tile at={0.9} label="Busiest day" value={s.favouriteDay.day} note={times(s.favouriteDay.count)} />}
        </div>
      </div>
    ),
  });
  return out;
}
