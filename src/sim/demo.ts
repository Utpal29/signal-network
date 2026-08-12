/**
 * Tiny scratch harness for the sim core. Not part of the app or the tests —
 * run with `npm run sim:demo` to see a level's reference solution evaluated,
 * verified, and its propagation wave printed. Handy for eyeballing the sim
 * before any rendering exists.
 */

import { LEVELS } from '../levels/index';
import { SOLUTIONS } from '../levels/__solutions__';
import { gateCount } from './circuit';
import { propagate } from './propagate';
import { verify } from './verify';

function bits(rec: Record<string, boolean>): string {
  return Object.entries(rec)
    .map(([k, v]) => `${k}=${v ? 1 : 0}`)
    .join(' ');
}

for (const level of LEVELS) {
  const circuit = SOLUTIONS[level.id]();
  const result = verify(circuit, level);
  const status = result.pass ? 'PASS' : 'FAIL';
  console.log(`\n${level.id} — ${level.title}  [${status}]  gates=${gateCount(circuit)}/par ${level.parGates}`);
  for (const row of result.rows) {
    const mark = row.pass ? '✓' : '✗';
    console.log(`  ${mark} ${bits(row.inputs)}  ->  ${bits(row.actual)}  (want ${bits(row.expected)})`);
  }
  // Show the propagation wave for the first test case.
  const first = result.rows[0];
  const wave = propagate(circuit, first.inputs, { travelTime: 1 });
  console.log(`  wave: ${wave.events.length} events, duration ${wave.duration}`);
}

console.log('\nAll levels evaluated.');
