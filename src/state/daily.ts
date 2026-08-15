/**
 * Daily puzzle: a deterministic random combinational puzzle seeded by the date,
 * so everyone gets the same one each day and it's reproducible. The player must
 * match a truth table they've never seen — pure analysis + golf.
 */

import { Bit, LevelSpec, TestCase } from '../sim/types';

/** Local date as YYYY-MM-DD (the daily's seed). */
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hashStr(s: string): number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i += 1) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/** Small deterministic PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate the puzzle for a given date key. Two or three inputs, one output,
 * a random (non-constant) truth table. The palette is generous — the puzzle is
 * to find the function and then shrink it.
 */
export function dailyLevel(dateKey: string): LevelSpec {
  const rng = mulberry32(hashStr(dateKey));
  const nInputs = rng() < 0.5 ? 2 : 3;
  const inputs = ['A', 'B', 'C'].slice(0, nInputs).map((id) => ({ id, label: id }));
  const rows = 1 << nInputs;

  const bits: Bit[] = Array.from({ length: rows }, () => (rng() < 0.5 ? 1 : 0));
  // Avoid a constant (trivial) table.
  if (bits.every((b) => b === bits[0])) bits[0] = bits[0] === 1 ? 0 : 1;

  const tests: TestCase[] = [];
  for (let m = 0; m < rows; m += 1) {
    const inBits: Record<string, Bit> = {};
    inputs.forEach((t, i) => {
      inBits[t.id] = ((m >> (nInputs - 1 - i)) & 1) as Bit;
    });
    tests.push({ in: inBits, out: { OUT: bits[m] } });
  }

  return {
    id: 'daily',
    title: `Daily · ${dateKey}`,
    brief: 'A fresh puzzle every day — no description, just the table. Match it, then shrink it.',
    inputs,
    outputs: [{ id: 'OUT', label: 'Out' }],
    palette: { NOT: 99, AND: 99, OR: 99, NAND: 99 },
    tests,
    parGates: rows, // a loose golf target: beat it by optimising.
    hint: '',
  };
}

// ---- streak persistence ---------------------------------------------------

const DAILY_KEY = 'signal-network:daily:v1';

export interface DailyState {
  streak: number;
  /** Date key of the most recent solved daily. */
  lastDate: string;
}

export function loadDaily(): DailyState {
  try {
    const raw = globalThis.localStorage?.getItem(DAILY_KEY);
    if (raw) return JSON.parse(raw) as DailyState;
  } catch {
    // fall through
  }
  return { streak: 0, lastDate: '' };
}

function saveDaily(state: DailyState): void {
  try {
    globalThis.localStorage?.setItem(DAILY_KEY, JSON.stringify(state));
  } catch {
    // best-effort
  }
}

/** Yesterday's key relative to a given key. */
function yesterdayOf(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d - 1);
  return todayKey(date);
}

/**
 * Record a solved daily for `today`. Extends the streak if the last solve was
 * yesterday, keeps it if it was already today, otherwise restarts at 1.
 */
export function recordDailySolve(prev: DailyState, today: string): DailyState {
  if (prev.lastDate === today) return prev;
  const streak = prev.lastDate === yesterdayOf(today) ? prev.streak + 1 : 1;
  const next = { streak, lastDate: today };
  saveDaily(next);
  return next;
}
