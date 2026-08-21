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

  // --- 2.0 sequential levels ---

  // OUT(t) = A(t-1) : a one-tick delay.
  'level-11': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const d = b.dff();
    const out = b.output('OUT');
    b.wire(a, d);
    b.wire(d, out);
    return b.build();
  },

  // Toggle: D = T XOR Q, OUT = Q. XOR = (T OR Q) AND NOT(T AND Q).
  'level-12': () => {
    const b = new CircuitBuilder();
    const t = b.input('T');
    const out = b.output('OUT');
    const d = b.dff();
    const or = b.gate('OR');
    const and = b.gate('AND');
    const notAnd = b.gate('NOT');
    const xor = b.gate('AND');
    b.wire(t, or, 0);
    b.wire(d, or, 1); // Q feeds back
    b.wire(t, and, 0);
    b.wire(d, and, 1);
    b.wire(and, notAnd);
    b.wire(or, xor, 0);
    b.wire(notAnd, xor, 1);
    b.wire(xor, d);
    b.wire(d, out);
    return b.build();
  },

  // Set-reset latch: D = (S OR Q) AND NOT R, OUT = Q (reset wins).
  'level-13': () => {
    const b = new CircuitBuilder();
    const s = b.input('S');
    const r = b.input('R');
    const out = b.output('OUT');
    const d = b.dff();
    const or = b.gate('OR');
    const notR = b.gate('NOT');
    const and = b.gate('AND');
    b.wire(s, or, 0);
    b.wire(d, or, 1); // Q feeds back
    b.wire(r, notR);
    b.wire(or, and, 0);
    b.wire(notR, and, 1);
    b.wire(and, d);
    b.wire(d, out);
    return b.build();
  },

  // Two in a row: OUT(t) = A(t) AND A(t-1).
  'level-14': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    const d = b.dff();
    const and = b.gate('AND');
    b.wire(a, d); // remember A
    b.wire(a, and, 0);
    b.wire(d, and, 1); // A AND A(t-1)
    b.wire(and, out);
    return b.build();
  },

  // Rising edge: OUT(t) = A(t) AND NOT A(t-1).
  'level-15': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const out = b.output('OUT');
    const d = b.dff();
    const notPrev = b.gate('NOT');
    const and = b.gate('AND');
    b.wire(a, d);
    b.wire(d, notPrev); // NOT A(t-1)
    b.wire(a, and, 0);
    b.wire(notPrev, and, 1); // A AND NOT A(t-1)
    b.wire(and, out);
    return b.build();
  },

  // 2-bit counter with reset. Q0 toggles each tick; Q1 toggles when Q0 is set;
  // both gated by NOT(RST). D0 = NOT(Q0) AND NOT(RST); D1 = (Q1 XOR Q0) AND NOT(RST).
  'level-16': () => {
    const b = new CircuitBuilder();
    const rst = b.input('RST');
    const q0out = b.output('Q0');
    const q1out = b.output('Q1');
    const d0 = b.dff(); // Q0
    const d1 = b.dff(); // Q1
    const notRst = b.gate('NOT');
    const notQ0 = b.gate('NOT');
    const and0 = b.gate('AND'); // D0
    const orX = b.gate('OR'); // Q1 OR Q0
    const andX = b.gate('AND'); // Q1 AND Q0
    const notX = b.gate('NOT'); // NOT(Q1 AND Q0)
    const xor = b.gate('AND'); // XOR = (Q1 OR Q0) AND NOT(Q1 AND Q0)
    const and1 = b.gate('AND'); // D1

    b.wire(rst, notRst);
    // D0 = NOT(Q0) AND NOT(RST)
    b.wire(d0, notQ0);
    b.wire(notQ0, and0, 0);
    b.wire(notRst, and0, 1);
    b.wire(and0, d0);
    // XOR(Q1, Q0)
    b.wire(d1, orX, 0);
    b.wire(d0, orX, 1);
    b.wire(d1, andX, 0);
    b.wire(d0, andX, 1);
    b.wire(andX, notX);
    b.wire(orX, xor, 0);
    b.wire(notX, xor, 1);
    // D1 = XOR AND NOT(RST)
    b.wire(xor, and1, 0);
    b.wire(notRst, and1, 1);
    b.wire(and1, d1);
    // outputs
    b.wire(d0, q0out);
    b.wire(d1, q1out);
    return b.build();
  },

  // Beacon: OUT = EN AND CLOCK (blinks while enabled).
  'level-17': () => {
    const b = new CircuitBuilder();
    const en = b.input('EN');
    const out = b.output('OUT');
    const clk = b.gate('CLOCK');
    const and = b.gate('AND');
    b.wire(en, and, 0);
    b.wire(clk, and, 1);
    b.wire(and, out);
    return b.build();
  },

  // --- Advanced chapter ---

  // Multiplexer: OUT = (A AND NOT S) OR (B AND S).
  'adv-01': () => {
    const b = new CircuitBuilder();
    const s = b.input('S');
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const notS = b.gate('NOT');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    const or = b.gate('OR');
    b.wire(s, notS);
    b.wire(a, and1, 0);
    b.wire(notS, and1, 1);
    b.wire(bIn, and2, 0);
    b.wire(s, and2, 1);
    b.wire(and1, or, 0);
    b.wire(and2, or, 1);
    b.wire(or, out);
    return b.build();
  },

  // Majority: OUT = (A AND B) OR (C AND (A OR B)).
  'adv-02': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const c = b.input('C');
    const out = b.output('OUT');
    const or1 = b.gate('OR');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    const or2 = b.gate('OR');
    b.wire(a, or1, 0);
    b.wire(bIn, or1, 1);
    b.wire(a, and1, 0);
    b.wire(bIn, and1, 1);
    b.wire(c, and2, 0);
    b.wire(or1, and2, 1);
    b.wire(and1, or2, 0);
    b.wire(and2, or2, 1);
    b.wire(or2, out);
    return b.build();
  },

  // Agreement (XNOR): OUT = (A AND B) OR (NOT A AND NOT B).
  'adv-03': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const notA = b.gate('NOT');
    const notB = b.gate('NOT');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    const or = b.gate('OR');
    b.wire(a, notA);
    b.wire(bIn, notB);
    b.wire(a, and1, 0);
    b.wire(bIn, and1, 1);
    b.wire(notA, and2, 0);
    b.wire(notB, and2, 1);
    b.wire(and1, or, 0);
    b.wire(and2, or, 1);
    b.wire(or, out);
    return b.build();
  },

  // OR from NAND: OUT = (A NAND A) NAND (B NAND B).
  'adv-04': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const notA = b.gate('NAND');
    const notB = b.gate('NAND');
    const nand = b.gate('NAND');
    b.wire(a, notA, 0);
    b.wire(a, notA, 1);
    b.wire(bIn, notB, 0);
    b.wire(bIn, notB, 1);
    b.wire(notA, nand, 0);
    b.wire(notB, nand, 1);
    b.wire(nand, out);
    return b.build();
  },

  // XOR from 4 NANDs.
  'adv-05': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const out = b.output('OUT');
    const n1 = b.gate('NAND');
    const n2 = b.gate('NAND');
    const n3 = b.gate('NAND');
    const n4 = b.gate('NAND');
    b.wire(a, n1, 0);
    b.wire(bIn, n1, 1);
    b.wire(a, n2, 0);
    b.wire(n1, n2, 1);
    b.wire(bIn, n3, 0);
    b.wire(n1, n3, 1);
    b.wire(n2, n4, 0);
    b.wire(n3, n4, 1);
    b.wire(n4, out);
    return b.build();
  },

  // Full adder. x = A XOR B; Sum = x XOR Cin; Cout = (A AND B) OR (Cin AND x).
  'adv-06': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const cin = b.input('Cin');
    const sum = b.output('Sum');
    const cout = b.output('Cout');
    // x = A XOR B
    const or1 = b.gate('OR');
    const ab = b.gate('AND'); // A AND B (reused by Cout)
    const not1 = b.gate('NOT');
    const x = b.gate('AND');
    b.wire(a, or1, 0);
    b.wire(bIn, or1, 1);
    b.wire(a, ab, 0);
    b.wire(bIn, ab, 1);
    b.wire(ab, not1);
    b.wire(or1, x, 0);
    b.wire(not1, x, 1);
    // Sum = x XOR Cin
    const or2 = b.gate('OR');
    const and2 = b.gate('AND');
    const not2 = b.gate('NOT');
    const sumG = b.gate('AND');
    b.wire(x, or2, 0);
    b.wire(cin, or2, 1);
    b.wire(x, and2, 0);
    b.wire(cin, and2, 1);
    b.wire(and2, not2);
    b.wire(or2, sumG, 0);
    b.wire(not2, sumG, 1);
    b.wire(sumG, sum);
    // Cout = (A AND B) OR (Cin AND x)
    const and3 = b.gate('AND');
    const coutG = b.gate('OR');
    b.wire(cin, and3, 0);
    b.wire(x, and3, 1);
    b.wire(ab, coutG, 0);
    b.wire(and3, coutG, 1);
    b.wire(coutG, cout);
    return b.build();
  },

  // Watchword: OUT(t) = K(t) AND NOT K(t-1) AND K(t-2). Two DFFs form a shift register.
  'adv-07': () => {
    const b = new CircuitBuilder();
    const k = b.input('K');
    const out = b.output('OUT');
    const d1 = b.dff(); // K(t-1)
    const d2 = b.dff(); // K(t-2)
    const not1 = b.gate('NOT');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    b.wire(k, d1);
    b.wire(d1, d2);
    b.wire(d1, not1);
    b.wire(k, and1, 0);
    b.wire(d2, and1, 1);
    b.wire(and1, and2, 0);
    b.wire(not1, and2, 1);
    b.wire(and2, out);
    return b.build();
  },

  // Serial adder: full adder with the carry held in a DFF and fed back.
  'adv-08': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const bIn = b.input('B');
    const sum = b.output('Sum');
    const carry = b.dff(); // carry(t)
    // x = A XOR B
    const or1 = b.gate('OR');
    const ab = b.gate('AND');
    const not1 = b.gate('NOT');
    const x = b.gate('AND');
    b.wire(a, or1, 0);
    b.wire(bIn, or1, 1);
    b.wire(a, ab, 0);
    b.wire(bIn, ab, 1);
    b.wire(ab, not1);
    b.wire(or1, x, 0);
    b.wire(not1, x, 1);
    // Sum = x XOR carry
    const or2 = b.gate('OR');
    const and2 = b.gate('AND');
    const not2 = b.gate('NOT');
    const sumG = b.gate('AND');
    b.wire(x, or2, 0);
    b.wire(carry, or2, 1);
    b.wire(x, and2, 0);
    b.wire(carry, and2, 1);
    b.wire(and2, not2);
    b.wire(or2, sumG, 0);
    b.wire(not2, sumG, 1);
    b.wire(sumG, sum);
    // carry' = (A AND B) OR (carry AND x)
    const and3 = b.gate('AND');
    const coutG = b.gate('OR');
    b.wire(carry, and3, 0);
    b.wire(x, and3, 1);
    b.wire(ab, coutG, 0);
    b.wire(and3, coutG, 1);
    b.wire(coutG, carry);
    return b.build();
  },

  // Parity keeper: running XOR held in a DFF, fed back each tick.
  // OUT(t) = OUT(t-1) XOR K(t); DFF holds the previous parity.
  'adv-09': () => {
    const b = new CircuitBuilder();
    const k = b.input('K');
    const out = b.output('OUT');
    const prev = b.dff(); // parity through tick t-1
    // n = prev XOR K  (= parity through tick t)
    const or1 = b.gate('OR');
    const and1 = b.gate('AND');
    const not1 = b.gate('NOT');
    const n = b.gate('AND');
    b.wire(prev, or1, 0);
    b.wire(k, or1, 1);
    b.wire(prev, and1, 0);
    b.wire(k, and1, 1);
    b.wire(and1, not1);
    b.wire(or1, n, 0);
    b.wire(not1, n, 1);
    b.wire(n, out);
    b.wire(n, prev); // feed the new parity back for next tick
    return b.build();
  },

  // Checksum: OUT = A XOR B XOR C XOR D, as a tree of three AND/OR/NOT XORs.
  'adv-10': () => {
    const b = new CircuitBuilder();
    const a = b.input('A');
    const c2 = b.input('B');
    const c3 = b.input('C');
    const d = b.input('D');
    const out = b.output('OUT');
    // xor(x, y) = (x OR y) AND NOT(x AND y); returns the id of the final AND.
    const xor = (x: string, y: string): string => {
      const or = b.gate('OR');
      const and = b.gate('AND');
      const nand = b.gate('NOT');
      const res = b.gate('AND');
      b.wire(x, or, 0);
      b.wire(y, or, 1);
      b.wire(x, and, 0);
      b.wire(y, and, 1);
      b.wire(and, nand);
      b.wire(or, res, 0);
      b.wire(nand, res, 1);
      return res;
    };
    const p1 = xor(a, c2);
    const p2 = xor(c3, d);
    const top = xor(p1, p2);
    b.wire(top, out);
    return b.build();
  },

  // Passphrase: overlapping 1101 detector. Three DFFs shift the last three keys.
  // OUT(t) = K(t) AND NOT K(t-1) AND K(t-2) AND K(t-3).
  'adv-11': () => {
    const b = new CircuitBuilder();
    const k = b.input('K');
    const out = b.output('OUT');
    const d1 = b.dff(); // K(t-1)
    const d2 = b.dff(); // K(t-2)
    const d3 = b.dff(); // K(t-3)
    const not1 = b.gate('NOT');
    const and1 = b.gate('AND');
    const and2 = b.gate('AND');
    const and3 = b.gate('AND');
    b.wire(k, d1);
    b.wire(d1, d2);
    b.wire(d2, d3);
    b.wire(d1, not1); // NOT K(t-1)
    b.wire(k, and1, 0);
    b.wire(not1, and1, 1); // K(t) AND NOT K(t-1)
    b.wire(and1, and2, 0);
    b.wire(d2, and2, 1); // ... AND K(t-2)
    b.wire(and2, and3, 0);
    b.wire(d3, and3, 1); // ... AND K(t-3)
    b.wire(and3, out);
    return b.build();
  },

  // Comparator: GT = (A1 AND NOT B1) OR ((A1 == B1) AND A0 AND NOT B0).
  'adv-12': () => {
    const b = new CircuitBuilder();
    const a1 = b.input('A1');
    const a0 = b.input('A0');
    const b1 = b.input('B1');
    const b0 = b.input('B0');
    const gt = b.output('GT');
    const nb1 = b.gate('NOT');
    const na1 = b.gate('NOT');
    const nb0 = b.gate('NOT');
    b.wire(b1, nb1);
    b.wire(a1, na1);
    b.wire(b0, nb0);
    // high bit decides outright: A1 AND NOT B1
    const hi = b.gate('AND');
    b.wire(a1, hi, 0);
    b.wire(nb1, hi, 1);
    // high bits equal: (A1 AND B1) OR (NOT A1 AND NOT B1)
    const eqAnd1 = b.gate('AND');
    const eqAnd2 = b.gate('AND');
    const eq = b.gate('OR');
    b.wire(a1, eqAnd1, 0);
    b.wire(b1, eqAnd1, 1);
    b.wire(na1, eqAnd2, 0);
    b.wire(nb1, eqAnd2, 1);
    b.wire(eqAnd1, eq, 0);
    b.wire(eqAnd2, eq, 1);
    // low bit decides on a tie: A0 AND NOT B0
    const lo = b.gate('AND');
    b.wire(a0, lo, 0);
    b.wire(nb0, lo, 1);
    const tie = b.gate('AND');
    b.wire(eq, tie, 0);
    b.wire(lo, tie, 1);
    const or = b.gate('OR');
    b.wire(hi, or, 0);
    b.wire(tie, or, 1);
    b.wire(or, gt);
    return b.build();
  },

  // Gray counter: G1' = EN ? G0 : G1,  G0' = EN ? NOT G1 : G0.
  'adv-13': () => {
    const b = new CircuitBuilder();
    const en = b.input('EN');
    const g1out = b.output('G1');
    const g0out = b.output('G0');
    const d1 = b.dff(); // holds G1
    const d0 = b.dff(); // holds G0
    b.wire(d1, g1out);
    b.wire(d0, g0out);
    const nen = b.gate('NOT');
    const ng1 = b.gate('NOT');
    b.wire(en, nen);
    b.wire(d1, ng1);
    // G1' = (EN AND G0) OR (NOT EN AND G1)
    const g1step = b.gate('AND');
    const g1hold = b.gate('AND');
    const g1next = b.gate('OR');
    b.wire(en, g1step, 0);
    b.wire(d0, g1step, 1);
    b.wire(nen, g1hold, 0);
    b.wire(d1, g1hold, 1);
    b.wire(g1step, g1next, 0);
    b.wire(g1hold, g1next, 1);
    b.wire(g1next, d1);
    // G0' = (EN AND NOT G1) OR (NOT EN AND G0)
    const g0step = b.gate('AND');
    const g0hold = b.gate('AND');
    const g0next = b.gate('OR');
    b.wire(en, g0step, 0);
    b.wire(ng1, g0step, 1);
    b.wire(nen, g0hold, 0);
    b.wire(d0, g0hold, 1);
    b.wire(g0step, g0next, 0);
    b.wire(g0hold, g0next, 1);
    b.wire(g0next, d0);
    return b.build();
  },
};
