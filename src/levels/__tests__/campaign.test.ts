import { describe, expect, it } from 'vitest';
import { LEVELS, getLevel, loadLevels } from '../index';
import { SOLUTIONS } from '../__solutions__';
import { gateCount, validate, withinPalette } from '../../sim/circuit';
import { verify } from '../../sim/verify';

const EXPECTED_ORDER = [
  ['level-01', 'Comms relay'],
  ['level-02', 'Power split'],
  ['level-03', 'Backup light'],
  ['level-04', 'Airlock'],
  ['level-05', 'Fire alarm'],
  ['level-06', 'One-way door'],
  ['level-07', 'Reactor start'],
  ['level-08', 'Single dock'],
  ['level-09', 'Rationing'],
  ['level-10', 'The lock'],
  ['level-11', 'Memory'],
  ['level-12', 'Toggle'],
  ['level-13', 'Latch'],
  ['level-14', 'Double-check'],
  ['level-15', 'Ignition'],
  ['level-16', 'Counter'],
  ['level-17', 'Beacon'],
  ['adv-01', 'Multiplexer'],
  ['adv-02', 'Majority'],
  ['adv-03', 'Agreement'],
  ['adv-04', 'Only NANDs: OR'],
  ['adv-05', 'Only NANDs: XOR'],
  ['adv-06', 'Full adder'],
  ['adv-07', 'Watchword'],
  ['adv-08', 'Serial adder'],
  ['adv-09', 'Parity keeper'],
  ['adv-10', 'Checksum'],
  ['adv-11', 'Passphrase'],
  ['adv-12', 'Comparator'],
  ['adv-13', 'Gray counter'],
] as const;

describe('campaign registry', () => {
  it('loads every campaign level in order', () => {
    expect(LEVELS).toHaveLength(EXPECTED_ORDER.length);
    expect(LEVELS.map((l) => [l.id, l.title])).toEqual(EXPECTED_ORDER.map((e) => [e[0], e[1]]));
  });

  it('every level id is unique', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('getLevel finds by id and returns undefined otherwise', () => {
    expect(getLevel('level-06')?.title).toBe('One-way door');
    expect(getLevel('nope')).toBeUndefined();
  });

  it('loadLevels throws with a descriptive message on a malformed level', () => {
    expect(() => loadLevels([{ id: 'broken' }])).toThrow(/invalid level at index 0/);
  });
});

describe('reference solutions (level QA)', () => {
  it('has a solution for every level and no extras', () => {
    expect(Object.keys(SOLUTIONS).sort()).toEqual(LEVELS.map((l) => l.id).sort());
  });

  for (const level of LEVELS) {
    describe(level.id, () => {
      const circuit = SOLUTIONS[level.id]();

      it('is a valid circuit', () => {
        expect(validate(circuit)).toEqual({ ok: true, errors: [] });
      });

      it('passes every test case', () => {
        const r = verify(circuit, level);
        expect(r.pass).toBe(true);
      });

      it('fits within the level palette', () => {
        expect(withinPalette(circuit, level.palette)).toEqual({ ok: true, over: [] });
      });

      it('meets parGates (par is achievable)', () => {
        expect(gateCount(circuit)).toBeLessThanOrEqual(level.parGates);
      });
    });
  }
});
