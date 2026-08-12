import { describe, expect, it } from 'vitest';
import { CircuitNode } from '../../sim/types';
import {
  GATE_H,
  GATE_W,
  GRID,
  inputPortPos,
  nodeBounds,
  outputPortPos,
  snapPoint,
  snapToGrid,
  unionBounds,
  wirePathPoints,
} from '../geometry';

const gate = (x: number, y: number): CircuitNode => ({ id: 'g', kind: 'AND', pos: { x, y } });
const input = (x: number, y: number): CircuitNode => ({ id: 'in:A', kind: 'input', terminal: 'A', pos: { x, y } });
const output = (x: number, y: number): CircuitNode => ({ id: 'out:O', kind: 'output', terminal: 'O', pos: { x, y } });

describe('geometry', () => {
  it('nodeBounds is centered on pos', () => {
    const b = nodeBounds(gate(100, 50));
    expect(b).toEqual({
      minX: 100 - GATE_W / 2,
      minY: 50 - GATE_H / 2,
      maxX: 100 + GATE_W / 2,
      maxY: 50 + GATE_H / 2,
    });
  });

  it('defaults missing pos to origin', () => {
    const b = nodeBounds({ id: 'g', kind: 'AND' });
    expect(b.minX).toBe(-GATE_W / 2);
  });

  it('output port sits on the right edge; gate has none as a sink only for outputs', () => {
    expect(outputPortPos(gate(0, 0))).toEqual({ x: GATE_W / 2, y: 0 });
    expect(() => outputPortPos(output(0, 0))).toThrow(/no output port/);
  });

  it('stacks two gate inputs symmetrically on the left edge', () => {
    const p0 = inputPortPos(gate(0, 0), 0);
    const p1 = inputPortPos(gate(0, 0), 1);
    expect(p0.x).toBe(-GATE_W / 2);
    expect(p1.x).toBe(-GATE_W / 2);
    expect(p0.y).toBeLessThan(0);
    expect(p1.y).toBeGreaterThan(0);
    expect(p0.y).toBeCloseTo(-p1.y, 10); // symmetric about center
  });

  it('centers a single input (NOT / output terminal)', () => {
    const notGate: CircuitNode = { id: 'n', kind: 'NOT', pos: { x: 0, y: 0 } };
    expect(inputPortPos(notGate, 0).y).toBe(0);
    expect(inputPortPos(output(0, 0), 0).y).toBe(0);
  });

  it('snaps to the grid', () => {
    expect(snapToGrid(19)).toBe(0);
    expect(snapToGrid(21)).toBe(GRID);
    expect(snapToGrid(GRID * 2 + 5)).toBe(GRID * 2);
    expect(snapPoint({ x: GRID + 3, y: GRID * 3 - 4 })).toEqual({ x: GRID, y: GRID * 3 });
  });

  it('wirePathPoints makes a 4-point Z route', () => {
    const pts = wirePathPoints({ x: 0, y: 0 }, { x: 100, y: 40 });
    expect(pts).toHaveLength(4);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[3]).toEqual({ x: 100, y: 40 });
    expect(pts[1].x).toBe(50); // jog at mid-x
    expect(pts[2].x).toBe(50);
  });

  it('unionBounds spans all nodes, or null when empty', () => {
    expect(unionBounds([])).toBeNull();
    const b = unionBounds([input(-200, 0), output(200, 0)]);
    expect(b?.minX).toBeLessThan(-100);
    expect(b?.maxX).toBeGreaterThan(100);
  });
});
