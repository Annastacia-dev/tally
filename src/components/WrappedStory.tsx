"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import type { WrappedStats } from "@/lib/wrapped";
import { Art, Confetti, Decor, type ArtName } from "./wrapped/Art";
import { WrappedSound, type Sfx } from "./wrapped/sound";

// The Wrapped story: one big stat per slide. Slides move on by themselves
// (pause any time), or tap and use the arrow keys. Every animation is off
// for people who ask for reduced motion, and then slides only move on a tap.

const SOURCE_NAME: Record<string, string> = { email: "Email", mpesa: "M-Pesa", bank: "Bank", manual: "Added by hand" };
const DARK = "#17142b";
const SLIDE_MS = 6500;

type Slide = { bg: string; fg: string; art: ArtName; artSize?: number; confetti?: boolean; sfx: Sfx; body: React.ReactNode };

export function sourceList(sources: string[]) {
  const names = sources.map((s) => SOURCE_NAME[s] ?? s);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Delay for staggered entrances. */
const d = (seconds: number) => ({ "--d": `${seconds}s` }) as React.CSSProperties;

function Rise({ at, className = "", children }: { at: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`w-rise ${className}`} style={d(at)}>
      {children}
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <Rise at={0.15}>
      <p className="text-sm font-bold uppercase tracking-widest opacity-75">{children}</p>
    </Rise>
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

/** The slide's headline number: counts up, and shrinks when long so it never runs off the card. */
function Big({ value, format, at = 0.3 }: { value: number; format: (n: number) => string; at?: number }) {
  const shown = useCountUp(value);
  const final = format(value);
  const size = final.length > 13 ? "text-3xl" : final.length > 10 ? "text-4xl" : "text-5xl";
  return (
    <Rise at={at}>
      <p className={`font-display font-bold leading-none tabular-nums ${size}`} aria-label={final}>
        {format(shown)}
      </p>
    </Rise>
  );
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
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState(false);
  // Sound starts off: browsers only allow it after a tap, and a page that
  // suddenly makes noise is unwelcome. The button turns it on.
  const [soundOn, setSoundOn] = useState(false);
  const sound = useRef<WrappedSound | null>(null);
  const go = useCallback((step: number) => setAt((i) => Math.min(slides.length - 1, Math.max(0, i + step))), [slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const toggleSound = () => {
    sound.current ??= new WrappedSound();
    if (soundOn) sound.current.stop();
    else sound.current.start();
    setSoundOn(!soundOn);
  };

  // Each slide has its own sound, after a whoosh.
  useEffect(() => {
    const s = sound.current;
    if (!soundOn || !s) return;
    s.play("whoosh");
    const t = setTimeout(() => s.play(slides[at].sfx), 180);
    return () => clearTimeout(t);
  }, [at, soundOn, slides]);

  // The background tune follows the story: it stops while paused.
  useEffect(() => {
    const s = sound.current;
    if (!soundOn || !s) return;
    if (paused) s.stopMusic();
    else s.startMusic();
    return () => s.stopMusic();
  }, [soundOn, paused]);

  // Quiet when the tab is hidden, and let go of the audio when leaving the page.
  useEffect(() => {
    const onVis = () => {
      const s = sound.current;
      if (!s || !soundOn) return;
      if (document.hidden) s.stop();
      else {
        s.start();
        if (!paused) s.startMusic();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [soundOn, paused]);
  useEffect(() => () => sound.current?.close(), []);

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
      className={`w-stage relative mx-auto flex aspect-[9/16] max-h-[80vh] w-full max-w-sm select-none flex-col overflow-hidden rounded-3xl border-2 border-edge shadow-[6px_6px_0_var(--edge)] transition-colors duration-700 ${paused ? "w-paused" : ""}`}
      style={{ background: slide.bg, color: slide.fg }}
      role="region"
      aria-roledescription="carousel"
      aria-label={`${year} Wrapped, slide ${at + 1} of ${slides.length}`}
    >
      <Decor key={`decor-${at}`} seed={at} color={slide.fg} />
      {slide.confetti && <Confetti />}

      {/* Progress: the current bar fills up, then the story moves on. */}
      <div className="relative z-10 flex gap-1 px-3 pt-3" aria-hidden>
        {slides.map((_, i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${slide.fg} 30%, transparent)` }}>
            {i < at && <span className="block h-full w-full" style={{ background: slide.fg }} />}
            {i === at && (
              <span
                key={at}
                className={`block h-full ${last ? "w-full" : "w-fill"}`}
                style={{ background: slide.fg, ["--dur" as string]: `${SLIDE_MS}ms` } as React.CSSProperties}
                onAnimationEnd={() => !last && !paused && go(1)}
              />
            )}
          </span>
        ))}
      </div>
      <div className="relative z-20 flex justify-between px-3 pt-2">
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundOn ? "Turn sound off" : "Turn sound on"}
          aria-pressed={soundOn}
          className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${soundOn ? "" : "w-sound-hint"}`}
          style={{ background: `color-mix(in srgb, ${slide.fg} 18%, transparent)` }}
        >
          <span aria-hidden>{soundOn ? "🔊" : "🔇"}</span>
          {!soundOn && at === 0 && <span>Sound on</span>}
        </button>
        {!last && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play" : "Pause"}
            className="grid h-8 w-8 place-items-center rounded-full text-sm font-bold"
            style={{ background: `color-mix(in srgb, ${slide.fg} 18%, transparent)` }}
          >
            {paused ? "▶" : "❚❚"}
          </button>
        )}
      </div>

      <div key={at} className="relative flex flex-1 flex-col justify-center gap-4 px-7 pb-16">
        <Art name={slide.art} size={slide.artSize ?? 104} />
        {slide.body}
      </div>

      {/* Tap the left third to go back, the rest to go on. Keyboard users have the arrow keys. */}
      <button type="button" tabIndex={-1} aria-label="Previous" className="absolute inset-y-0 left-0 z-10 w-1/3 outline-none" onClick={() => go(-1)} disabled={at === 0} />
      <button type="button" tabIndex={-1} aria-label="Next" className="absolute inset-y-0 right-0 z-10 w-2/3 outline-none" onClick={() => go(1)} disabled={last} />

      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between p-4 text-sm font-bold">
        <span className="opacity-70">
          {at + 1} / {slides.length}
        </span>
        {last ? (
          <span className="flex gap-2">
            <button type="button" onClick={() => setAt(0)} className="rounded-full border-2 px-3 py-1 transition hover:scale-105" style={{ borderColor: slide.fg }}>
              ↺ Replay
            </button>
            <button type="button" onClick={share} className="rounded-full px-3 py-1 transition hover:scale-105" style={{ background: slide.fg, color: slide.bg }}>
              {copied ? "Copied ✓" : "Share ↗"}
            </button>
          </span>
        ) : (
          <span className="pointer-events-none opacity-70">{paused ? "Paused" : "Tap to skip"}</span>
        )}
      </div>
    </div>
  );
}

function buildSlides(s: WrappedStats, year: number, sources: string[], money: (n: number) => string, partial: boolean): Slide[] {
  const out: Slide[] = [];
  const add = (slide: Omit<Slide, "fg"> & { fg?: string }) => out.push({ fg: DARK, ...slide });
  const maxMonth = Math.max(...s.months.map((m) => m.total), 1);
  const count = (n: number) => Math.round(n).toLocaleString();

  add({
    sfx: "chime",
    bg: "#7c5cff",
    fg: "#ffffff",
    art: "gift",
    artSize: 128,
    body: (
      <>
        <Kicker>Tally Wrapped</Kicker>
        <Rise at={0.3}>
          <p className="font-display text-7xl font-bold leading-none">{year}</p>
        </Rise>
        <Rise at={0.5}>
          <p className="text-lg font-semibold">
            Your year in payments, from {sourceList(sources)}
            {partial && " so far"}. Ready?
          </p>
        </Rise>
      </>
    ),
  });

  add({
    sfx: "coinRoll",
    bg: "#ffb547",
    art: "wallet",
    body: (
      <>
        <Kicker>You spent</Kicker>
        <Big value={s.total} format={money} />
        <Rise at={0.6}>
          <p className="text-lg font-semibold">
            across {count(s.count)} payments to {count(s.merchants)} places.
          </p>
        </Rise>
        <Rise at={0.85}>
          <p className="inline-block rounded-full bg-black/10 px-3 py-1 font-bold">About {money(s.perDay)} a day ☕</p>
        </Rise>
      </>
    ),
  });

  if (s.top.length > 0) {
    add({
    sfx: "chaChing",
      bg: "#19c39a",
      art: "trophy",
      artSize: 72,
      body: (
        <>
          <Kicker>Where your money went</Kicker>
          <ol className="space-y-2.5">
            {s.top.map((m, i) => (
              <li key={m.name} className="w-rise flex items-center gap-3" style={d(0.3 + i * 0.14)}>
                <span
                  className={`grid shrink-0 place-items-center rounded-full border-2 font-display font-bold tabular-nums ${i === 0 ? "h-10 w-10 bg-[#ffd23f] text-xl" : "h-8 w-8 bg-white/60"}`}
                  style={{ borderColor: DARK }}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-bold ${i === 0 ? "text-xl" : "text-base"}`}>{m.name}</span>
                  <span className="text-xs font-semibold opacity-75">
                    {money(m.total)} · {m.count} {m.count === 1 ? "payment" : "payments"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }

  if (s.regular) {
    add({
    sfx: "coins",
      bg: "#ffa6d5",
      art: "heart",
      body: (
        <>
          <Kicker>Your regular</Kicker>
          <Rise at={0.3}>
            <p className="font-display text-4xl font-bold leading-tight">{s.regular.name}</p>
          </Rise>
          <Rise at={0.55}>
            <p className="text-lg font-semibold">You paid them</p>
          </Rise>
          <Big value={s.regular.count} format={(n) => `${count(n)} times`} at={0.7} />
          <Rise at={0.95}>
            <p className="font-semibold opacity-80">{money(s.regular.total)} in all. They must know your order.</p>
          </Rise>
        </>
      ),
    });
  }

  if (s.biggest) {
    add({
    sfx: "chaChing",
      bg: "#d9f56b",
      art: "rocket",
      body: (
        <>
          <Kicker>Biggest single payment</Kicker>
          <Big value={s.biggest.amount} format={money} />
          <Rise at={0.65}>
            <p className="text-lg font-semibold">
              to {s.biggest.name} on {new Date(s.biggest.at).toLocaleDateString("en-KE", { day: "numeric", month: "long" })}.
            </p>
          </Rise>
        </>
      ),
    });
  }

  if (s.busiestMonth) {
    add({
    sfx: "bars",
      bg: "#ece7ff",
      art: "calendar",
      artSize: 80,
      body: (
        <>
          <Kicker>Month by month</Kicker>
          <div className="flex h-32 gap-1" aria-hidden>
            {s.months.map((m, i) => {
              const top = m.label === s.busiestMonth!.label;
              return (
                <div key={m.label} className="flex h-full flex-1 flex-col items-center gap-1">
                  <div className="relative w-full flex-1">
                    {top && (
                      <span className="w-rise absolute inset-x-0 text-center text-xs" style={{ ...d(1.1), bottom: `calc(${(m.total / maxMonth) * 100}% + 2px)` }}>
                        👑
                      </span>
                    )}
                    <div
                      className="w-grow absolute inset-x-0 bottom-0 rounded-t-md"
                      style={{
                        ...d(0.3 + i * 0.05),
                        height: `${Math.max(2, (m.total / maxMonth) * 100)}%`,
                        background: top ? "#7c5cff" : DARK,
                        opacity: m.total ? 1 : 0.15,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-bold">{m.label[0]}</span>
                </div>
              );
            })}
          </div>
          <Rise at={1}>
            <p className="text-lg font-semibold">
              <b>{s.busiestMonth.label}</b> was your biggest month, at {money(s.busiestMonth.total)}.
              {s.quietestMonth && (
                <>
                  {" "}
                  <b>{s.quietestMonth.label}</b> was the quietest.
                </>
              )}
            </p>
          </Rise>
        </>
      ),
    });
  }

  if (s.favouriteDay && s.timeOfDay) {
    const time = { morning: "in the morning", afternoon: "in the afternoon", evening: "in the evening", night: "at night" }[s.timeOfDay.label];
    const nightly = s.timeOfDay.label === "night" || s.timeOfDay.label === "evening";
    add({
    sfx: "chime",
      bg: nightly ? "#2b2560" : "#ffb547",
      fg: nightly ? "#ffffff" : DARK,
      art: nightly ? "moon" : "sun",
      body: (
        <>
          <Kicker>Your habits</Kicker>
          <Rise at={0.3}>
            <p className="font-display text-5xl font-bold leading-tight">{s.favouriteDay.day}s</p>
          </Rise>
          <Rise at={0.5}>
            <p className="text-lg font-semibold">are when you pay for things most.</p>
          </Rise>
          <Rise at={0.8}>
            <p className="text-lg font-semibold">
              And <b className="font-display text-2xl">{Math.round(s.timeOfDay.share * 100)}%</b> of your payments happen {time}
              {s.timeOfDay.label === "night" ? ". Night owl 🦉" : s.timeOfDay.label === "morning" ? ". Early bird 🐦" : "."}
            </p>
          </Rise>
        </>
      ),
    });
  }

  if (s.subscriptions.count > 0) {
    add({
    sfx: "coins",
      bg: "#19c39a",
      art: "repeat",
      body: (
        <>
          <Kicker>Subscriptions and regular bills</Kicker>
          <Big value={s.subscriptions.total} format={money} />
          <Rise at={0.6}>
            <p className="text-lg font-semibold">
              on {s.subscriptions.count} {s.subscriptions.count === 1 ? "subscription" : "subscriptions"}, {Math.round(s.subscriptions.share * 100)}% of
              everything you spent.
            </p>
          </Rise>
          {s.subscriptions.top && (
            <Rise at={0.8}>
              <p className="font-semibold opacity-80">The biggest was {s.subscriptions.top.name}.</p>
            </Rise>
          )}
          {s.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {s.tags.map((t, i) => (
                <li key={t.name} className="w-rise rounded-full border-2 bg-white/50 px-3 py-1 text-sm font-bold" style={{ ...d(1 + i * 0.12), borderColor: DARK }}>
                  🏷️ {t.name}: {money(t.total)}
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    });
  }

  if (s.categories.length > 0) {
    const max = s.categories[0].total;
    const emoji: Record<string, string> = { Shopping: "🛍️", "Food & drink": "🍔", Transport: "🚌", Bills: "🧾", Health: "💊", Fun: "🎉" };
    add({
    sfx: "register",
      bg: "#ffa6d5",
      art: "bag",
      artSize: 88,
      body: (
        <>
          <Kicker>What you bought</Kicker>
          <ul className="space-y-3">
            {s.categories.map((c, i) => (
              <li key={c.name} className="w-rise" style={d(0.3 + i * 0.14)}>
                <div className="flex justify-between text-sm font-bold">
                  <span>
                    {emoji[c.name] ?? "•"} {c.name}
                  </span>
                  <span>{money(c.total)}</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full border-2 bg-white/40" style={{ borderColor: DARK }}>
                  <div className="w-grow-x h-full rounded-full" style={{ ...d(0.45 + i * 0.14), width: `${(c.total / max) * 100}%`, background: DARK }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (s.bySource.length > 1) {
    const icon: Record<string, string> = { email: "📧", mpesa: "📱", bank: "🏦", manual: "✍️" };
    add({
    sfx: "coins",
      bg: "#d9f56b",
      art: "lens",
      artSize: 88,
      body: (
        <>
          <Kicker>Where Tally saw it</Kicker>
          <ul className="space-y-3">
            {s.bySource.map((b, i) => (
              <li key={b.source} className="w-rise flex items-center justify-between gap-3 rounded-2xl border-2 bg-white/50 px-3 py-2" style={{ ...d(0.3 + i * 0.15), borderColor: DARK }}>
                <span className="text-xl font-bold">
                  {icon[b.source] ?? "•"} {SOURCE_NAME[b.source] ?? b.source}
                </span>
                <span className="text-right text-sm font-semibold">
                  {money(b.total)}
                  <br />
                  {count(b.count)} payments
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  add({
    sfx: "finale",
    bg: "#7c5cff",
    fg: "#ffffff",
    art: "party",
    artSize: 80,
    confetti: true,
    body: (
      <>
        <Kicker>
          That was {year}
          {partial && ", so far"}!
        </Kicker>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border-2 border-white/60 bg-white/10 p-4">
          {[
            ["Spent", money(s.total)],
            ["Payments", count(s.count)],
            s.top[0] && ["Top place", s.top[0].name],
            s.busiestMonth && ["Biggest month", s.busiestMonth.label],
            s.favouriteDay && ["Favourite day", s.favouriteDay.day],
            s.subscriptions.count > 0 && ["Subscriptions", money(s.subscriptions.total)],
          ]
            .filter((f): f is string[] => Boolean(f))
            .map(([label, value], i) => (
              <div key={label} className="w-rise min-w-0" style={d(0.3 + i * 0.1)}>
                <dt className="text-xs font-bold uppercase tracking-wider opacity-70">{label}</dt>
                <dd className="truncate font-display text-lg font-bold">{value}</dd>
              </div>
            ))}
        </dl>
        <Rise at={1}>
          <p className="text-sm font-semibold opacity-80">From {sourceList(sources)}. Share it, or replay.</p>
        </Rise>
      </>
    ),
  });
  return out;
}
