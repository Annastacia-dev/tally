// Illustrations for the Wrapped slides: flat shapes with a thick dark outline,
// in the same style as the rest of Tally. Fixed colours, since the slides
// keep their colours in dark mode too.

const INK = "#17142b";
const s = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export type ArtName = "gift" | "wallet" | "trophy" | "heart" | "rocket" | "calendar" | "sun" | "moon" | "repeat" | "bag" | "lens" | "party";

function Sparkle({ x, y, r = 6, fill = "#fff" }: { x: number; y: number; r?: number; fill?: string }) {
  return (
    <path
      className="w-twinkle"
      style={{ transformOrigin: `${x}px ${y}px` }}
      d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`}
      fill={fill}
      {...s}
      strokeWidth={2.5}
    />
  );
}

const ART: Record<ArtName, React.ReactNode> = {
  gift: (
    <>
      <rect x="22" y="52" width="76" height="52" rx="6" fill="#ffa6d5" {...s} />
      <rect x="16" y="38" width="88" height="18" rx="5" fill="#ffb547" {...s} />
      <path d="M60 38v66" {...s} />
      <path d="M60 38c-8-16-30-18-28-4 2 8 18 6 28 4zM60 38c8-16 30-18 28-4-2 8-18 6-28 4z" fill="#d9f56b" {...s} />
      <Sparkle x={102} y={22} />
      <Sparkle x={16} y={24} r={5} />
    </>
  ),
  wallet: (
    <>
      <circle cx="84" cy="30" r="13" fill="#d9f56b" {...s} className="w-bob" />
      <circle cx="62" cy="22" r="10" fill="#d9f56b" {...s} className="w-bob" style={{ animationDelay: "0.3s" }} />
      <rect x="14" y="40" width="88" height="62" rx="10" fill="#7c5cff" {...s} />
      <path d="M14 56h88" {...s} />
      <rect x="70" y="64" width="38" height="22" rx="6" fill="#fff" {...s} />
      <circle cx="82" cy="75" r="4" fill={INK} />
    </>
  ),
  trophy: (
    <>
      <path d="M36 20h48v22c0 16-10 28-24 28S36 58 36 42z" fill="#ffb547" {...s} />
      <path d="M36 28H22c0 14 6 20 16 22M84 28h14c0 14-6 20-16 22" fill="none" {...s} />
      <path d="M54 70h12v14H54z" fill="#ffb547" {...s} />
      <rect x="38" y="84" width="44" height="16" rx="4" fill="#7c5cff" {...s} />
      <path d="M60 32l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff" {...s} strokeWidth={2.5} />
      <Sparkle x={104} y={16} />
      <Sparkle x={14} y={70} r={5} />
    </>
  ),
  heart: (
    <>
      <path d="M60 96C30 76 18 60 18 44c0-12 9-22 21-22 9 0 16 5 21 13 5-8 12-13 21-13 12 0 21 10 21 22 0 16-12 32-42 52z" fill="#ff5c8a" {...s} className="w-beat" style={{ transformOrigin: "60px 60px" }} />
      <path d="M40 44c2-6 7-9 12-9" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
      <Sparkle x={104} y={88} r={5} />
    </>
  ),
  rocket: (
    <>
      <g className="w-shake" style={{ transformOrigin: "60px 60px" }}>
        <path d="M60 12c18 14 24 36 18 62H42c-6-26 0-48 18-62z" fill="#fff" {...s} />
        <circle cx="60" cy="44" r="9" fill="#7c5cff" {...s} />
        <path d="M42 64l-14 18 16-2M78 64l14 18-16-2" fill="#ff5c8a" {...s} />
        <path d="M50 74c0 12 4 20 10 28 6-8 10-16 10-28" fill="#ffb547" {...s} className="w-flame" style={{ transformOrigin: "60px 74px" }} />
      </g>
      <Sparkle x={18} y={30} />
      <Sparkle x={102} y={50} r={5} />
    </>
  ),
  calendar: (
    <>
      <rect x="16" y="24" width="88" height="80" rx="10" fill="#fff" {...s} />
      <path d="M16 46h88" {...s} />
      <rect x="16" y="24" width="88" height="22" rx="10" fill="#ff5c8a" {...s} />
      <path d="M38 16v16M82 16v16" {...s} />
      <rect x="30" y="76" width="10" height="16" fill="#7c5cff" {...s} strokeWidth={3} className="w-grow" />
      <rect x="48" y="62" width="10" height="30" fill="#7c5cff" {...s} strokeWidth={3} className="w-grow" style={{ animationDelay: "0.1s" }} />
      <rect x="66" y="70" width="10" height="22" fill="#7c5cff" {...s} strokeWidth={3} className="w-grow" style={{ animationDelay: "0.2s" }} />
      <rect x="84" y="56" width="10" height="36" fill="#ffb547" {...s} strokeWidth={3} className="w-grow" style={{ animationDelay: "0.3s" }} />
    </>
  ),
  sun: (
    <>
      <g className="w-spin" style={{ transformOrigin: "60px 60px" }}>
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d="M60 8v14" {...s} transform={`rotate(${i * 45} 60 60)`} />
        ))}
      </g>
      <circle cx="60" cy="60" r="28" fill="#ffd23f" {...s} />
      <path d="M50 64c4 5 16 5 20 0" fill="none" {...s} />
      <circle cx="50" cy="54" r="3" fill={INK} />
      <circle cx="70" cy="54" r="3" fill={INK} />
    </>
  ),
  moon: (
    <>
      <path d="M78 22a40 40 0 1 0 22 52A32 32 0 0 1 78 22z" fill="#ffd23f" {...s} />
      <path d="M52 66c4 4 12 4 16 0" fill="none" {...s} />
      <path d="M46 56q3-3 6 0M66 56q3-3 6 0" fill="none" {...s} strokeWidth={3} />
      <Sparkle x={96} y={30} />
      <Sparkle x={24} y={24} r={5} />
      <Sparkle x={100} y={96} r={4} />
    </>
  ),
  repeat: (
    <>
      <rect x="18" y="34" width="84" height="54" rx="9" fill="#7c5cff" {...s} />
      <path d="M18 50h84" stroke={INK} strokeWidth={8} />
      <rect x="28" y="66" width="26" height="10" rx="3" fill="#ffb547" {...s} strokeWidth={3} />
      <g className="w-spin" style={{ transformOrigin: "88px 92px" }}>
        <circle cx="88" cy="92" r="18" fill="#d9f56b" {...s} />
        <path d="M80 88a9 9 0 0 1 15-4M96 96a9 9 0 0 1-15 4" fill="none" {...s} strokeWidth={3} />
        <path d="M95 79v6h-6M81 105v-6h6" fill="none" {...s} strokeWidth={3} />
      </g>
    </>
  ),
  bag: (
    <>
      <path d="M24 44h72l-6 58H30z" fill="#ffb547" {...s} />
      <path d="M44 52V36a16 16 0 0 1 32 0v16" fill="none" {...s} />
      <circle cx="44" cy="54" r="3" fill={INK} />
      <circle cx="76" cy="54" r="3" fill={INK} />
      <path d="M50 76c4 6 16 6 20 0" fill="none" {...s} />
      <Sparkle x={104} y={30} />
      <Sparkle x={16} y={88} r={5} />
    </>
  ),
  lens: (
    <>
      <path d="M74 74l26 26" stroke={INK} strokeWidth={12} strokeLinecap="round" />
      <circle cx="50" cy="50" r="30" fill="#fff" {...s} />
      <circle cx="50" cy="50" r="30" fill="#7c5cff" opacity={0.25} />
      <path d="M36 40a16 16 0 0 1 12-8" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" />
      <Sparkle x={100} y={22} />
    </>
  ),
  party: (
    <>
      <path d="M22 100l22-62 40 40z" fill="#ffb547" {...s} />
      <path d="M33 70l16 16M28 84l8 8" {...s} strokeWidth={3} />
      <path d="M70 34c6-10 16-12 22-6M82 54c10-2 18 4 18 12" fill="none" {...s} className="w-twinkle" />
      <circle cx="96" cy="20" r="5" fill="#ff5c8a" {...s} strokeWidth={2.5} />
      <circle cx="62" cy="18" r="4" fill="#d9f56b" {...s} strokeWidth={2.5} />
      <Sparkle x={104} y={88} />
      <Sparkle x={50} y={30} r={5} />
    </>
  ),
};

/** One slide illustration: pops in, then floats gently. */
export function Art({ name, size = 112 }: { name: ArtName; size?: number }) {
  return (
    <div className="w-pop" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 120 120" width={size} height={size} className="w-float overflow-visible">
        {ART[name]}
      </svg>
    </div>
  );
}

/** Soft shapes drifting behind a slide, placed differently on each slide. */
export function Decor({ seed, color }: { seed: number; color: string }) {
  const shapes = [
    { d: "M0 0a20 20 0 1 0 0.1 0z", x: 8, y: 14, k: 1.4 },
    { d: "M0-18l5 13 13 5-13 5-5 13-5-13-13-5 13-5z", x: 82, y: 10, k: 1 },
    { d: "M-20 0q10-14 20 0t20 0", x: 76, y: 82, k: 1.2, line: true },
    { d: "M0 0a12 12 0 1 0 0.1 0z", x: 14, y: 78, k: 1, ring: true },
    { d: "M-12-12h24v24h-24z", x: 88, y: 46, k: 0.8 },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {shapes.map((sh, i) => {
        const x = (sh.x + seed * 17 * (i % 2 ? 1 : -1) + 100) % 100;
        const y = (sh.y + seed * 11 * (i % 3 ? 1 : -1) + 100) % 100;
        return (
          <svg
            key={i}
            viewBox="-30 -30 60 60"
            className="w-drift absolute"
            style={{ left: `${x}%`, top: `${y}%`, width: 56 * sh.k, height: 56 * sh.k, animationDelay: `${-i * 2.3}s`, opacity: 0.18 }}
          >
            <path
              d={sh.d}
              fill={sh.line || sh.ring ? "none" : color}
              stroke={sh.line || sh.ring ? color : "none"}
              strokeWidth={sh.line || sh.ring ? 5 : 0}
              strokeLinecap="round"
            />
          </svg>
        );
      })}
    </div>
  );
}

const CONFETTI = ["#ffb547", "#d9f56b", "#ffa6d5", "#19c39a", "#ffffff", "#ff5c8a"];

/** Confetti falling over the last slide. `still` scatters it in place for a saved image. */
export function Confetti({ still = false }: { still?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className="w-confetti absolute top-0 block"
          style={{
            ...(still && { top: `${(i * 53) % 96}%`, transform: `rotate(${(i * 67) % 360}deg)` }),
            left: `${(i * 37) % 100}%`,
            width: i % 3 ? 8 : 6,
            height: i % 3 ? 14 : 6,
            borderRadius: i % 3 ? 2 : 9,
            background: CONFETTI[i % CONFETTI.length],
            border: `1.5px solid ${INK}`,
            animationDelay: `${(i % 7) * 0.35}s`,
            animationDuration: `${2.6 + (i % 5) * 0.4}s`,
          }}
        />
      ))}
    </div>
  );
}
