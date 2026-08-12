/**
 * Hit-testing: map a screen point to what's under it. Ports win over node
 * bodies, which win over wires, which win over empty board. Port touch targets
 * are enlarged to a minimum size so they're thumb-friendly even when drawn
 * small (mobile-first requirement).
 */

import { hasOutputPort, inputPortCount } from '../sim/circuit';
import { Circuit } from '../sim/types';
import { Camera, worldToScreen } from './camera';
import {
  inputPortPos,
  nodeBounds,
  outputPortPos,
  PORT_R,
  Vec,
  wirePathPoints,
} from './geometry';

/** Minimum port touch radius in screen px (≈44px diameter target). */
export const MIN_PORT_TOUCH = 22;
/** Wire pick tolerance in screen px. */
export const WIRE_TOUCH = 10;

export type Pick =
  | { kind: 'output'; node: string }
  | { kind: 'input'; node: string; port: number }
  | { kind: 'node'; node: string }
  | { kind: 'wire'; wire: string }
  | { kind: 'empty' };

function dist2(a: Vec, b: Vec): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Squared distance from point p to segment ab. */
function distToSegment2(p: Vec, a: Vec, b: Vec): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return dist2(p, a);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist2(p, { x: a.x + t * abx, y: a.y + t * aby });
}

/**
 * Return the top-most thing under `screen`. Ports are checked in screen space
 * with an enlarged radius; the closest port within tolerance wins.
 */
export function hitTest(circuit: Circuit, cam: Camera, screen: Vec): Pick {
  const portRadius = Math.max(PORT_R * cam.scale, MIN_PORT_TOUCH);
  const portR2 = portRadius * portRadius;

  let best: { pick: Pick; d2: number } | null = null;
  const consider = (pick: Pick, worldPos: Vec) => {
    const d2 = dist2(screen, worldToScreen(cam, worldPos));
    if (d2 <= portR2 && (!best || d2 < best.d2)) best = { pick, d2 };
  };

  for (const node of Object.values(circuit.nodes)) {
    if (hasOutputPort(node)) consider({ kind: 'output', node: node.id }, outputPortPos(node));
    for (let p = 0; p < inputPortCount(node); p += 1) {
      consider({ kind: 'input', node: node.id, port: p }, inputPortPos(node, p));
    }
  }
  if (best) return (best as { pick: Pick }).pick;

  // Node bodies (world-space bounds test).
  for (const node of Object.values(circuit.nodes)) {
    const b = nodeBounds(node);
    const tl = worldToScreen(cam, { x: b.minX, y: b.minY });
    const br = worldToScreen(cam, { x: b.maxX, y: b.maxY });
    if (screen.x >= tl.x && screen.x <= br.x && screen.y >= tl.y && screen.y <= br.y) {
      return { kind: 'node', node: node.id };
    }
  }

  // Wires (screen-space distance to the routed polyline).
  const wireTol2 = WIRE_TOUCH * WIRE_TOUCH;
  for (const wire of Object.values(circuit.wires)) {
    const src = circuit.nodes[wire.from.node];
    const dst = circuit.nodes[wire.to.node];
    if (!src || !dst || !hasOutputPort(src)) continue;
    const pts = wirePathPoints(outputPortPos(src), inputPortPos(dst, wire.to.port)).map((w) =>
      worldToScreen(cam, w),
    );
    for (let i = 1; i < pts.length; i += 1) {
      if (distToSegment2(screen, pts[i - 1], pts[i]) <= wireTol2) {
        return { kind: 'wire', wire: wire.id };
      }
    }
  }

  return { kind: 'empty' };
}
