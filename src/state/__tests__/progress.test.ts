import { describe, expect, it } from 'vitest';
import { createProgressStore, mergeRecord, ScoreRecord, starsFor } from '../progress';

const rec = (over: Partial<ScoreRecord> = {}): ScoreRecord => ({
  levelId: 'level-01',
  gateCount: 2,
  stars: 2,
  hintUsed: false,
  timestamp: 1,
  ...over,
});

describe('starsFor', () => {
  it('3 for beating par, 2 for meeting, 1 otherwise', () => {
    expect(starsFor(1, 2)).toBe(3);
    expect(starsFor(2, 2)).toBe(2);
    expect(starsFor(3, 2)).toBe(1);
  });
});

describe('mergeRecord', () => {
  it('takes the incoming record when there is no prior', () => {
    const r = rec();
    expect(mergeRecord(undefined, r)).toBe(r);
  });

  it('keeps more stars', () => {
    const prev = rec({ stars: 2, gateCount: 2 });
    const next = rec({ stars: 3, gateCount: 1 });
    expect(mergeRecord(prev, next).stars).toBe(3);
  });

  it('breaks star ties by fewer gates', () => {
    const prev = rec({ stars: 2, gateCount: 3 });
    const next = rec({ stars: 2, gateCount: 2 });
    expect(mergeRecord(prev, next).gateCount).toBe(2);
  });

  it('does not regress to a worse result', () => {
    const prev = rec({ stars: 3, gateCount: 1 });
    const next = rec({ stars: 1, gateCount: 5 });
    expect(mergeRecord(prev, next)).toMatchObject({ stars: 3, gateCount: 1 });
  });

  it('clears hintUsed once the player has solved it hint-free at least once', () => {
    // A single hint-free solve clears the flag (achievement-style).
    expect(mergeRecord(rec({ hintUsed: true }), rec({ hintUsed: false })).hintUsed).toBe(false);
    // Every recorded solve used a hint → stays flagged.
    expect(mergeRecord(rec({ hintUsed: true }), rec({ hintUsed: true })).hintUsed).toBe(true);
  });
});

/** Minimal in-memory Storage stub. */
function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe('createProgressStore', () => {
  it('saves, retrieves, and keeps the best across instances', () => {
    const storage = fakeStorage();
    const store = createProgressStore(storage);
    store.save(rec({ stars: 1, gateCount: 5 }));
    store.save(rec({ stars: 3, gateCount: 1 }));
    expect(store.get('level-01')).toMatchObject({ stars: 3, gateCount: 1 });

    // A fresh instance reads the persisted data back.
    const reopened = createProgressStore(storage);
    expect(reopened.get('level-01')).toMatchObject({ stars: 3, gateCount: 1 });
    expect(reopened.all()['level-01'].stars).toBe(3);
  });

  it('clear() wipes saved progress and persists the wipe', () => {
    const storage = fakeStorage();
    const store = createProgressStore(storage);
    store.save(rec({ stars: 3 }));
    store.clear();
    expect(store.all()).toEqual({});
    expect(createProgressStore(storage).all()).toEqual({});
  });

  it('falls back to memory when storage is unavailable', () => {
    const store = createProgressStore(null);
    const saved = store.save(rec({ stars: 2 }));
    expect(saved.stars).toBe(2);
    expect(store.get('level-01')?.stars).toBe(2);
  });

  it('ignores corrupt persisted data', () => {
    const storage = fakeStorage();
    storage.setItem('signal-network:progress:v1', '{ not json');
    const store = createProgressStore(storage);
    expect(store.all()).toEqual({});
  });
});
