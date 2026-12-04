// Money sounds for Wrapped, made in the browser with the Web Audio API, so
// there are no audio files to host or license: coin clinks, a cash register
// "cha-ching", coin showers, a whoosh between slides, a closing fanfare and a
// soft background tune. Nothing plays until the user turns sound on.

export type Sfx = "chime" | "coins" | "chaChing" | "coinRoll" | "bars" | "whoosh" | "register" | "finale";

type Ctx = AudioContext;

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note to Hz

export class WrappedSound {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;

  /** Must be called from a tap or click, so the browser lets audio start. */
  start() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    void this.ctx.resume();
  }

  stop() {
    this.stopMusic();
    void this.ctx?.suspend();
  }

  close() {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }

  // ---------- building blocks ----------

  private tone(freq: number, at: number, dur: number, { type = "sine" as OscillatorType, vol = 0.3, attack = 0.005, to = this.master as AudioNode } = {}) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private noise(at: number, dur: number, { vol = 0.2, from = 400, to = 4000, q = 1 } = {}) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(at);
  }

  /** One coin: two bright pings, the classic coin pick-up. */
  private coin(at: number, pitch = 1, vol = 0.22) {
    this.tone(1975 * pitch, at, 0.09, { type: "square", vol: vol * 0.5 });
    this.tone(2637 * pitch, at + 0.07, 0.35, { type: "square", vol: vol * 0.5 });
    this.tone(2637 * pitch * 2, at + 0.07, 0.25, { vol: vol * 0.3 });
  }

  /** A coin landing on a table: a metallic ring of off-tune partials. */
  private clink(at: number, pitch = 1, vol = 0.18) {
    for (const [ratio, v, d] of [
      [1, 1, 0.5],
      [2.76, 0.6, 0.35],
      [5.4, 0.4, 0.2],
      [8.93, 0.25, 0.12],
    ]) {
      this.tone(2200 * pitch * ratio, at, d, { vol: vol * v });
    }
  }

  // ---------- effects ----------

  play(sfx: Sfx) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.02;
    switch (sfx) {
      case "chime": // a sparkly hello
        [72, 76, 79, 84, 88].forEach((n, i) => this.tone(NOTE(n), t + i * 0.07, 0.6, { type: "triangle", vol: 0.12 }));
        break;
      case "coins": // a handful of coins dropping
        for (let i = 0; i < 6; i++) this.clink(t + i * 0.08 + Math.random() * 0.04, 0.8 + Math.random() * 0.5, 0.12);
        this.coin(t + 0.55, 1, 0.18);
        break;
      case "coinRoll": // coins counted out, slowing down like the numbers
        for (let i = 0, at = 0; i < 14; i++, at += 0.04 + i * 0.012) this.clink(t + at, 1 + (i % 3) * 0.12, 0.09);
        this.coin(t + 1.3, 1.06, 0.2);
        break;
      case "chaChing": // cash register: bell, then the drawer
        this.tone(NOTE(88), t, 0.12, { type: "triangle", vol: 0.18 });
        this.clink(t + 0.12, 1.2, 0.22);
        this.clink(t + 0.2, 1.5, 0.2);
        this.noise(t + 0.3, 0.18, { vol: 0.25, from: 300, to: 120, q: 0.7 });
        this.tone(110, t + 0.32, 0.15, { type: "triangle", vol: 0.25 });
        break;
      case "bars": // a rising pluck per month bar
        for (let i = 0; i < 12; i++) this.tone(NOTE(60 + [0, 2, 4, 7, 9, 12][i % 6] + Math.floor(i / 6) * 12), t + 0.3 + i * 0.05, 0.25, { type: "triangle", vol: 0.1 });
        this.coin(t + 1.1, 1.2, 0.16);
        break;
      case "register": // till beeps as items are rung up
        for (let i = 0; i < 4; i++) this.tone(1568, t + 0.3 + i * 0.14, 0.07, { type: "square", vol: 0.07 });
        this.coin(t + 0.95, 1, 0.16);
        break;
      case "whoosh":
        this.noise(t, 0.35, { vol: 0.12, from: 500, to: 3000, q: 0.8 });
        break;
      case "finale": // fanfare, pops and a shower of coins
        [60, 64, 67, 72].forEach((n, i) => {
          this.tone(NOTE(n), t + i * 0.12, 0.3, { type: "sawtooth", vol: 0.07 });
          this.tone(NOTE(n + 12), t + i * 0.12, 0.3, { type: "triangle", vol: 0.08 });
        });
        [72, 76, 79].forEach((n) => this.tone(NOTE(n), t + 0.5, 1.2, { type: "triangle", vol: 0.1 }));
        for (let i = 0; i < 5; i++) this.noise(t + 0.5 + i * 0.09, 0.06, { vol: 0.3, from: 2000, to: 800, q: 2 });
        for (let i = 0; i < 16; i++) this.clink(t + 0.7 + i * 0.06 + Math.random() * 0.05, 0.8 + Math.random() * 0.7, 0.08);
        this.coin(t + 1.8, 1.12, 0.2);
        break;
    }
  }

  // ---------- background tune ----------

  /** A soft, looping marimba-like tune over four chords. */
  startMusic() {
    if (!this.ctx || this.timer) return;
    this.music = this.ctx.createGain();
    this.music.gain.value = 0.0001;
    this.music.gain.exponentialRampToValueAtTime(0.5, this.ctx.currentTime + 1.5);
    this.music.connect(this.master!);
    this.nextBeat = this.ctx.currentTime + 0.1;
    const step = 60 / 104 / 2; // eighth notes at 104 bpm
    // C, G, A minor, F: a bright, familiar loop.
    const chords = [
      [60, 64, 67, 72],
      [55, 59, 62, 67],
      [57, 60, 64, 69],
      [53, 57, 60, 65],
    ];
    const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
    this.timer = setInterval(() => {
      const ctx = this.ctx;
      if (!ctx || !this.music) return;
      while (this.nextBeat < ctx.currentTime + 0.2) {
        const bar = Math.floor(this.beat / 8) % chords.length;
        const chord = chords[bar];
        const i = this.beat % 8;
        this.tone(NOTE(chord[pattern[i]] + 12), this.nextBeat, 0.35, { type: "sine", vol: 0.07, to: this.music });
        this.tone(NOTE(chord[pattern[i]] + 24), this.nextBeat, 0.12, { type: "triangle", vol: 0.015, to: this.music });
        if (i === 0) this.tone(NOTE(chord[0] - 12), this.nextBeat, 0.9, { type: "triangle", vol: 0.09, to: this.music });
        if (i === 4) this.noise(this.nextBeat, 0.05, { vol: 0.03, from: 6000, to: 9000, q: 1 });
        this.nextBeat += step;
        this.beat += 1;
      }
    }, 60);
  }

  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.music && this.ctx) {
      const g = this.music;
      g.gain.cancelScheduledValues(this.ctx.currentTime);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);
      setTimeout(() => g.disconnect(), 500);
    }
    this.music = null;
  }
}
