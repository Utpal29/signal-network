import { describe, expect, it } from 'vitest';
import { CircuitBuilder, addGate, connect, emptyCircuit } from '../circuit';
import { applyGate, evaluate, topoSort } from '../evaluate';

describe('applyGate', () => {
  it('NOT inverts', () => {
    expect(applyGate('NOT', [false])).toBe(true);
    expect(applyGate('NOT', [true])).toBe(false);
  });
  it('AND / OR / NAND truth tables', () => {
    expect(applyGate('AND', [true, true])).toBe(true);
    expect(applyGate('AND', [true, false])).toBe(false);
    expect(applyGate('OR', [false, false])).toBe(false);
    expect(applyGate('OR', [true, false])).toBe(true);
    expect(applyGate('NAND', [true, true])).toBe(false);
    expect(applyGate('NAND', [true, false])).toBe(true);
  });
});

describe('topoSort', () => {
  it('orders sources before their consumers', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(not, out);
    const order = b.build();
    const sorted = topoSort(order);
    expect(sorted.indexOf(a)).toBeLessThan(sorted.indexOf(not));
    expect(sorted.indexOf(not)).toBeLessThan(sorted.indexOf(out));
  });

  it('throws on a cycle', () => {
    let c = emptyCircuit();
    c = addGate(c, 'NOT').circuit;
    c = addGate(c, 'NOT').circuit;
    const [g1, g2] = Object.keys(c.nodes);
    const w1 = connect(c, { node: g1, port: 0 }, { node: g2, port: 0 });
    if (!w1.ok) throw new Error('setup');
    const w2 = connect(w1.circuit, { node: g2, port: 0 }, { node: g1, port: 0 });
    if (!w2.ok) throw new Error('setup');
    expect(() => topoSort(w2.circuit)).toThrow(/cycle/);
  });
});

describe('evaluate', () => {
  it('passes an input straight to an output', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    b.wire(a, out);
    const c = b.build();
    expect(evaluate(c, { A: true }).outputs).toEqual({ OUT: true });
    expect(evaluate(c, { A: false }).outputs).toEqual({ OUT: false });
  });

  it('defaults a missing input assignment to false', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    b.wire(a, out);
    expect(evaluate(b.build(), {}).outputs).toEqual({ OUT: false });
  });

  it('computes gate logic and exposes node + wire values', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const and = b.gate('AND');
    b.wire(a, and, 0);
    b.wire(bIn, and, 1);
    b.wire(and, out);
    const c = b.build();
    const r = evaluate(c, { A: true, B: true });
    expect(r.outputs.OUT).toBe(true);
    expect(r.nodeOutputs[and]).toBe(true);
    // every wire carries a value
    expect(Object.keys(r.wireValues)).toHaveLength(3);
    expect(Object.values(r.wireValues).every((v) => v === true)).toBe(true);

    expect(evaluate(c, { A: true, B: false }).outputs.OUT).toBe(false);
  });

  it('treats a floating gate input as OFF rather than throwing', () => {
    // AND with only one input wired; the sim stays total.
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    const and = b.gate('AND');
    b.wire(a, and, 0); // port 1 floating
    b.wire(and, out);
    const c = b.build();
    // AND(true, false-default) = false
    expect(evaluate(c, { A: true }).outputs.OUT).toBe(false);
  });

  it('handles a branched source feeding two outputs', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const x = b.output('X');
    const y = b.output('Y');
    b.wire(a, x);
    b.wire(a, y);
    expect(evaluate(b.build(), { A: true }).outputs).toEqual({ X: true, Y: true });
  });

  it('gives wire value false when the source has no output port', () => {
    // Craft a wire whose source is an output terminal (degenerate). Route it to a
    // gate input (not back to itself, which would be a cycle) and confirm
    // evaluate assigns it false without crashing.
    const circuit = {
      nodes: {
        'in:A': { id: 'in:A', kind: 'input' as const, terminal: 'A' },
        'out:OUT': { id: 'out:OUT', kind: 'output' as const, terminal: 'OUT' },
        g: { id: 'g', kind: 'NOT' as const },
      },
      wires: {
        good: { id: 'good', from: { node: 'in:A', port: 0 }, to: { node: 'out:OUT', port: 0 } },
        weird: { id: 'weird', from: { node: 'out:OUT', port: 0 }, to: { node: 'g', port: 0 } },
      },
    };
    const r = evaluate(circuit, { A: true });
    expect(r.wireValues.good).toBe(true);
    expect(r.wireValues.weird).toBe(false);
  });
});
