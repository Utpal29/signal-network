/**
 * Reference solutions, one per level. Each returns a fully-wired {@link Circuit}
 * that must pass its level within the palette limits and meet `parGates`.
 *
 * These double as level QA: the test suite verifies every solution against its
 * level, so an unsolvable or mis-specified level fails the build. They are also
 * the source of truth for "is this level achievable at par?".
 */

import { CircuitBuilder } from '../../sim/circuit';
import { Circuit } from '../../sim/types';

export const SOLUTIONS: Record<string, () => Circuit> = {
  // OUT = A  (just a wire)
  'level-01': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    b.wire(a, out);
    return b.build();
  },

  // X = A, Y = A  (branch one source to two sinks)
  'level-02': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const x = b.output('X');
    const y = b.output('Y');
    b.wire(a, x);
    b.wire(a, y);
    return b.build();
  },

  // OUT = NOT A
  'level-03': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    const not = b.gate('NOT');
    b.wire(a, not);
    b.wire(not, out);
    return b.build();
  },

  // OUT = A AND B
  'level-04': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const and = b.gate('AND');
    b.wire(a, and, 0);
    b.wire(bIn, and, 1);
    b.wire(and, out);
    return b.build();
  },

  // OUT = A OR B
  'level-05': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const or = b.gate('OR');
    b.wire(a, or, 0);
    b.wire(bIn, or, 1);
    b.wire(or, out);
    return b.build();
  },

  // door = A AND (NOT B)
  'level-06': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const door = b.output('door');
    const notB = b.gate('NOT');
    const and = b.gate('AND');
    b.wire(bIn, notB);
    b.wire(a, and, 0);
    b.wire(notB, and, 1);
    b.wire(and, door);
    return b.build();
  },

  // OUT = (A OR B) AND C
  'level-07': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const c = b.input('C');
    const out = b.output('OUT');
    const or = b.gate('OR');
    const and = b.gate('AND');
    b.wire(a, or, 0);
    b.wire(bIn, or, 1);
    b.wire(or, and, 0);
    b.wire(c, and, 1);
    b.wire(and, out);
    return b.build();
  },

  // OUT = (A OR B) AND NOT(A AND B)   [XOR]
  'level-08': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const or = b.gate('OR');
    const and = b.gate('AND');
    const notAnd = b.gate('NOT');
    const outAnd = b.gate('AND');
    b.wire(a, or, 0);
    b.wire(bIn, or, 1);
    b.wire(a, and, 0);
    b.wire(bIn, and, 1);
    b.wire(and, notAnd);
    b.wire(or, outAnd, 0);
    b.wire(notAnd, outAnd, 1);
    b.wire(outAnd, out);
    return b.build();
  },

  // OUT = A AND B, built from two NANDs (AND = NOT(NAND))
  'level-09': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const nand1 = b.gate('NAND');
    const nand2 = b.gate('NAND');
    b.wire(a, nand1, 0);
    b.wire(bIn, nand1, 1);
    b.wire(nand1, nand2, 0);
    b.wire(nand1, nand2, 1);
    b.wire(nand2, out);
    return b.build();
  },

  // OUT = A AND (NOT B) AND C  → AND(AND(A, NOT B), C)
  'level-10': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const c = b.input('C');
    const out = b.output('OUT');
    const notB = b.gate('NOT');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    b.wire(bIn, notB);
    b.wire(a, and1, 0);
    b.wire(notB, and1, 1);
    b.wire(and1, and2, 0);
    b.wire(c, and2, 1);
    b.wire(and2, out);
    return b.build();
  },
};
