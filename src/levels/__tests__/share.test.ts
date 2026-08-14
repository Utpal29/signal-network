import { describe, expect, it } from 'vitest';
import { CircuitBuilder } from '../../sim/circuit';
import { Terminal } from '../../sim/types';
import { buildCustomLevel, decodeLevel, deriveTests, encodeLevel, fromCode, toCode, usedTerminals } from '../share';

const INPUTS: Terminal[] = [
  { id: 'A', label: 'A' },
  { id: 'B', label: 'B' },
  { id: 'C', label: 'C' },
];
const OUTPUTS: Terminal[] = [
  { id: 'X', label: 'X' },
  { id: 'Y', label: 'Y' },
];

/** X = A AND B; C and Y unused. */
function andCircuit() {
  const b = new CircuitBuilder();
  const a = b.input('A');
  const bi = b.input('B');
  const x = b.output('X');
  const and = b.gate('AND');
  b.wire(a, and, 0);
  b.wire(bi, and, 1);
  b.wire(and, x);
  return b.build();
}

describe('usedTerminals', () => {
  it('finds wired inputs and driven outputs only', () => {
    const { usedInputs, drivenOutputs } = usedTerminals(andCircuit(), INPUTS, OUTPUTS);
    expect(usedInputs.map((t) => t.id)).toEqual(['A', 'B']);
    expect(drivenOutputs.map((t) => t.id)).toEqual(['X']);
  });
});

describe('deriveTests', () => {
  it('derives the full truth table for the used inputs', () => {
    const tests = deriveTests(andCircuit(), INPUTS.slice(0, 2), [OUTPUTS[0]]);
    expect(tests).toHaveLength(4);
    expect(tests.map((t) => t.out?.X)).toEqual([0, 0, 0, 1]); // AND
    expect(tests[3].in).toEqual({ A: 1, B: 1 });
  });
});

describe('buildCustomLevel', () => {
  it('packages an authored circuit into a solvable level', () => {
    const r = buildCustomLevel(andCircuit(), INPUTS, OUTPUTS, '  My AND  ');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.level.title).toBe('My AND');
    expect(r.level.inputs.map((t) => t.id)).toEqual(['A', 'B']);
    expect(r.level.outputs.map((t) => t.id)).toEqual(['X']);
    expect(r.level.palette).toEqual({ AND: 1 });
    expect(r.level.parGates).toBe(1);
    expect(r.level.tests).toHaveLength(4);
  });

  it('defaults a blank title', () => {
    const r = buildCustomLevel(andCircuit(), INPUTS, OUTPUTS, '   ');
    expect(r.ok && r.level.title).toBe('Custom system');
  });

  it('rejects a circuit with no wired input', () => {
    // output X driven by a constant-ish gate but no input used.
    const b = new CircuitBuilder();
    b.input('A');
    b.output('X');
    const r = buildCustomLevel(b.build(), INPUTS, OUTPUTS, 't');
    expect(r).toEqual({ ok: false, error: 'Wire at least one input into your circuit.' });
  });

  it('rejects a circuit with no driven output', () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const not = b.gate('NOT');
    b.output('X');
    b.wire(a, not); // input used, but nothing drives an output
    const r = buildCustomLevel(b.build(), INPUTS, OUTPUTS, 't');
    expect(r).toEqual({ ok: false, error: 'Wire at least one output.' });
  });
});

describe('encode / decode', () => {
  it('round-trips a level through a URL-safe code', () => {
    const built = buildCustomLevel(andCircuit(), INPUTS, OUTPUTS, 'My AND');
    if (!built.ok) throw new Error('setup');
    const code = encodeLevel(built.level);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe, no padding
    const back = decodeLevel(code);
    expect(back).not.toBeNull();
    expect(back?.tests).toEqual(built.level.tests);
    expect(back?.title).toBe('My AND');
  });

  it('returns null for a malformed code', () => {
    expect(decodeLevel('not*valid*base64')).toBeNull();
  });

  it('toCode / fromCode round-trip any value and reject junk', () => {
    const value = { a: 1, b: ['x', true], c: { d: 'progress' } };
    expect(fromCode(toCode(value))).toEqual(value);
    expect(fromCode('%%%not-base64%%%')).toBeNull();
  });

  it('returns null when the decoded object is not a valid level', () => {
    const code = encodeLevel({
      id: 'x',
      title: 't',
      brief: 'b',
      inputs: [],
      outputs: [],
      palette: {},
      tests: [],
      parGates: 0,
      hint: 'h',
    });
    expect(decodeLevel(code)).toBeNull();
  });
});
