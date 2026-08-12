/**
 * Board geometry: node sizes and port positions in *board* (world) coordinates.
 * Pure math shared by the renderer ({@link board}) and hit-testing
 * ({@link picking}) so drawing and picking never drift apart.
 *
 * A node's `pos` is its CENTER. Gates put inputs on the left edge (stacked) and
 * their single output on the right edge. Input terminals expose an output on the
 * right; output terminals expose one input on the left.
 */

import { inputPortCount, isGate } from '../sim/circuit';
import { CircuitNode } from '../sim/types';

/** Board-space grid spacing; placement snaps to this. */
export const GRID = 40;

export const GATE_W = 88;
export const GATE_H = 56;
export const TERM_W = 60;
export const TERM_H = 40;

/** Drawn radius of a port. Touch targets are enlarged separately in picking. */
export const PORT_R = 7;

export interface Vec {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function nodeSize(node: CircuitNode): { w: number; h: number } {
  return isGate(node.kind) ? { w: GATE_W, h: GATE_H } : { w: TERM_W, h: TERM_H };
}

/** Axis-aligned bounds of a node's body in world coordinates. */
export function nodeBounds(node: CircuitNode): Bounds {
  const { w, h } = nodeSize(node);
  const { x, y } = node.pos ?? { x: 0, y: 0 };
  return { minX: x - w / 2, minY: y - h / 2, maxX: x + w / 2, maxY: y + h / 2 };
}

/** Local (relative to center) position of the output port, or null if none. */
export function outputPortLocal(node: CircuitNode): Vec | null {
  if (node.kind === 'output') return null;
  const { w } = nodeSize(node);
  return { x: w / 2, y: 0 };
}

/** Local position of input port `index`. Stacks gate inputs evenly on the left. */
export function inputPortLocal(node: CircuitNode, index: number): Vec {
  const { w, h } = nodeSize(node);
  const n = inputPortCount(node);
  // Evenly distribute n ports across the node height, centered.
  const t = n <= 1 ? 0.5 : (index + 1) / (n + 1);
  return { x: -w / 2, y: (t - 0.5) * h };
}

function center(node: CircuitNode): Vec {
  return node.pos ?? { x: 0, y: 0 };
}

/** World position of the node's output port (throws if it has none). */
export function outputPortPos(node: CircuitNode): Vec {
  const local = outputPortLocal(node);
  if (!local) throw new Error(`node ${node.id} has no output port`);
  const c = center(node);
  return { x: c.x + local.x, y: c.y + local.y };
}

/** World position of input port `index`. */
export function inputPortPos(node: CircuitNode, index: number): Vec {
  const local = inputPortLocal(node, index);
  const c = center(node);
  return { x: c.x + local.x, y: c.y + local.y };
}

/** Snap a world coordinate to the placement grid. */
export function snapToGrid(v: number): number {
  return Math.round(v / GRID) * GRID;
}

export function snapPoint(p: Vec): Vec {
  return { x: snapToGrid(p.x), y: snapToGrid(p.y) };
}

/**
 * Orthogonal routing points for a wire from `from` to `to` (world space).
 * A simple Z-shape: exit the source horizontally, jog vertically at the
 * mid-x, then enter the destination horizontally. Cheap and tidy; not a full
 * autorouter (that's out of scope for v1).
 */
export function wirePathPoints(from: Vec, to: Vec): Vec[] {
  const midX = (from.x + to.x) / 2;
  return [from, { x: midX, y: from.y }, { x: midX, y: to.y }, to];
}

/**
 * Point at fraction `t` (0..1) along a polyline, measured by arc length.
 * Used to place a travelling pulse dot on a wire's route.
 */
export function pointAlongPath(points: Vec[], t: number): Vec {
  if (points.length === 1) return points[0];
  const clamped = Math.max(0, Math.min(1, t));
  let total = 0;
  const segLen: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    segLen.push(len);
    total += len;
  }
  if (total === 0) return points[0];
  let target = clamped * total;
  for (let i = 0; i < segLen.length; i += 1) {
    if (target <= segLen[i]) {
      const f = segLen[i] === 0 ? 0 : target / segLen[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * f,
        y: points[i].y + (points[i + 1].y - points[i].y) * f,
      };
    }
    target -= segLen[i];
  }
  return points[points.length - 1];
}

/** Union bounds over nodes, or null if there are none. */
export function unionBounds(nodes: CircuitNode[]): Bounds | null {
  if (nodes.length === 0) return null;
  let b = nodeBounds(nodes[0]);
  for (let i = 1; i < nodes.length; i += 1) {
    const nb = nodeBounds(nodes[i]);
    b = {
      minX: Math.min(b.minX, nb.minX),
      minY: Math.min(b.minY, nb.minY),
      maxX: Math.max(b.maxX, nb.maxX),
      maxY: Math.max(b.maxY, nb.maxY),
    };
  }
  return b;
}
