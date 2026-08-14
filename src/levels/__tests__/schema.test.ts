import { describe, expect, it } from 'vitest';
import { validateLevel } from '../schema';
import { LevelSpec } from '../../sim/types';

const good: LevelSpec = {
  id: 'x',
  title: 't',
  brief: 'b',
  inputs: [{ id: 'A', label: 'A' }],
  outputs: [{ id: 'OUT', label: 'Out' }],
  palette: { NOT: 1 },
  tests: [
    { in: { A: 0 }, out: { OUT: 1 } },
    { in: { A: 1 }, out: { OUT: 0 } },
  ],
  parGates: 1,
  hint: 'h',
  tutorialText: ['hello'],
};

const clone = () => JSON.parse(JSON.stringify(good));

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    const r = validateLevel(good);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.level.id).toBe('x');
  });

  it('rejects non-objects', () => {
    expect(validateLevel(null).ok).toBe(false);
    expect(validateLevel(42).ok).toBe(false);
  });

  const errorPath = (input: unknown): string[] => {
    const r = validateLevel(input);
    return r.ok ? [] : r.errors.map((e) => e.path);
  };

  it('flags missing / wrong primitive fields', () => {
    const l = clone();
    delete l.id;
    l.title = 5;
    l.brief = 5;
    l.hint = 5;
    l.parGates = -1;
    const paths = errorPath(l);
    expect(paths).toEqual(expect.arrayContaining(['id', 'title', 'brief', 'hint', 'parGates']));
  });

  it('flags a non-integer parGates', () => {
    const l = clone();
    l.parGates = 1.5;
    expect(errorPath(l)).toContain('parGates');
  });

  it('accepts a valid chapter and flags an unknown one', () => {
    const ok = clone();
    ok.chapter = 'advanced';
    expect(validateLevel(ok).ok).toBe(true);
    const bad = clone();
    bad.chapter = 'bonus';
    expect(errorPath(bad)).toContain('chapter');
  });

  it('flags empty / malformed inputs and outputs', () => {
    const l = clone();
    l.inputs = [];
    l.outputs = [{ id: 'OUT' }]; // missing label
    const paths = errorPath(l);
    expect(paths).toContain('inputs');
    expect(paths).toContain('outputs');
  });

  it('flags non-array inputs/outputs and still validates tests against empty terminal sets', () => {
    const l = clone();
    l.inputs = 'nope';
    l.outputs = 42;
    const paths = errorPath(l);
    expect(paths).toContain('inputs');
    expect(paths).toContain('outputs');
    // tests reference A / OUT which are now unknown (terminal sets are empty)
    expect(paths).toContain('tests[0].in.A');
    expect(paths).toContain('tests[0].out.OUT');
  });

  it('flags a non-object palette', () => {
    const l = clone();
    l.palette = 5;
    expect(errorPath(l)).toContain('palette');
  });

  it('flags unknown gate types and bad counts in the palette', () => {
    const l = clone();
    l.palette = { XOR: 1, AND: -2 };
    const paths = errorPath(l);
    expect(paths).toContain('palette.XOR');
    expect(paths).toContain('palette.AND');
  });

  it('flags a missing / empty tests array', () => {
    const l = clone();
    l.tests = [];
    expect(errorPath(l)).toContain('tests');
  });

  it('accepts a sequential (seq) test and flags an empty seq', () => {
    const good2 = clone();
    good2.tests = [{ seq: [{ in: { A: 0 }, out: { OUT: 1 } }, { in: { A: 1 }, out: { OUT: 0 } }] }];
    expect(validateLevel(good2).ok).toBe(true);

    const bad = clone();
    bad.tests = [{ seq: [] }];
    expect(errorPath(bad)).toContain('tests[0].seq');
  });

  it('flags tests with non-object in/out', () => {
    const l = clone();
    l.tests = [{ in: 1, out: 2 }];
    const paths = errorPath(l);
    expect(paths).toContain('tests[0].in');
    const l2 = clone();
    l2.tests = [{ in: { A: 0 }, out: 5 }];
    expect(errorPath(l2)).toContain('tests[0].out');
  });

  it('flags unknown terminal references and non-bit values', () => {
    const l = clone();
    l.tests = [{ in: { A: 2, Z: 0 }, out: { OUT: 3, Q: 0 } }];
    const paths = errorPath(l);
    expect(paths).toEqual(
      expect.arrayContaining([
        'tests[0].in.A', // value 2 not a bit
        'tests[0].in.Z', // unknown input
        'tests[0].out.OUT', // value 3 not a bit
        'tests[0].out.Q', // unknown output
      ]),
    );
  });

  it('flags a test that omits a declared input or output', () => {
    const l = clone();
    l.tests = [{ in: {}, out: {} }];
    const paths = errorPath(l);
    expect(paths).toContain('tests[0].in.A');
    expect(paths).toContain('tests[0].out.OUT');
  });

  it('rejects malformed tutorialText but allows it absent', () => {
    const l = clone();
    l.tutorialText = [1, 2];
    expect(errorPath(l)).toContain('tutorialText');

    const l2 = clone();
    delete l2.tutorialText;
    expect(validateLevel(l2).ok).toBe(true);
  });
});
