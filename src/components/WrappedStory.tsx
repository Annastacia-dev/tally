"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { withBase } from "@/lib/base-path";
import { formatMoney } from "@/lib/money";
import type { WrappedStats } from "@/lib/wrapped";
import { ArtDefs, Confetti, INK, LIME, Ribbons } from "./wrapped/Art";
import { cardToBlob, downloadBlob, nextPaint } from "./wrapped/capture";
import { buildSlides, sourceList, Still } from "./wrapped/slides";
import { WrappedSound } from "./wrapped/sound";

// The Wrapped story: one big stat per slide. Slides move on by themselves
// (pause any time), or tap and use the arrow keys. Every animation is off
// for people who ask for reduced motion, and then slides only move on a tap.

const SLIDE_MS = 6500;

const ICON = {
  soundOn: "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12",
  soundOff: "M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5",
  save: "M12 4v11M7 10.5l5 5 5-5M5 20h14",
  pause: "M8.5 5v14M15.5 5v14",
  play: "M7 4.5v15l12-7.5z",
  replay: "M4.5 12a7.5 7.5 0 1 0 2.5-5.6M7 2.5v4.200h4.200",
  share: "M12 15V4M7.5 8L12 3.5 16.5 8M6 12v8h12v-8",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  close: "M6 6l12 12M18 6L6 18",
};

function Icon({ name }: { name: keyof typeof ICON }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICON[name]} />
    </svg>
  );
}

const round = "grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50";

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
  // Saving cards as images.
  const card = useRef<HTMLDivElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const silent = useRef(false);
  // Full screen: the story fills the phone. Where the browser allows it, its
  // own bars are hidden too.
  const [full, setFull] = useState(false);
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
    if (!soundOn || !s || silent.current) return;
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

  useEffect(() => {
    if (!full) return;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    // Leaving the browser's full screen (back gesture, Esc) closes ours too.
    const onChange = () => !document.fullscreenElement && setFull(false);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.body.style.overflow = scroll;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, [full]);

  const openFull = () => {
    setFull(true);
    document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => undefined);
  };
  const closeFull = () => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  };

  const fileName = (i: number) => `tally-wrapped-${year}-${String(i + 1).padStart(2, "0")}-${slides[i].id}.png`;

  /** Draw slide i as a PNG, in its final state with no controls. */
  const snap = async (i: number) => {
    setAt(i);
    setCapturing(true);
    await nextPaint();
    return cardToBlob(card.current!);
  };

  /** Run a save with the story paused and quiet, then put it back as it was. */
  const whileSaving = async (label: string, work: () => Promise<void>) => {
    const before = { at, paused };
    setSaving(label);
    setPaused(true);
    silent.current = true;
    try {
      await work();
    } catch (err) {
      console.error("[wrapped] could not save", err);
      alert("Sorry, that card could not be saved. Try again.");
    } finally {
      setCapturing(false);
      setAt(before.at);
      setPaused(before.paused);
      await nextPaint();
      silent.current = false;
      setSaving(null);
    }
  };

  const saveCard = () => whileSaving("card", async () => downloadBlob(await snap(at), fileName(at)));

  const saveAll = () =>
    whileSaving("all", async () => {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      for (let i = 0; i < slides.length; i++) {
        setSaving(`all:${i + 1}`);
        zip.file(fileName(i), await snap(i));
      }
      downloadBlob(await zip.generateAsync({ type: "blob" }), `tally-wrapped-${year}.zip`);
    });

  const share = async () => {
    // Phones can share the summary card itself as an image.
    if (navigator.canShare) {
      let file: File | null = null;
      await whileSaving("share", async () => {
        file = new File([await snap(slides.length - 1)], fileName(slides.length - 1), { type: "image/png" });
      });
      if (file && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `My ${year} Tally Wrapped` }).catch(() => undefined);
        return;
      }
    }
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
    <div className={full ? "fixed inset-0 z-[60] flex items-center justify-center" : "w-full"} style={full ? { background: INK } : undefined}>
      <div
        ref={card}
        className={`w-stage relative select-none overflow-hidden ${
          // While a card is saved it goes back to 9:16, so images keep their size.
          full && !capturing
            ? "h-full w-full max-w-[calc(100dvh*9/16)]"
            : `mx-auto aspect-[9/16] w-full ${full ? "max-w-[min(100vw,calc(100dvh*9/16))]" : "max-w-[min(26rem,calc(84vh*9/16))] rounded-3xl shadow-[6px_6px_0_var(--accent)]"}`
        } ${paused ? "w-paused" : ""} ${capturing ? "w-capture" : ""}`}
        style={{ background: INK, color: "#fff" }}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${year} Wrapped, slide ${at + 1} of ${slides.length}`}
      >
        <ArtDefs />
        <Ribbons key={`ribbons-${at}`} route={at} tone={slide.tone} />
        {slide.confetti && <Confetti still={capturing} />}

        <div className="w-scale absolute inset-0 flex flex-col p-5">
          {/* Progress: the current bar fills up, then the story moves on. */}
          <div className={`relative z-10 flex gap-1 ${capturing ? "invisible" : ""}`} aria-hidden>
            {slides.map((_, i) => (
              <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                {i < at && <span className="block h-full w-full bg-white" />}
                {i === at && (
                  <span
                    key={at}
                    className={`block h-full bg-white ${last ? "w-full" : "w-fill"}`}
                    style={{ ["--dur" as string]: `${SLIDE_MS}ms` } as React.CSSProperties}
                    onAnimationEnd={() => !last && !paused && go(1)}
                  />
                )}
              </span>
            ))}
          </div>

          <div className="relative z-30 mt-3 flex items-center justify-between">
            <span className="flex items-center gap-2 font-brand text-sm font-bold uppercase tracking-[0.18em]">
              <Image src={withBase("/logo.svg")} alt="" unoptimized width={28} height={28} className="h-7 w-7" />
              Tally
            </span>
            <span className={`flex gap-1.5 ${capturing ? "invisible" : ""}`}>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundOn ? "Turn sound off" : "Turn sound on"}
                aria-pressed={soundOn}
                className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-2 text-xs font-bold text-white transition hover:bg-white/25 ${soundOn ? "" : "w-sound-hint"}`}
              >
                <Icon name={soundOn ? "soundOn" : "soundOff"} />
                {!soundOn && at === 0 && <span className="pr-1">Sound on</span>}
              </button>
              <button type="button" onClick={saveCard} disabled={Boolean(saving)} aria-label="Download this card" title="Download this card" className={round}>
                <Icon name="save" />
              </button>
              {!last && (
                <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} className={round}>
                  <Icon name={paused ? "play" : "pause"} />
                </button>
              )}
              <button
                type="button"
                onClick={full ? closeFull : openFull}
                aria-label={full ? "Close full screen" : "Full screen"}
                title={full ? "Close full screen" : "Full screen"}
                className={round}
              >
                <Icon name={full ? "close" : "expand"} />
              </button>
            </span>
          </div>

          <Still.Provider value={capturing}>
            {/* On a screen taller than 9:16 the slide keeps its 9:16 height (160 units
                tall, 40 of them bars and padding) and sits in the middle. The 124 here
                includes the 4 of space above it. */}
            <div key={at} className={`relative flex min-h-0 flex-1 flex-col ${full && !capturing ? "my-auto max-h-[calc(var(--spacing)*124)] pt-4" : "mt-4"}`}>
              {slide.body}
            </div>
          </Still.Provider>

          {/* On a saved card, a small credit takes the place of the controls. */}
          <div className="relative z-20 mt-4 flex h-9 shrink-0 items-center justify-between text-sm font-bold">
            {capturing ? (
              <>
                <span>Tally Wrapped {year}</span>
                <span className="text-white/75">
                  {at + 1} / {slides.length}
                </span>
              </>
            ) : last ? (
              <>
                <span className="flex gap-2">
                  <button type="button" onClick={() => setAt(0)} aria-label="Replay" title="Replay" className={round}>
                    <Icon name="replay" />
                  </button>
                  <button type="button" onClick={saveAll} disabled={Boolean(saving)} className="flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3 transition hover:bg-white/25 disabled:opacity-60">
                    <Icon name="save" />
                    {saving?.startsWith("all") ? "Saving" : "All cards"}
                  </button>
                </span>
                <button
                  type="button"
                  onClick={share}
                  disabled={Boolean(saving)}
                  className="flex h-9 items-center gap-1.5 rounded-full px-4 transition hover:scale-105 disabled:opacity-60"
                  style={{ background: LIME, color: INK }}
                >
                  {copied ? "Copied" : "Share"}
                  <Icon name="share" />
                </button>
              </>
            ) : (
              <span className="pointer-events-none flex w-full justify-between text-white/80">
                <span>
                  {at + 1} / {slides.length}
                </span>
                <span>{paused ? "Paused" : "Tap to skip"}</span>
              </span>
            )}
          </div>
        </div>

        {/* Tap the left third to go back, the rest to go on. Keyboard users have the arrow keys. */}
        <button type="button" tabIndex={-1} aria-label="Previous" className="absolute inset-y-0 left-0 z-10 w-1/3 outline-none" onClick={() => go(-1)} disabled={at === 0} />
        <button type="button" tabIndex={-1} aria-label="Next" className="absolute inset-y-0 right-0 z-10 w-2/3 outline-none" onClick={() => go(1)} disabled={last} />
      </div>
      <p className={`${full ? "absolute inset-x-0 bottom-2 text-white/80" : "mt-3 text-ink-2"} min-h-5 text-center text-sm font-semibold`} aria-live="polite">
        {saving === "card" && "Saving this card..."}
        {saving?.startsWith("all") && `Saving card ${saving.split(":")[1] ?? 1} of ${slides.length}...`}
        {saving === "share" && "Getting your card ready..."}
      </p>
    </div>
  );
}
