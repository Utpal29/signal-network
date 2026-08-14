/**
 * Custom levels: turn a hand-built circuit into a shareable puzzle.
 *
 * The author builds a combinational circuit in the editor; we derive its full
 * truth table over the inputs they actually wired, and package it as a LevelSpec
 * whose palette/par match what they used. That spec round-trips through a compact
 * URL-safe code so a puzzle can be shared as a link.
 */

import { gateCount, gateCountsByType } from '../sim/circuit';
import { evaluate } from '../sim/evaluate';
import { Bit, Circuit, ComponentType, LevelSpec, TestCase, Terminal } from '../sim/types';
import { validateLevel } from './schema';

/** Inputs with an outgoing wire, and outputs with an incoming wire. */
export function usedTerminals(
  circuit: Circuit,
  inputs: Terminal[],
  outputs: Terminal[],
): { usedInputs: Terminal[]; drivenOutputs: Terminal[] } {
  const froms = new Set(Object.values(circuit.wires).map((w) => w.from.node));
  const tos = new Set(Object.values(circuit.wires).map((w) => w.to.node));
  return {
    usedInputs: inputs.filter((t) => froms.has(`in:${t.id}`)),
    drivenOutputs: outputs.filter((t) => tos.has(`out:${t.id}`)),
  };
}

/** Enumerate every input combination and record the circuit's outputs. */
export function deriveTests(circuit: Circuit, inputs: Terminal[], outputs: Terminal[]): TestCase[] {
  const n = inputs.length;
  const tests: TestCase[] = [];
  for (let m = 0; m < 1 << n; m += 1) {
    const asBool: Record<string, boolean> = {};
    const asBit: Record<string, Bit> = {};
    inputs.forEach((t, i) => {
      const v = (m >> (n - 1 - i)) & 1;
      asBool[t.id] = v === 1;
      asBit[t.id] = v as Bit;
    });
    const res = evaluate(circuit, asBool);
    const out: Record<string, Bit> = {};
    for (const o of outputs) out[o.id] = (res.outputs[o.id] ? 1 : 0) as Bit;
    tests.push({ in: asBit, out });
  }
  return tests;
}

export type BuildResult = { ok: true; level: LevelSpec } | { ok: false; error: string };

/**
 * Build a custom LevelSpec from an authored circuit. The palette and par mirror
 * the parts the author used, so the puzzle is solvable at exactly that budget.
 */
export function buildCustomLevel(
  circuit: Circuit,
  inputs: Terminal[],
  outputs: Terminal[],
  title: string,
): BuildResult {
  const { usedInputs, drivenOutputs } = usedTerminals(circuit, inputs, outputs);
  if (usedInputs.length === 0) return { ok: false, error: 'Wire at least one input into your circuit.' };
  if (drivenOutputs.length === 0) return { ok: false, error: 'Wire at least one output.' };

  const counts = gateCountsByType(circuit);
  const palette: Partial<Record<ComponentType, number>> = {};
  (Object.keys(counts) as ComponentType[]).forEach((k) => {
    if (counts[k] > 0) palette[k] = counts[k];
  });

  const level: LevelSpec = {
    id: 'custom',
    title: title.trim() || 'Custom system',
    brief: 'A shared puzzle — match the truth table with the parts provided.',
    inputs: usedInputs,
    outputs: drivenOutputs,
    palette,
    tests: deriveTests(circuit, usedInputs, drivenOutputs),
    parGates: gateCount(circuit),
    hint: '',
  };
  return { ok: true, level };
}

// ---- share code (URL-safe) ------------------------------------------------

function toBase64Url(s: string): string {
  return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  return decodeURIComponent(escape(atob(b64)));
}

/** Encode any JSON-serialisable value to a URL-safe code. */
export function toCode(value: unknown): string {
  return toBase64Url(JSON.stringify(value));
}
/** Decode a URL-safe code back to a value, or null if malformed. */
export function fromCode<T>(code: string): T | null {
  try {
    return JSON.parse(fromBase64Url(code.trim())) as T;
  } catch {
    return null;
  }
}

/** Encode a level to a compact URL-safe code. */
export function encodeLevel(level: LevelSpec): string {
  const minimal = {
    id: level.id,
    title: level.title,
    brief: level.brief,
    inputs: level.inputs,
    outputs: level.outputs,
    palette: level.palette,
    tests: level.tests,
    parGates: level.parGates,
    hint: level.hint,
  };
  return toBase64Url(JSON.stringify(minimal));
}

/** Decode + validate a share code back into a level, or null if it's malformed. */
export function decodeLevel(code: string): LevelSpec | null {
  try {
    const obj = JSON.parse(fromBase64Url(code.trim()));
    const result = validateLevel(obj);
    return result.ok ? result.level : null;
  } catch {
    return null;
  }
}
