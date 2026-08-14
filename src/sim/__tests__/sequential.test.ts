import { describe, expect, it } from 'vitest';
import { CircuitBuilder, hasCombinationalCycle, hasCycle, validate } from '../circuit';
import { evaluate, evaluateTick, initState, run } from '../evaluate';
import { verify } from '../verify';
import { isSequential, LevelSpec, testTicks, TickSpec } from '../types';

/** A -> DFF -> OUT : a one-tick delay register. */
function delayCircuit() {
  const b = new CircuitBuilder();
  const a = b.input('A');
  const d = b.dff();
  const out = b.output('OUT');
  b.wire(a, d);
  b.wire(d, out);
  return { circuit: b.build(), a, d, out };
}

/** DFF whose data input is NOT of its own output — a toggle (T flip-flop). */
function toggleCircuit() {
  const b = new CircuitBuilder();
  const d = b.dff();
  const not = b.gate('NOT');
  const out = b.output('OUT');
  b.wire(d, not); // Q -> NOT
  b.wire(not, d); // NOT -> D   (feedback loop, legal through the DFF)
  b.wire(d, out);
  return { circuit: b.build(), d };
}

describe('state', () => {
  it('initialises every DFF to false', () => {
    const { circuit, d } = delayCircuit();
    expect(initState(circuit)).toEqual({ [d]: false });
  });

  it('a DFF with no stored entry reads as false', () => {
    const { circuit } = delayCircuit();
    // pass an empty state so the DFF has no entry → falls back to false
    expect(evaluate(circuit, { A: true }, {}).outputs.OUT).toBe(false);
  });

  it('captures false for a DFF whose data input is unconnected', () => {
    const b = new CircuitBuilder();
    const d = b.dff();
    const out = b.output('OUT');
    b.wire(d, out); // DFF output wired, but its data input is floating
    const { next } = evaluateTick(b.build(), {}, { [d]: true });
    expect(next[d]).toBe(false);
  });

  it('captures false when a DFF is driven by a node with no output value', () => {
    // Degenerate: DFF data input fed from an output terminal (no nodeOutput).
    const circuit = {
      nodes: {
        'in:A': { id: 'in:A', kind: 'input' as const, terminal: 'A' },
        'out:OUT': { id: 'out:OUT', kind: 'output' as const, terminal: 'OUT' },
        g: { id: 'g', kind: 'DFF' as const },
      },
      wires: {
        w1: { id: 'w1', from: { node: 'in:A', port: 0 }, to: { node: 'out:OUT', port: 0 } },
        w2: { id: 'w2', from: { node: 'out:OUT', port: 0 }, to: { node: 'g', port: 0 } },
      },
    };
    const { next } = evaluateTick(circuit, { A: true }, { g: true });
    expect(next.g).toBe(false);
  });
});

describe('testTicks', () => {
  it('wraps a combinational test as one tick and defaults missing maps', () => {
    expect(testTicks({ in: { A: 1 }, out: { O: 0 } })).toEqual([{ in: { A: 1 }, out: { O: 0 } }]);
    expect(testTicks({})).toEqual([{ in: {}, out: {} }]);
  });
  it('returns the seq as-is for a sequential test', () => {
    const seq: TickSpec[] = [{ in: { A: 0 }, out: { O: 1 } }];
    expect(testTicks({ seq })).toBe(seq);
  });
});

describe('isSequential', () => {
  const base = { id: 'x', title: 't', brief: 'b', palette: {}, parGates: 0, hint: 'h' };
  it('is true when any test has a seq, false otherwise', () => {
    const combo = { ...base, inputs: [{ id: 'A', label: 'A' }], outputs: [{ id: 'O', label: 'O' }], tests: [{ in: { A: 0 }, out: { O: 0 } }] } as unknown as LevelSpec;
    const seq = { ...base, inputs: [{ id: 'A', label: 'A' }], outputs: [{ id: 'O', label: 'O' }], tests: [{ seq: [{ in: { A: 0 }, out: { O: 0 } }] }] } as unknown as LevelSpec;
    expect(isSequential(combo)).toBe(false);
    expect(isSequential(seq)).toBe(true);
  });
});

describe('DFF as a unit delay', () => {
  it('outputs the previous tick’s input (Q(t) = D(t-1))', () => {
    const { circuit } = delayCircuit();
    const seq = [{ A: true }, { A: false }, { A: true }, { A: true }];
    const outs = run(circuit, seq).map((r) => r.outputs.OUT);
    // starts false, then lags the input by one tick
    expect(outs).toEqual([false, true, false, true]);
  });

  it('evaluateTick captures the data input into next state', () => {
    const { circuit, d } = delayCircuit();
    const s0 = initState(circuit);
    const { result, next } = evaluateTick(circuit, { A: true }, s0);
    expect(result.outputs.OUT).toBe(false); // this tick still shows stored false
    expect(next[d]).toBe(true); // captured A=true for next tick
  });
});

describe('feedback through a DFF (toggle)', () => {
  it('toggles its output every tick', () => {
    const { circuit } = toggleCircuit();
    const seq = Array.from({ length: 5 }, () => ({}));
    const outs = run(circuit, seq).map((r) => r.outputs.OUT);
    expect(outs).toEqual([false, true, false, true, false]);
  });

  it('is a valid circuit and evaluates without throwing', () => {
    const { circuit } = toggleCircuit();
    expect(validate(circuit).ok).toBe(true);
    expect(() => evaluate(circuit, {})).not.toThrow();
  });

  it('is a real graph cycle but not a combinational cycle', () => {
    const { circuit } = toggleCircuit();
    expect(hasCycle(circuit)).toBe(true); // the raw graph loops
    expect(hasCombinationalCycle(circuit)).toBe(false); // the DFF breaks it
  });
});

describe('CLOCK oscillator', () => {
  /** CLOCK -> OUT : a free-running oscillator, no inputs. */
  function clockCircuit() {
    const b = new CircuitBuilder();
    const clk = b.gate('CLOCK');
    const out = b.output('OUT');
    b.wire(clk, out);
    return { circuit: b.build(), clk };
  }

  it('initialises low and flips every tick', () => {
    const { circuit, clk } = clockCircuit();
    expect(initState(circuit)).toEqual({ [clk]: false });
    const outs = run(circuit, Array.from({ length: 5 }, () => ({}))).map((r) => r.outputs.OUT);
    expect(outs).toEqual([false, true, false, true, false]);
  });

  it('evaluateTick toggles the stored clock value', () => {
    const { circuit, clk } = clockCircuit();
    const first = evaluateTick(circuit, {}, initState(circuit));
    expect(first.result.outputs.OUT).toBe(false);
    expect(first.next[clk]).toBe(true);
    const second = evaluateTick(circuit, {}, first.next);
    expect(second.result.outputs.OUT).toBe(true);
    expect(second.next[clk]).toBe(false);
  });

  it('is valid with no inputs (arity 0)', () => {
    const { circuit } = clockCircuit();
    expect(validate(circuit).ok).toBe(true);
  });

  it('treats a missing clock entry as low (flips to high)', () => {
    const { circuit, clk } = clockCircuit();
    expect(evaluateTick(circuit, {}, {}).next[clk]).toBe(true);
  });
});

describe('combinational cycles are still illegal', () => {
  it('flags a NOT fed by itself (no DFF to break the loop)', () => {
    const b = new CircuitBuilder();
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(not, out);
    // hand-wire NOT -> NOT would be a self-loop (blocked by connect); use two.
    const b2 = new CircuitBuilder();
    const n1 = b2.gate('NOT');
    const n2 = b2.gate('NOT');
    const o = b2.output('OUT');
    b2.wire(n1, n2);
    b2.wire(n2, n1);
    b2.wire(n2, o);
    const c = b2.build();
    expect(hasCombinationalCycle(c)).toBe(true);
    expect(validate(c).errors.some((e) => e.type === 'cycle')).toBe(true);
    void not;
    void out;
  });
});

describe('verify with a sequential level', () => {
  // "Memory": OUT this tick equals A from the previous tick (a delay).
  const delayLevel: LevelSpec = {
    id: 'seq-delay',
    title: 'Delay',
    brief: 'b',
    inputs: [{ id: 'A', label: 'A' }],
    outputs: [{ id: 'OUT', label: 'Out' }],
    palette: { DFF: 1 },
    tests: [
      { seq: [
        { in: { A: 1 }, out: { OUT: 0 } },
        { in: { A: 0 }, out: { OUT: 1 } },
        { in: { A: 1 }, out: { OUT: 0 } },
      ] },
    ],
    parGates: 1,
    hint: 'h',
  };

  it('passes the delay reference solution and reports per-tick results', () => {
    const { circuit } = delayCircuit();
    const r = verify(circuit, delayLevel);
    expect(r.pass).toBe(true);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].ticks).toHaveLength(3);
    expect(r.rows[0].ticks.map((t) => t.actual.OUT)).toEqual([false, true, false]);
  });

  it('fails a wrong (passthrough) circuit on the tick where the delay shows', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    b.wire(a, out); // no memory — OUT just follows A
    const r = verify(b.build(), delayLevel);
    expect(r.pass).toBe(false);
    // tick 0 expects 0 and A=1 passes-through to 1 -> fails immediately
    expect(r.rows[0].ticks[0].pass).toBe(false);
  });
});
