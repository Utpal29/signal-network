import { describe, expect, it } from 'vitest';
import { CircuitBuilder } from '../../sim/circuit';
import { propagate } from '../../sim/propagate';
import { emptyPulse, sampleWave } from '../animation';

/** A -> NOT -> OUT, travelTime 1. Settle: A=0, NOT=1, OUT=2; duration 2. */
function wave() {
  const b = new CircuitBuilder();
  const a = b.input('A');
  const not = b.gate('NOT');
  const out = b.output('OUT');
  b.wire(a, not);
  b.wire(not, out);
  return { wave: propagate(b.build(), { A: false }, { travelTime: 1 }), a, not, out };
}

describe('sampleWave', () => {
  it('at t=0 only the input has settled and the first pulse is launching', () => {
    const { wave: w, a } = wave();
    const p = sampleWave(w, 0, 1);
    expect(p.settled.has(a)).toBe(true);
    expect(p.settled.size).toBe(1);
    expect(p.arrived.size).toBe(0);
    expect(p.travelling).toHaveLength(1);
    expect(p.travelling[0].progress).toBeCloseTo(0, 10);
    expect(p.done).toBe(false);
  });

  it('mid-flight reports fractional progress', () => {
    const { wave: w } = wave();
    const p = sampleWave(w, 0.5, 1);
    expect(p.travelling[0].progress).toBeCloseTo(0.5, 10);
  });

  it('at t=1 the first wire has arrived and the second launches', () => {
    const { wave: w, a, not } = wave();
    const p = sampleWave(w, 1, 1);
    expect(p.arrived.size).toBe(1);
    expect(p.travelling).toHaveLength(1);
    expect(p.settled.has(a)).toBe(true);
    expect(p.settled.has(not)).toBe(true);
    expect(p.done).toBe(false);
  });

  it('at duration everything has arrived, settled, and done is true', () => {
    const { wave: w } = wave();
    const p = sampleWave(w, 2, 1);
    expect(p.arrived.size).toBe(2);
    expect(p.travelling).toHaveLength(0);
    expect(p.settled.size).toBe(3);
    expect(p.done).toBe(true);
  });

  it('sampling past the end (skip) keeps everything arrived and done', () => {
    const { wave: w } = wave();
    const p = sampleWave(w, 99, 1);
    expect(p.arrived.size).toBe(2);
    expect(p.done).toBe(true);
  });

  it('emptyPulse is inert and done', () => {
    const p = emptyPulse();
    expect(p.arrived.size).toBe(0);
    expect(p.travelling).toHaveLength(0);
    expect(p.done).toBe(true);
  });
});
