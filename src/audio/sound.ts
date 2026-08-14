/**
 * Sound — small but present, per the spec. Every effect is synthesized with the
 * Web Audio API (no asset files, so the bundle stays tiny and fully offline).
 * All output is optional behind a persisted mute toggle and is created lazily on
 * the first user gesture to satisfy browser autoplay policies.
 *
 * Kept out of `sim/` and `render/`: this is an app-level side effect the store
 * pokes at semantic moments. Never blocks a milestone — if Web Audio is missing
 * the whole module no-ops.
 */

const MUTE_KEY = 'signal-network:muted:v1';
const MASTER = 0.16;

/** Placement pitch per component type. */
const PLACE_FREQ: Record<string, number> = {
  NOT: 160,
  AND: 200,
  OR: 240,
  NAND: 180,
  DFF: 300,
  CLOCK: 360,
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = loadMuted();

function loadMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Create/resume the audio graph. Safe to call repeatedly; call from a gesture. */
function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** One enveloped tone. `t` is an offset (s) from now for sequencing. */
function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  t = 0,
  gain = 1,
): void {
  if (muted) return;
  const ac = ensure();
  if (!ac || !master) return;
  const start = ac.currentTime + t;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  // fast attack, exponential-ish decay via linear ramp to ~0
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** A short frequency glide (used for the failure buzz). */
function sweep(from: number, to: number, dur: number, type: OscillatorType = 'sawtooth'): void {
  if (muted) return;
  const ac = ensure();
  if (!ac || !master) return;
  const start = ac.currentTime;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + dur);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(0.7, start + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

export const sound = {
  isMuted: (): boolean => muted,

  setMuted(next: boolean): void {
    muted = next;
    try {
      globalThis.localStorage?.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // best-effort
    }
    if (!next) ensure(); // warm the context on unmute (called from a gesture)
  },

  /** Prime the audio context from a user gesture (first tap/click). */
  unlock(): void {
    if (!muted) ensure();
  },

  // Each component gets its own placement pitch, so building has a little melody.
  place: (type?: string) => tone(PLACE_FREQ[type ?? ''] ?? 180, 0.06, 'square', 0, 0.5),
  connect: () => {
    tone(440, 0.06, 'triangle', 0, 0.5);
    tone(660, 0.07, 'triangle', 0.05, 0.5);
  },
  gateFire: () => tone(240, 0.05, 'sawtooth', 0, 0.35),
  tick: () => tone(1200, 0.03, 'square', 0, 0.25),
  error: () => tone(140, 0.12, 'square', 0, 0.4),

  fail: () => sweep(220, 110, 0.28),

  levelComplete: () => {
    // Ascending major arpeggio fanfare: C5 E5 G5 C6.
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, 'triangle', i * 0.09, 0.7));
  },
};
