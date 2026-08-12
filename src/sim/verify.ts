/**
 * Verification: run a circuit against a level's test cases and report per-row
 * pass/fail. This feeds the truth-table debug panel — clicking a failing row
 * loads that input combination onto the board, so the row data here must carry
 * enough to reconstruct the input assignment.
 */

import { validate, ValidationError } from './circuit';
import { evaluate } from './evaluate';
import { Bit, Circuit, LevelSpec, TestCase } from './types';

export interface RowResult {
  test: TestCase;
  /** The input assignment for this row (booleans), for loading onto the board. */
  inputs: Record<string, boolean>;
  expected: Record<string, boolean>;
  actual: Record<string, boolean>;
  pass: boolean;
}

export interface VerifyResult {
  /** True only if the circuit is valid AND every row passes. */
  pass: boolean;
  /** False if the circuit failed structural/cycle validation. */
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
 * Verify a circuit against every test case in the level.
 *
 * An invalid circuit (cycle, floating required port, bad wire) fails overall and
 * still returns per-row results computed from the partial evaluation, so the
 * player sees which cases already work while debugging. Rows are only "pass"
 * when the circuit is also valid.
 */
export function verify(circuit: Circuit, level: LevelSpec): VerifyResult {
  const validation = validate(circuit);
  const rows: RowResult[] = [];

  // A cycle or a dangling wire makes evaluation ill-defined (topoSort throws).
  // The player hits these while editing, so degrade to "all outputs off" rather
  // than crashing — they still see which rows their partial circuit satisfies.
  const evaluable = !validation.errors.some((e) => e.type === 'cycle' || e.type === 'bad-ref');

  for (const test of level.tests) {
    const inputs = bitsToBool(test.in);
    const expected = bitsToBool(test.out);
    const outputs = evaluable ? evaluate(circuit, inputs).outputs : {};
    const actual: Record<string, boolean> = {};
    let rowPass = validation.ok;
    for (const key of Object.keys(expected)) {
      const got = outputs[key] ?? false;
      actual[key] = got;
      if (got !== expected[key]) rowPass = false;
    }
    rows.push({ test, inputs, expected, actual, pass: rowPass });
  }

  const pass = validation.ok && rows.every((r) => r.pass);
  return { pass, valid: validation.ok, validationErrors: validation.errors, rows };
}
