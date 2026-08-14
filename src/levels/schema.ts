/**
 * LevelSpec validation. Hand-rolled (no schema dependency) so the sim/level
 * layer stays dependency-free. Validates the JSON shape and a few semantic
 * invariants that would otherwise blow up later (unknown gates, tests that
 * reference terminals that don't exist, malformed bits).
 */

import { ComponentType, GATE_ARITY, LevelSpec } from '../sim/types';

const GATE_TYPES = Object.keys(GATE_ARITY) as ComponentType[];

export interface SchemaError {
  path: string;
  message: string;
}

export type SchemaResult =
  | { ok: true; level: LevelSpec }
  | { ok: false; errors: SchemaError[] };

function isBit(v: unknown): v is 0 | 1 {
  return v === 0 || v === 1;
}

function isTerminalArray(v: unknown): v is { id: string; label: string }[] {
  return (
    Array.isArray(v) &&
    v.every((t) => t && typeof t === 'object' && typeof (t as any).id === 'string' && typeof (t as any).label === 'string')
  );
}

/** Validate an unknown value as a LevelSpec. Collects all errors, not just the first. */
export function validateLevel(input: unknown): SchemaResult {
  const errors: SchemaError[] = [];
  const push = (path: string, message: string) => errors.push({ path, message });

  if (!input || typeof input !== 'object') {
    return { ok: false, errors: [{ path: '', message: 'level must be an object' }] };
  }
  const l = input as Record<string, unknown>;

  if (typeof l.id !== 'string' || l.id.length === 0) push('id', 'must be a non-empty string');
  if (typeof l.title !== 'string') push('title', 'must be a string');
  if (typeof l.brief !== 'string') push('brief', 'must be a string');
  if (typeof l.hint !== 'string') push('hint', 'must be a string');
  if (typeof l.parGates !== 'number' || l.parGates < 0 || !Number.isInteger(l.parGates)) {
    push('parGates', 'must be a non-negative integer');
  }
  if (l.chapter !== undefined && l.chapter !== 'campaign' && l.chapter !== 'advanced') {
    push('chapter', "must be 'campaign' or 'advanced' when present");
  }

  if (!isTerminalArray(l.inputs) || (l.inputs as unknown[]).length === 0) {
    push('inputs', 'must be a non-empty array of {id,label}');
  }
  if (!isTerminalArray(l.outputs) || (l.outputs as unknown[]).length === 0) {
    push('outputs', 'must be a non-empty array of {id,label}');
  }

  // Palette: keys must be known gate types, values non-negative integers.
  if (!l.palette || typeof l.palette !== 'object') {
    push('palette', 'must be an object');
  } else {
    for (const [k, v] of Object.entries(l.palette)) {
      if (!GATE_TYPES.includes(k as ComponentType)) push(`palette.${k}`, `unknown gate type "${k}"`);
      if (typeof v !== 'number' || v < 0 || !Number.isInteger(v)) push(`palette.${k}`, 'must be a non-negative integer');
    }
  }

  // Tests: reference known terminals, use bits only.
  const inputIds = isTerminalArray(l.inputs) ? new Set(l.inputs.map((t) => t.id)) : new Set<string>();
  const outputIds = isTerminalArray(l.outputs) ? new Set(l.outputs.map((t) => t.id)) : new Set<string>();
  // Validate one tick's in/out maps against the terminal sets, at a given path.
  const validateTick = (tick: unknown, path: string) => {
    const tc = tick as Record<string, unknown>;
    if (!tc || typeof tc !== 'object' || !tc.in || typeof tc.in !== 'object') {
      return push(`${path}.in`, 'must be an object');
    }
    if (!tc.out || typeof tc.out !== 'object') return push(`${path}.out`, 'must be an object');
    for (const [k, v] of Object.entries(tc.in as object)) {
      if (!inputIds.has(k)) push(`${path}.in.${k}`, 'references an unknown input');
      if (!isBit(v)) push(`${path}.in.${k}`, 'must be 0 or 1');
    }
    for (const id of inputIds) {
      if (!(id in (tc.in as object))) push(`${path}.in.${id}`, 'missing input');
    }
    for (const [k, v] of Object.entries(tc.out as object)) {
      if (!outputIds.has(k)) push(`${path}.out.${k}`, 'references an unknown output');
      if (!isBit(v)) push(`${path}.out.${k}`, 'must be 0 or 1');
    }
    for (const id of outputIds) {
      if (!(id in (tc.out as object))) push(`${path}.out.${id}`, 'missing output');
    }
    return undefined;
  };

  if (!Array.isArray(l.tests) || l.tests.length === 0) {
    push('tests', 'must be a non-empty array');
  } else {
    l.tests.forEach((t, i) => {
      const tc = t as Record<string, unknown>;
      if (Array.isArray(tc.seq)) {
        // Sequential test: a non-empty ordered timeline of ticks.
        if (tc.seq.length === 0) push(`tests[${i}].seq`, 'must be a non-empty array');
        tc.seq.forEach((tick, j) => validateTick(tick, `tests[${i}].seq[${j}]`));
      } else {
        validateTick(tc, `tests[${i}]`);
      }
    });
  }

  if (l.tutorialText !== undefined) {
    if (!Array.isArray(l.tutorialText) || !l.tutorialText.every((s) => typeof s === 'string')) {
      push('tutorialText', 'must be an array of strings when present');
    }
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, level: input as LevelSpec };
}
