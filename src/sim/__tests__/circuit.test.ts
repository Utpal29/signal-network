import { describe, expect, it } from 'vitest';
import {
  CircuitBuilder,
  addGate,
  addTerminal,
  connect,
  createLevelCircuit,
  disconnect,
  emptyCircuit,
  gateCount,
  gateCountsByType,
  hasCycle,
  hasOutputPort,
  inputPortCount,
  isGate,
  removeNode,
  validate,
  withinPalette,
} from '../circuit';
import { LevelSpec, OUTPUT_PORT } from '../types';

describe('helpers', () => {
  it('isGate distinguishes gates from terminals', () => {
    expect(isGate('AND')).toBe(true);
    expect(isGate('NOT')).toBe(true);
    expect(isGate('OR')).toBe(true);
    expect(isGate('NAND')).toBe(true);
    expect(isGate('input')).toBe(false);
    expect(isGate('output')).toBe(false);
  });

  it('inputPortCount reflects node kind', () => {
    expect(inputPortCount({ id: 'a', kind: 'input' })).toBe(0);
    expect(inputPortCount({ id: 'o', kind: 'output' })).toBe(1);
    expect(inputPortCount({ id: 'g', kind: 'NOT' })).toBe(1);
    expect(inputPortCount({ id: 'g', kind: 'AND' })).toBe(2);
    expect(inputPortCount({ id: 'g', kind: 'NAND' })).toBe(2);
  });

  it('hasOutputPort is false only for output terminals', () => {
    expect(hasOutputPort({ id: 'a', kind: 'input' })).toBe(true);
    expect(hasOutputPort({ id: 'g', kind: 'AND' })).toBe(true);
    expect(hasOutputPort({ id: 'o', kind: 'output' })).toBe(false);
  });
});

describe('node mutations', () => {
  it('adds terminals with stable ids and preserves position', () => {
    const c0 = emptyCircuit();
    const { circuit, id } = addTerminal(c0, 'input', 'A', { x: 1, y: 2 });
    expect(id).toBe('in:A');
    expect(circuit.nodes['in:A']).toMatchObject({ kind: 'input', terminal: 'A', pos: { x: 1, y: 2 } });
    // purity: original untouched
    expect(Object.keys(c0.nodes)).toHaveLength(0);
  });

  it('adds output terminal ids with out: prefix', () => {
    const { id } = addTerminal(emptyCircuit(), 'output', 'door');
    expect(id).toBe('out:door');
  });

  it('throws when adding a duplicate terminal', () => {
    const { circuit } = addTerminal(emptyCircuit(), 'input', 'A');
    expect(() => addTerminal(circuit, 'input', 'A')).toThrow(/already exists/);
  });

  it('adds gates with generated ids and optional position', () => {
    const first = addGate(emptyCircuit(), 'AND');
    expect(first.circuit.nodes[first.id].kind).toBe('AND');
    const second = addGate(first.circuit, 'OR', { x: 5, y: 6 });
    expect(second.id).not.toBe(first.id);
    expect(second.circuit.nodes[second.id].pos).toEqual({ x: 5, y: 6 });
  });

  it('removeNode drops the node and its attached wires but keeps unrelated ones', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    const out = b.output('OUT');
    const c = b.input('C');
    const out2 = b.output('OUT2');
    b.wire(a, not);
    b.wire(not, out);
    b.wire(c, out2); // unrelated to NOT — must survive
    const circuit = b.build();
    expect(Object.keys(circuit.wires)).toHaveLength(3);

    const removed = removeNode(circuit, not);
    expect(removed.nodes[not]).toBeUndefined();
    expect(Object.keys(removed.wires)).toHaveLength(1); // only the C->OUT2 wire remains
    expect(Object.values(removed.wires)[0].from.node).toBe(c);

    // no-op for unknown node returns the same reference
    expect(removeNode(circuit, 'nope')).toBe(circuit);
  });
});

describe('connect / disconnect', () => {
  const base = () => {
    const b = new CircuitBuilder();
    b.input('A');
    b.input('B');
    b.output('OUT');
    const and = b.gate('AND');
    return { circuit: b.build(), and };
  };

  it('connects a valid source→dest and returns a wire id', () => {
    const { circuit } = base();
    const r = connect(circuit, { node: 'in:A', port: OUTPUT_PORT }, { node: 'out:OUT', port: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(circuit.wires[r.id]).toBeUndefined(); // original untouched (purity)
  });

  it('rejects missing source and missing dest', () => {
    const { circuit } = base();
    expect(connect(circuit, { node: 'ghost', port: 0 }, { node: 'out:OUT', port: 0 })).toEqual({
      ok: false,
      error: 'missing-source',
    });
    expect(connect(circuit, { node: 'in:A', port: 0 }, { node: 'ghost', port: 0 })).toEqual({
      ok: false,
      error: 'missing-dest',
    });
  });

  it('rejects driving from an output terminal (no output port)', () => {
    const { circuit } = base();
    expect(connect(circuit, { node: 'out:OUT', port: 0 }, { node: 'in:A', port: 0 })).toEqual({
      ok: false,
      error: 'source-has-no-output',
    });
  });

  it('rejects a non-zero source port', () => {
    const { circuit } = base();
    expect(connect(circuit, { node: 'in:A', port: 1 }, { node: 'out:OUT', port: 0 })).toEqual({
      ok: false,
      error: 'bad-source-port',
    });
  });

  it('rejects self-loops', () => {
    const { circuit, and } = base();
    expect(connect(circuit, { node: and, port: OUTPUT_PORT }, { node: and, port: 0 })).toEqual({
      ok: false,
      error: 'self-loop',
    });
  });

  it('rejects out-of-range destination ports (below and above)', () => {
    const { circuit, and } = base();
    expect(connect(circuit, { node: 'in:A', port: 0 }, { node: and, port: -1 })).toEqual({
      ok: false,
      error: 'bad-dest-port',
    });
    expect(connect(circuit, { node: 'in:A', port: 0 }, { node: and, port: 2 })).toEqual({
      ok: false,
      error: 'bad-dest-port',
    });
  });

  it('rejects a second driver on an occupied dest port', () => {
    const { circuit, and } = base();
    const first = connect(circuit, { node: 'in:A', port: 0 }, { node: and, port: 0 });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = connect(first.circuit, { node: 'in:B', port: 0 }, { node: and, port: 0 });
    expect(second).toEqual({ ok: false, error: 'dest-occupied' });
  });

  it('disconnect removes a wire; no-op if unknown', () => {
    const { circuit, and } = base();
    const r = connect(circuit, { node: 'in:A', port: 0 }, { node: and, port: 0 });
    if (!r.ok) throw new Error('setup');
    const after = disconnect(r.circuit, r.id);
    expect(after.wires[r.id]).toBeUndefined();
    expect(disconnect(r.circuit, 'nope')).toBe(r.circuit);
  });

  it('builder throws on an illegal wire', () => {
    const b = new CircuitBuilder();
    b.input('A');
    expect(() => b.wire('in:A', 'ghost')).toThrow(/builder.wire failed/);
  });
});

describe('createLevelCircuit', () => {
  const level: LevelSpec = {
    id: 'x',
    title: 't',
    brief: 'b',
    inputs: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }],
    outputs: [{ id: 'OUT', label: 'Out' }],
    palette: {},
    tests: [{ in: { A: 0, B: 0 }, out: { OUT: 0 } }],
    parGates: 0,
    hint: 'h',
  };

  it('creates all input and output terminals', () => {
    const c = createLevelCircuit(level);
    expect(c.nodes['in:A']).toBeDefined();
    expect(c.nodes['in:B']).toBeDefined();
    expect(c.nodes['out:OUT']).toBeDefined();
    expect(Object.keys(c.wires)).toHaveLength(0);
  });
});

describe('validate', () => {
  it('passes a complete valid circuit', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(not, out);
    expect(validate(b.build())).toEqual({ ok: true, errors: [] });
  });

  it('flags a floating gate input', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const and = b.gate('AND');
    const out = b.output('OUT');
    b.wire(a, and, 0); // port 1 left floating
    b.wire(and, out);
    const r = validate(b.build());
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.type === 'floating-gate-input' && e.port === 1)).toBe(true);
  });

  it('flags a floating output terminal', () => {
    const b = new CircuitBuilder();
    b.input('A');
    b.output('OUT');
    const r = validate(b.build());
    expect(r.errors.some((e) => e.type === 'floating-output' && e.nodeId === 'out:OUT')).toBe(true);
  });

  it('allows unused input terminals and dead gate outputs', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    b.input('B'); // unused input is fine
    const not = b.gate('NOT');
    const out = b.output('OUT');
    b.wire(a, not);
    b.wire(not, out);
    // a second gate whose output goes nowhere is allowed (dead but not invalid)
    const dead = b.gate('NOT');
    b.wire(a, dead);
    expect(validate(b.build()).ok).toBe(true);
  });

  it('detects a cycle across gates', () => {
    // Build a cycle manually (connect() blocks self-loops but not multi-node cycles).
    let c = emptyCircuit();
    c = addGate(c, 'NOT').circuit;
    c = addGate(c, 'NOT').circuit;
    const [g1, g2] = Object.keys(c.nodes);
    const w1 = connect(c, { node: g1, port: 0 }, { node: g2, port: 0 });
    if (!w1.ok) throw new Error('setup');
    const w2 = connect(w1.circuit, { node: g2, port: 0 }, { node: g1, port: 0 });
    if (!w2.ok) throw new Error('setup');
    const r = validate(w2.circuit);
    expect(r.errors.some((e) => e.type === 'cycle')).toBe(true);
    expect(hasCycle(w2.circuit)).toBe(true);
  });

  it('reports bad-ref for a wire with an invalid source', () => {
    // Hand-craft a circuit with a dangling wire source.
    const circuit = {
      nodes: { 'out:OUT': { id: 'out:OUT', kind: 'output' as const, terminal: 'OUT' } },
      wires: { w1: { id: 'w1', from: { node: 'ghost', port: 0 }, to: { node: 'out:OUT', port: 0 } } },
    };
    const r = validate(circuit);
    expect(r.errors.some((e) => e.type === 'bad-ref')).toBe(true);
  });

  it('reports bad-ref for a wire with an out-of-range destination port', () => {
    let c = emptyCircuit();
    c = addTerminal(c, 'input', 'A').circuit;
    c = addGate(c, 'NOT').circuit;
    const gid = Object.keys(c.nodes).find((id) => id.startsWith('g')) as string;
    const circuit = {
      nodes: c.nodes,
      wires: { w1: { id: 'w1', from: { node: 'in:A', port: 0 }, to: { node: gid, port: 5 } } },
    };
    const r = validate(circuit);
    expect(r.errors.some((e) => e.type === 'bad-ref')).toBe(true);
  });

  it('reports bad-ref when source is an output terminal or wrong source port', () => {
    let c = emptyCircuit();
    c = addTerminal(c, 'input', 'A').circuit;
    c = addTerminal(c, 'output', 'OUT').circuit;
    // source is an output terminal (no output port)
    const badSource = {
      nodes: c.nodes,
      wires: { w1: { id: 'w1', from: { node: 'out:OUT', port: 0 }, to: { node: 'in:A', port: 0 } } },
    };
    expect(validate(badSource).errors.some((e) => e.type === 'bad-ref')).toBe(true);

    // valid node as source but non-zero source port
    const badPort = {
      nodes: c.nodes,
      wires: { w1: { id: 'w1', from: { node: 'in:A', port: 3 }, to: { node: 'out:OUT', port: 0 } } },
    };
    expect(validate(badPort).errors.some((e) => e.type === 'bad-ref')).toBe(true);
  });

  it('hasCycle is false for an empty circuit', () => {
    expect(hasCycle(emptyCircuit())).toBe(false);
  });
});

describe('gate counting & palette', () => {
  const build = () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const and = b.gate('AND');
    const not = b.gate('NOT');
    b.wire(a, and, 0);
    b.wire(bIn, and, 1);
    b.wire(and, not);
    b.wire(not, out);
    return b.build();
  };

  it('counts gates and gate types (terminals excluded)', () => {
    const c = build();
    expect(gateCount(c)).toBe(2);
    expect(gateCountsByType(c)).toEqual({ NOT: 1, AND: 1, OR: 0, NAND: 0, DFF: 0, CLOCK: 0 });
  });

  it('withinPalette passes when under budget', () => {
    expect(withinPalette(build(), { AND: 1, NOT: 1 })).toEqual({ ok: true, over: [] });
  });

  it('withinPalette reports every over-budget type (including missing entries)', () => {
    const r = withinPalette(build(), { AND: 0 }); // NOT missing (=0), AND over
    expect(r.ok).toBe(false);
    expect(r.over.sort()).toEqual(['AND', 'NOT']);
  });
});
