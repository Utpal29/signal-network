import { describe, expect, it } from 'vitest';
import { CircuitBuilder, addGate, connect, emptyCircuit } from '../circuit';
import { LevelSpec } from '../types';
import { verify } from '../verify';

const andLevel: LevelSpec = {
  id: 'and',
  title: 'AND',
  brief: 'b',
  inputs: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }],
  outputs: [{ id: 'OUT', label: 'Out' }],
  palette: { AND: 1 },
  tests: [
    { in: { A: 0, B: 0 }, out: { OUT: 0 } },
    { in: { A: 0, B: 1 }, out: { OUT: 0 } },
    { in: { A: 1, B: 0 }, out: { OUT: 0 } },
    { in: { A: 1, B: 1 }, out: { OUT: 1 } },
  ],
  parGates: 1,
  hint: 'h',
};

function andCircuit() {
  const b = new CircuitBuilder();
  const a = b.input('A');
  const bIn = b.input('B');
  const out = b.output('OUT');
  const and = b.gate('AND');
  b.wire(a, and, 0);
  b.wire(bIn, and, 1);
  b.wire(and, out);
  return b.build();
}

describe('verify', () => {
  it('passes a correct circuit on every row', () => {
    const r = verify(andCircuit(), andLevel);
    expect(r.pass).toBe(true);
    expect(r.valid).toBe(true);
    expect(r.validationErrors).toEqual([]);
    expect(r.rows).toHaveLength(4);
    expect(r.rows.every((row) => row.pass)).toBe(true);
    // each row carries its input assignment for the debug loader
    expect(r.rows[3].inputs).toEqual({ A: true, B: true });
    expect(r.rows[3].actual).toEqual({ OUT: true });
    expect(r.rows[3].expected).toEqual({ OUT: true });
  });

  it('fails and marks the wrong rows when the circuit is wrong', () => {
    // Wire OR instead of AND.
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const or = b.gate('OR');
    b.wire(a, or, 0);
    b.wire(bIn, or, 1);
    b.wire(or, out);
    const r = verify(b.build(), andLevel);
    expect(r.pass).toBe(false);
    expect(r.valid).toBe(true);
    // OR passes rows 00 and 11 for AND's table, fails 01 and 10
    const passes = r.rows.map((row) => row.pass);
    expect(passes).toEqual([true, false, false, true]);
  });

  it('fails overall and marks no row as passing when the circuit is invalid', () => {
    // Output terminal left unconnected → validation fails.
    const b = new CircuitBuilder();
    b.input('A');
    b.input('B');
    b.output('OUT');
    const r = verify(b.build(), andLevel);
    expect(r.valid).toBe(false);
    expect(r.pass).toBe(false);
    expect(r.validationErrors.length).toBeGreaterThan(0);
    // Even the row whose expected output is 0 (and actual defaults to 0) must not
    // read as "pass" while the circuit is invalid.
    expect(r.rows.every((row) => row.pass === false)).toBe(true);
    // actual is still computed from the partial circuit (all false here)
    expect(r.rows[0].actual).toEqual({ OUT: false });
  });

  it('degrades gracefully (does not throw) when the circuit has a cycle', () => {
    // Two NOT gates wired into a loop — evaluation is ill-defined, but verify
    // must still return a result so the debug panel keeps working mid-edit.
    let c = emptyCircuit();
    c = addGate(c, 'NOT').circuit;
    c = addGate(c, 'NOT').circuit;
    const [g1, g2] = Object.keys(c.nodes);
    const w1 = connect(c, { node: g1, port: 0 }, { node: g2, port: 0 });
    if (!w1.ok) throw new Error('setup');
    const w2 = connect(w1.circuit, { node: g2, port: 0 }, { node: g1, port: 0 });
    if (!w2.ok) throw new Error('setup');

    let r!: ReturnType<typeof verify>;
    expect(() => {
      r = verify(w2.circuit, andLevel);
    }).not.toThrow();
    expect(r.valid).toBe(false);
    expect(r.pass).toBe(false);
    expect(r.rows.every((row) => row.pass === false)).toBe(true);
    // outputs are unknown → all treated as off
    expect(r.rows.every((row) => row.actual.OUT === false)).toBe(true);
  });
});
