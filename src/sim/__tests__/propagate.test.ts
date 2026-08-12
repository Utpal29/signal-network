import { describe, expect, it } from 'vitest';
import { CircuitBuilder } from '../circuit';
import { propagate } from '../propagate';

describe('propagate', () => {
  it('settles inputs at t=0 and stages downstream nodes by depth', () => {
    // A -> NOT -> AND(<-B) -> OUT
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const not = b.gate('NOT');
    const and = b.gate('AND');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(bIn, and, 1);
    b.wire(not, and, 0);
    b.wire(and, out);
    const wave = propagate(b.build(), { A: false, B: true }, { travelTime: 1 });

    expect(wave.settleTime[a]).toBe(0);
    expect(wave.settleTime[bIn]).toBe(0);
    expect(wave.settleTime[not]).toBe(1); // one wire from input
    expect(wave.settleTime[and]).toBe(2); // waits on the NOT chain (max of 1+1, 0+1)
    expect(wave.settleTime[out]).toBe(3);
    expect(wave.duration).toBe(3); // last pulse (and->out) departs at 2, arrives at 3
  });

  it('emits one event per wire, ordered by time then wire id, carrying eval values', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(not, out);
    const wave = propagate(b.build(), { A: false });

    expect(wave.events).toHaveLength(2);
    // sorted by time ascending
    for (let i = 1; i < wave.events.length; i += 1) {
      expect(wave.events[i].time).toBeGreaterThanOrEqual(wave.events[i - 1].time);
    }
    // A=false → NOT outputs true; the input wire carries false, the NOT wire true
    const byWire = Object.fromEntries(wave.events.map((e) => [e.wireId, e.value]));
    const values = Object.values(byWire).sort();
    expect(values).toEqual([false, true]);
  });

  it('applies gateDelay on top of travel time', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(not, out);
    const wave = propagate(b.build(), { A: true }, { travelTime: 2, gateDelay: 3 });
    // NOT: arrival 0+2=2, +gateDelay 3 = 5
    expect(wave.settleTime[not]).toBe(5);
    // OUT terminal has no gateDelay: 5 + 2 = 7
    expect(wave.settleTime[out]).toBe(7);
  });

  it('uses default travel time when options omitted', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    b.wire(a, out);
    const wave = propagate(b.build(), { A: true });
    expect(wave.settleTime[out]).toBe(1);
    expect(wave.duration).toBe(1);
  });

  it('ignores floating input ports when computing settle time', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const and = b.gate('AND');
    const out = b.output('OUT');
    b.wire(a, and, 0); // port 1 floating
    b.wire(and, out);
    const wave = propagate(b.build(), { A: true }, { travelTime: 1 });
    expect(wave.settleTime[and]).toBe(1); // only the one wired input contributes
  });

  it('orders equal-time events deterministically by wire id', () => {
    // Branch one input to three outputs: all three wires depart at t=0, so the
    // tie-break by wire id decides ordering (exercises both comparator branches).
    const b = new CircuitBuilder();
    const a = b.input('A');
    const x = b.output('X');
    const y = b.output('Y');
    const z = b.output('Z');
    b.wire(a, x);
    b.wire(a, y);
    b.wire(a, z);
    const wave = propagate(b.build(), { A: true });
    const ids = wave.events.map((e) => e.wireId);
    expect(wave.events.every((e) => e.time === 0)).toBe(true);
    expect(ids).toEqual([...ids].sort());
  });

  it('handles a circuit with no wires (empty event list, zero duration)', () => {
    const b = new CircuitBuilder();
    b.input('A');
    b.output('OUT');
    const wave = propagate(b.build(), { A: true });
    expect(wave.events).toEqual([]);
    expect(wave.duration).toBe(0);
  });
});
