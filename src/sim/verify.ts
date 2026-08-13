/**
 * Verification: run a circuit against a level's tests and report pass/fail.
 *
 * A test is a timeline of one or more ticks (combinational levels are the
 * one-tick case). Each test runs against a fresh circuit with state threaded
 * across its ticks; it passes only if every tick's outputs match. This feeds the
 * truth-table panel (combinational) and the timing diagram (sequential), and the
 * per-tick input assignments let a failing case load straight onto the board.
 */

import { validate, ValidationError } from './circuit';
import { evaluateTick, initState } from './evaluate';
import { Bit, Circuit, LevelSpec, TestCase, testTicks } from './types';

export interface TickResult {
  inputs: Record<string, boolean>;
  expected: Record<string, boolean>;
  actual: Record<string, boolean>;
  pass: boolean;
}

export interface RowResult {
  test: TestCase;
  /** Per-tick results (length 1 for combinational tests). */
  ticks: TickResult[];
  /** True only if the circuit is valid AND every tick passes. */
  pass: boolean;
  // Convenience mirrors of the first/only tick, for the combinational table.
  inputs: Record<string, boolean>;
  expected: Record<string, boolean>;
  actual: Record<string, boolean>;
}

export interface VerifyResult {
  /** True only if the circuit is valid AND every row passes. */
  pass: boolean;
  valid: boolean;
  validationErrors: ValidationError[];
  rows: RowResult[];
}

const toBool = (b: Bit): boolean => b === 1;

function bitsToBool(rec: Record<string, Bit>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rec)) out[k] = toBool(v);
  return out;
}

/**
 * Verify a circuit against every test in the level.
 *
 * An invalid circuit (combinational cycle, floating required port, bad wire)
 * fails overall; its outputs are treated as all-off so the player still sees
 * which cases their partial circuit satisfies. Rows only "pass" when the circuit
 * is also valid.
 */
export function verify(circuit: Circuit, level: LevelSpec): VerifyResult {
  const validation = validate(circuit);
  const evaluable = !validation.errors.some((e) => e.type === 'cycle' || e.type === 'bad-ref');
  const rows: RowResult[] = [];

  for (const test of level.tests) {
    const spec = testTicks(test);
    let state = initState(circuit);
    const ticks: TickResult[] = [];
    let rowPass = validation.ok;

    for (const tick of spec) {
      const inputs = bitsToBool(tick.in);
      const expected = bitsToBool(tick.out);
      let outputs: Record<string, boolean> = {};
      if (evaluable) {
        const stepped = evaluateTick(circuit, inputs, state);
        outputs = stepped.result.outputs;
        state = stepped.next;
      }
      const actual: Record<string, boolean> = {};
      let tickPass = validation.ok;
      for (const key of Object.keys(expected)) {
        const got = outputs[key] ?? false;
        actual[key] = got;
        if (got !== expected[key]) tickPass = false;
      }
      if (!tickPass) rowPass = false;
      ticks.push({ inputs, expected, actual, pass: tickPass });
    }

    const first = ticks[0];
    rows.push({
      test,
      ticks,
      pass: rowPass,
      inputs: first.inputs,
      expected: first.expected,
      actual: first.actual,
    });
  }

  const pass = validation.ok && rows.every((r) => r.pass);
  return { pass, valid: validation.ok, validationErrors: validation.errors, rows };
}
