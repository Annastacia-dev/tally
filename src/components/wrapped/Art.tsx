// Artwork for the Wrapped slides: chunky shaded objects and wide ribbons on a
// dark stage. Colours are fixed, since the slides look the same in light and
// dark mode. Everything is drawn here, so there are no image files to load.

export const INK = "#0b0a12";
export const CREAM = "#fbeedb";
export const LILAC = "#dcc7fb";
export const LIME = "#b4ec8c";
export const GOLD = "#ffb93f";

export type ArtName = "phone" | "wallet" | "trophy" | "heart" | "receipt" | "calendar" | "sun" | "moon" | "cards" | "bag" | "lens";
export type Tone = "green" | "violet" | "gold";

const RIBBON: Record<Tone, { light: string; mid: string; deep: string }> = {
  green: { light: "#9be37c", mid: "#22a45c", deep: "#0a5a34" },
  violet: { light: "#cdb0ff", mid: "#8657f0", deep: "#41229a" },
  gold: { light: "#ffdc83", mid: "#f29a2b", deep: "#a3480f" },
};

/** Small fixed random numbers, so the server and the browser draw the same speckles. */
function speckles(count: number, size: number) {
  let n = 7;
  const next = () => (n = (n * 16807) % 2147483647) / 2147483647;
  next();
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * size * 10) / 10,
    y: Math.round(next() * size * 10) / 10,
    r: Math.round((0.25 + next() * 0.5) * 100) / 100,
  }));
}
const DOTS = speckles(260, 60);

function Grad({ id, from, to, mid }: { id: string; from: string; to: string; mid?: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stopColor={from} />
      {mid && <stop offset="0.5" stopColor={mid} />}
      <stop offset="1" stopColor={to} />
    </linearGradient>
  );
}

/** Gradients shared by every drawing. Rendered once inside the stage. */
export function ArtDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <Grad id="wg-green" from="#4fd088" mid="#1f9d58" to="#0d6a3b" />
        <Grad id="wg-deep" from="#12613a" to="#07331f" />
        <Grad id="wg-gold" from="#ffe394" mid="#f9b233" to="#c9770f" />
        <Grad id="wg-brown" from="#c97a14" to="#8a4a08" />
        <Grad id="wg-lilac" from="#e3d0ff" mid="#a97cf8" to="#6a3be0" />
        <Grad id="wg-plum" from="#5d33c4" to="#321679" />
        <Grad id="wg-cream" from="#fffaf1" to="#ecd9bd" />
        <Grad id="wg-pink" from="#ffb3d4" mid="#fb6aa6" to="#c92d70" />
      </defs>
    </svg>
  );
}

const shine = { fill: "none", stroke: "#fff", strokeLinecap: "round" as const, opacity: 0.55 };

function Coin({ x, y, r = 20, delay = 0 }: { x: number; y: number; r?: number; delay?: number }) {
  return (
    <g className="w-bob" style={{ animationDelay: `${delay}s` }}>
      <circle cx={x + r * 0.16} cy={y + r * 0.12} r={r} fill="url(#wg-brown)" />
      <circle cx={x} cy={y} r={r} fill="url(#wg-gold)" />
      <circle cx={x} cy={y} r={r * 0.68} fill="none" stroke="#b86a0c" strokeWidth={r * 0.12} opacity={0.6} />
      <path d={`M${x - r * 0.74} ${y - r * 0.3}A${r * 0.8} ${r * 0.8} 0 0 1 ${x - r * 0.2} ${y - r * 0.77}`} {...shine} strokeWidth={r * 0.13} />
    </g>
  );
}

const STAR = "M100 46l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z";

const ART: Record<ArtName, React.ReactNode> = {
  phone: (
    <g transform="rotate(11 100 100)">
      <rect x="54" y="6" width="104" height="190" rx="21" fill="url(#wg-deep)" />
      <rect x="44" y="2" width="104" height="190" rx="21" fill="url(#wg-green)" />
      <rect x="49" y="7" width="94" height="180" rx="17" fill={INK} />
      <rect x="53" y="11" width="86" height="172" rx="14" fill="url(#wg-cream)" />
      <rect x="82" y="17" width="28" height="7" rx="3.5" fill={INK} />
      {/* Tally marks: four strokes and a slash. */}
      <g stroke={INK} strokeWidth="7" strokeLinecap="round">
        <path d="M74 55v38M88 55v38M102 55v38M116 55v38" />
        <path d="M65 87l62-26" stroke="#7c4df0" strokeWidth="8" />
      </g>
      <rect x="62" y="112" width="68" height="17" rx="8" fill="#1f9d58" />
      <rect x="62" y="135" width="50" height="17" rx="8" fill="#a97cf8" />
      <rect x="62" y="158" width="32" height="17" rx="8" fill="#f9b233" />
    </g>
  ),
  wallet: (
    <>
      <Coin x={80} y={48} r={24} />
      <Coin x={124} y={34} r={24} delay={0.35} />
      <path d="M46 70l108-16q14-2 16 11l10 78H48z" fill="url(#wg-deep)" />
      <path d="M22 84q-2-13 12-14l112-8q14-1 16 13l11 84q1 13-12 15L48 185q-13 1-15-12z" fill="url(#wg-green)" />
      <path d="M33 92l112-9q7 0 8 7l10 70q0 7-7 8l-104 8q-7 0-8-7z" fill="none" stroke="#b6f0c8" strokeWidth="2" strokeDasharray="6 5" opacity={0.6} />
      <path d="M118 108l60-6q10 0 12 10l3 20q0 10-10 11l-58 5q-18-1-20-18-1-19 13-22z" fill="url(#wg-deep)" />
      <path d="M116 104l60-6q10 0 12 10l3 20q0 10-10 11l-58 5q-18-1-20-18-1-19 13-22z" fill="#23a860" />
      <circle cx="126" cy="124" r="9" fill="url(#wg-gold)" />
      <path d="M34 82q2-5 9-5l40-3" {...shine} strokeWidth="4" />
    </>
  ),
  trophy: (
    <>
      <path d="M58 46H30c-4 34 12 54 40 56M142 46h28c4 34-12 54-40 56" fill="none" stroke="url(#wg-brown)" strokeWidth="13" strokeLinecap="round" />
      <path d="M86 112h28l6 44H80z" fill="url(#wg-brown)" />
      <path d="M50 24h100v38c0 36-20 60-50 60S50 98 50 62z" fill="url(#wg-gold)" />
      <ellipse cx="100" cy="24" rx="50" ry="10" fill="#b86a0c" />
      <ellipse cx="100" cy="22" rx="43" ry="6" fill="#713d05" />
      <path d={STAR} fill="#fff6dc" />
      <path d="M62 44v20c0 14 4 24 10 32" {...shine} strokeWidth="6" />
      <rect x="58" y="150" width="84" height="36" rx="9" fill="url(#wg-plum)" />
      <rect x="58" y="146" width="84" height="32" rx="9" fill="url(#wg-lilac)" />
      <rect x="76" y="156" width="48" height="11" rx="5.5" fill="#fff" opacity={0.6} />
    </>
  ),
  heart: (
    <g className="w-beat" style={{ transformOrigin: "100px 100px" }}>
      <path d="M108 184C56 148 30 118 30 84c0-25 18-43 41-43 16 0 29 8 37 23 8-15 21-23 37-23 23 0 41 18 41 43 0 34-26 64-78 100z" fill="#8c1a4c" />
      <path d="M100 176C48 140 22 110 22 76c0-25 18-43 41-43 16 0 29 8 37 23 8-15 21-23 37-23 23 0 41 18 41 43 0 34-26 64-78 100z" fill="url(#wg-pink)" />
      <path d="M40 80c0-16 9-28 23-29" {...shine} strokeWidth="9" />
      <path d="M42 98l2 5" {...shine} strokeWidth="9" />
    </g>
  ),
  receipt: (
    <>
      <g transform="rotate(-7 100 100)">
        <path d="M56 18h104v158l-13-11-13 11-13-11-13 11-13-11-13 11-13-11-13 11z" fill="#b99f7a" />
        <path d="M46 12h104v158l-13-11-13 11-13-11-13 11-13-11-13 11-13-11-13 11z" fill="url(#wg-cream)" />
        <g strokeLinecap="round" strokeWidth="7">
          <path d="M62 36h44" stroke={INK} />
          <path d="M62 58h30M124 58h10M62 76h38M124 76h10M62 94h24M124 94h10" stroke="#cdb894" />
        </g>
        <rect x="60" y="112" width="76" height="28" rx="9" fill="url(#wg-lilac)" />
        <path d="M72 126h30M118 126h6" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      </g>
      <Coin x={158} y={146} r={29} />
      <Coin x={44} y={168} r={19} delay={0.4} />
    </>
  ),
  calendar: (
    <g transform="rotate(6 100 100)">
      <rect x="30" y="36" width="152" height="146" rx="23" fill="url(#wg-plum)" />
      <rect x="20" y="30" width="152" height="146" rx="23" fill="url(#wg-cream)" />
      <path d="M20 74V53q0-23 23-23h106q23 0 23 23v21z" fill="url(#wg-lilac)" />
      <path d="M60 16v30M132 16v30" stroke={INK} strokeWidth="12" strokeLinecap="round" />
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect key={`${row}${col}`} x={38 + col * 31} y={88 + row * 27} width="21" height="18" rx="6" fill={row === 1 && col === 2 ? "#1f9d58" : "#dcc8a8"} />
        )),
      )}
    </g>
  ),
  sun: (
    <>
      <g className="w-spin" style={{ transformOrigin: "100px 100px" }}>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M90 38l10-32 10 32z" fill="url(#wg-gold)" transform={`rotate(${i * 30} 100 100)`} />
        ))}
      </g>
      <circle cx="104" cy="105" r="55" fill="url(#wg-brown)" />
      <circle cx="100" cy="100" r="55" fill="url(#wg-gold)" />
      <path d="M60 90c4-18 14-27 29-31" {...shine} strokeWidth="8" />
    </>
  ),
  moon: (
    <>
      <path d="M134 26a78 78 0 1 0 46 104A62 62 0 0 1 134 26z" fill="url(#wg-brown)" />
      <path d="M126 20a78 78 0 1 0 46 104A62 62 0 0 1 126 20z" fill="url(#wg-gold)" />
      <circle cx="66" cy="104" r="11" fill="#c9770f" opacity={0.5} />
      <circle cx="96" cy="144" r="8" fill="#c9770f" opacity={0.5} />
      <circle cx="62" cy="140" r="5" fill="#c9770f" opacity={0.5} />
      <path d="M40 92c3-20 13-34 27-42" {...shine} strokeWidth="7" />
    </>
  ),
  cards: (
    <>
      <g transform="rotate(12 100 90)">
        <rect x="32" y="30" width="146" height="94" rx="16" fill="url(#wg-gold)" />
      </g>
      <g transform="rotate(-2 100 100)">
        <rect x="24" y="52" width="146" height="94" rx="16" fill="url(#wg-lilac)" />
      </g>
      <g transform="rotate(-14 100 120)">
        <rect x="24" y="80" width="150" height="96" rx="16" fill="url(#wg-deep)" />
        <rect x="18" y="74" width="150" height="96" rx="16" fill="url(#wg-green)" />
        <rect x="34" y="92" width="28" height="21" rx="5" fill="url(#wg-gold)" />
        <path d="M36 134h62M36 150h34" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity={0.8} />
        <circle cx="130" cy="146" r="12" fill="#fff" opacity={0.85} />
        <circle cx="145" cy="146" r="12" fill="#fff" opacity={0.45} />
      </g>
    </>
  ),
  bag: (
    <>
      <path d="M78 72V52a30 30 0 0 1 60 0v20" fill="none" stroke="#07331f" strokeWidth="8" />
      <path d="M150 66l24 4 12 106-30 10z" fill="url(#wg-deep)" />
      <path d="M36 66h116q6 0 6 6l8 106q0 8-8 8H26q-8 0-8-8l12-106q0-6 6-6z" fill="url(#wg-green)" />
      <path d="M62 82V56a31 31 0 0 1 62 0v26" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <circle cx="62" cy="86" r="7" fill={INK} />
      <circle cx="124" cy="86" r="7" fill={INK} />
      <path d="M42 82l-6 56" {...shine} strokeWidth="6" />
    </>
  ),
  lens: (
    <>
      <path d="M130 130l46 46" stroke="#321679" strokeWidth="27" strokeLinecap="round" />
      <path d="M126 126l46 46" stroke="url(#wg-lilac)" strokeWidth="23" strokeLinecap="round" />
      <circle cx="88" cy="88" r="68" fill="url(#wg-deep)" />
      <circle cx="82" cy="82" r="68" fill="url(#wg-green)" />
      <circle cx="82" cy="82" r="51" fill="url(#wg-cream)" />
      <path d="M62 64v36M76 64v36M90 64v36M104 64v36" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M52 95l62-26" stroke="#7c4df0" strokeWidth="8" strokeLinecap="round" />
    </>
  ),
};

/** A spiky burst, used behind a drawing to make it pop. */
export function Burst({ color, className = "" }: { color: string; className?: string }) {
  const points = Array.from({ length: 32 }, (_, i) => {
    const r = i % 2 ? 74 : 98;
    const a = (i / 32) * Math.PI * 2;
    return `${(100 + Math.cos(a) * r).toFixed(1)},${(100 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 200 200" className={`w-spin ${className}`} aria-hidden>
      <polygon points={points} fill={color} strokeLinejoin="round" />
    </svg>
  );
}

/** Three short strokes flicking out from a corner. */
export function Flick({ color = LIME, className = "" }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={`w-twinkle ${className}`} aria-hidden>
      <path d="M46 26L40 6M32 34L14 18M26 48L6 44" stroke={color} strokeWidth="7" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** One drawing: pops in, then floats gently. Size it with a width class. */
export function Art({ name, className = "" }: { name: ArtName; className?: string }) {
  return (
    <div className={`w-pop pointer-events-none aspect-square ${className}`} aria-hidden>
      <svg viewBox="0 0 200 200" className="w-float h-full w-full overflow-visible">
        {ART[name]}
      </svg>
    </div>
  );
}

// Ribbon routes over a 360 by 640 card. Each slide gets one of these.
const ROUTES = [
  ["M250 -60C190 90 420 140 330 270S120 330 130 470S330 560 420 500", "M-60 600C40 520 110 620 190 700"],
  ["M-60 90C60 20 150 130 270 70S390 -40 430 30", "M420 360C300 330 330 500 210 540S20 500 -60 620"],
  ["M420 120C310 60 260 190 330 290S420 470 300 560S60 590 -50 700", "M-60 40C0 110 60 50 70 -50"],
  ["M-60 250C50 180 80 60 210 50S380 130 430 60", "M-50 560C70 470 170 640 280 560S380 420 430 450"],
];

/**
 * Wide ribbons sweeping across the card, drawn in as the slide opens. The
 * second pass of fine dots gives the grainy, printed look.
 */
export function Ribbons({ route, tone }: { route: number; tone: Tone }) {
  const c = RIBBON[tone];
  return (
    <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="wr-a" gradientUnits="userSpaceOnUse" x1="360" y1="0" x2="60" y2="640">
          <stop offset="0" stopColor={c.deep} />
          <stop offset="0.35" stopColor={c.mid} />
          <stop offset="0.6" stopColor={c.deep} />
          <stop offset="1" stopColor={c.mid} />
        </linearGradient>
        <linearGradient id="wr-fade" gradientUnits="userSpaceOnUse" x1="360" y1="60" x2="40" y2="620">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.9" />
        </linearGradient>
        <pattern id="wr-dots" width="60" height="60" patternUnits="userSpaceOnUse">
          {DOTS.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={c.light} />
          ))}
        </pattern>
        <mask id="wr-mask" maskUnits="userSpaceOnUse" x="-80" y="-80" width="520" height="800">
          <rect x="-80" y="-80" width="520" height="800" fill="url(#wr-fade)" />
        </mask>
      </defs>
      {ROUTES[route % ROUTES.length].map((path, i) => (
        <g key={path} fill="none" strokeWidth={i ? 58 : 74}>
          <path d={path} pathLength={1} className="w-draw" stroke="url(#wr-a)" style={{ animationDelay: `${i * 0.25}s` }} />
          <g mask="url(#wr-mask)">
            <path d={path} pathLength={1} className="w-draw" stroke="url(#wr-dots)" style={{ animationDelay: `${i * 0.25}s` }} />
          </g>
        </g>
      ))}
    </svg>
  );
}

export type Part = { name: string; value: number; color: string };

/** A donut chart that sweeps open. The parts should add up to the whole. */
export function Donut({ parts, width = 22, className = "", children }: { parts: Part[]; width?: number; className?: string; children?: React.ReactNode }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + p.value, 0) / total);
  return (
    <div className={`relative aspect-square ${className}`}>
      <svg viewBox="0 0 100 100" className="w-turn h-full w-full" aria-hidden>
        <g transform="rotate(-90 50 50)" fill="none" strokeWidth={width}>
          {parts.map((p, i) => (
            <circle key={p.name} cx="50" cy="50" r={50 - width / 2} pathLength={100} stroke={p.color} strokeDasharray={`${(p.value / total) * 100} 100`} strokeDashoffset={-starts[i] * 100} />
          ))}
        </g>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

const CONFETTI = [GOLD, LIME, LILAC, "#22a45c", "#ffffff", "#fb6aa6"];

/** Confetti falling over the last slide. `still` scatters it in place for a saved image. */
export function Confetti({ still = false }: { still?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 26 }, (_, i) => (
        <span
          key={i}
          className="w-confetti absolute top-0 block"
          style={{
            ...(still && { top: `${(i * 53) % 96}%`, transform: `rotate(${(i * 67) % 360}deg)` }),
            left: `${(i * 37) % 100}%`,
            width: i % 3 ? 7 : 6,
            height: i % 3 ? 13 : 6,
            borderRadius: i % 3 ? 2 : 9,
            background: CONFETTI[i % CONFETTI.length],
            animationDelay: `${(i % 7) * 0.35}s`,
            animationDuration: `${2.6 + (i % 5) * 0.4}s`,
          }}
        />
      ))}
    </div>
  );
}
