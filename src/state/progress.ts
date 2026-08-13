/**
 * Progress & scoring persistence.
 *
 * v1 is client-side (localStorage), but everything goes through the
 * {@link ProgressStore} interface and the score record is shaped for a future
 * backend (POST for leaderboards/histograms) — so swapping storage is a config
 * change, not a rewrite.
 */

export interface ScoreRecord {
  levelId: string;
  /** Gate count of the passing solution (fewer is better). */
  gateCount: number;
  /** 1 = solved, 2 = met par, 3 = beat par. */
  stars: number;
  hintUsed: boolean;
  /** Epoch ms of when this record was set. */
  timestamp: number;
}

/**
 * Stars for a passing solution: 3 for beating par, 2 for meeting it, 1 otherwise.
 */
export function starsFor(gateCount: number, parGates: number): number {
  if (gateCount < parGates) return 3;
  if (gateCount === parGates) return 2;
  return 1;
}

/**
 * Merge a new result into an existing best record. Keeps the better of the two:
 * more stars wins; on a tie, fewer gates wins. `hintUsed` is treated as an
 * achievement flag: it stays true only if EVERY recorded solve used a hint — a
 * single hint-free solve clears it (hence the AND).
 */
export function mergeRecord(prev: ScoreRecord | undefined, next: ScoreRecord): ScoreRecord {
  if (!prev) return next;
  const nextIsBetter =
    next.stars > prev.stars || (next.stars === prev.stars && next.gateCount < prev.gateCount);
  const kept = nextIsBetter ? next : prev;
  return { ...kept, hintUsed: prev.hintUsed && next.hintUsed };
}

export interface ProgressStore {
  all(): Record<string, ScoreRecord>;
  get(levelId: string): ScoreRecord | undefined;
  /** Save a result, keeping the player's best. Returns the stored record. */
  save(record: ScoreRecord): ScoreRecord;
  /** Wipe all saved progress. */
  clear(): void;
}

const STORAGE_KEY = 'signal-network:progress:v1';

/** Guarded access to localStorage (may be absent/blocked, e.g. private mode). */
function safeStorage(): Storage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    const probe = '__sn_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/**
 * A ProgressStore backed by localStorage, with an in-memory fallback when
 * storage is unavailable so the game still runs (progress just won't persist).
 */
export function createProgressStore(storage: Storage | null = safeStorage()): ProgressStore {
  let cache: Record<string, ScoreRecord> = load();

  function load(): Record<string, ScoreRecord> {
    if (!storage) return {};
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, ScoreRecord>) : {};
    } catch {
      return {};
    }
  }

  function persist(): void {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(cache));
    } catch {
      // ignore quota / serialization failures — in-memory cache still valid
    }
  }

  return {
    all: () => ({ ...cache }),
    get: (levelId) => cache[levelId],
    save: (record) => {
      const merged = mergeRecord(cache[record.levelId], record);
      cache = { ...cache, [record.levelId]: merged };
      persist();
      return merged;
    },
    clear: () => {
      cache = {};
      persist();
    },
  };
}
