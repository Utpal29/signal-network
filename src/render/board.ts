/**
 * Canvas renderer. Draws the circuit from sim state + view state, including live
 * ON/OFF values and (during a run) travelling pulses. Placeholder art (Phase 1–2)
 * — readable, not final. Phase 3 swaps the palette without touching the sim.
 *
 * ON vs OFF is distinguished by more than colour: ON wires are brighter AND
 * thicker, and motion (pulses) carries the signal — satisfying the accessibility
 * requirement that state be readable without relying on hue alone.
 */

import { hasOutputPort, inputPortCount } from '../sim/circuit';
import { Circuit, CircuitNode } from '../sim/types';
import { EvalResult } from '../sim/evaluate';
import { Camera, worldToScreen } from './camera';
import { PulseState } from './animation';
import {
  inputPortPos,
  nodeBounds,
  outputPortPos,
  pointAlongPath,
  PORT_R,
  Vec,
  wirePathPoints,
} from './geometry';

export interface ViewState {
  circuit: Circuit;
  camera: Camera;
  width: number;
  height: number;
  selection: { kind: 'node' | 'wire'; id: string } | null;
  pendingSource: string | null;
  pointerWorld: Vec | null;
  /** Steady evaluation of the circuit under the active inputs (for colouring). */
  values: EvalResult | null;
  /** Animation overlay while a run is playing. */
  pulse: PulseState | null;
}

const COLORS = {
  bg: '#0f1420',
  grid: '#1b2436',
  gate: '#28324a',
  gateStroke: '#3a465e',
  gateStrokeSel: '#7fd7ff',
  gateLit: '#ffce54',
  input: '#2d5a3d',
  output: '#5a2d3d',
  on: '#ffce54',
  off: '#43506e',
  wireOff: '#39465f',
  open: '#e8b84b',
  text: '#dce6ff',
  pending: '#e8b84b',
};

const GRID_SCREEN_MIN = 14;

function drawGrid(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { camera, width, height } = view;
  const step = 40 * camera.scale;
  if (step < GRID_SCREEN_MIN) return;
  ctx.fillStyle = COLORS.grid;
  const startX = ((camera.x % step) + step) % step;
  const startY = ((camera.y % step) + step) % step;
  for (let x = startX; x < width; x += step) {
    for (let y = startY; y < height; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function nodeFill(node: CircuitNode): string {
  if (node.kind === 'input') return COLORS.input;
  if (node.kind === 'output') return COLORS.output;
  return COLORS.gate;
}

function nodeLabel(node: CircuitNode): string {
  if (node.kind === 'input' || node.kind === 'output') return node.terminal ?? '';
  return node.kind;
}

function drivenPorts(circuit: Circuit): Set<string> {
  const s = new Set<string>();
  for (const w of Object.values(circuit.wires)) s.add(`${w.to.node}:${w.to.port}`);
  return s;
}

/** Whether a wire should currently render as energized (its value visible). */
function wireEnergized(view: ViewState, wireId: string): boolean {
  // During a run a wire lights only once its pulse has arrived; otherwise the
  // steady evaluation drives the colour.
  if (view.pulse) return view.pulse.arrived.has(wireId);
  return true;
}

function drawWires(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { circuit, camera, selection, values } = view;
  for (const wire of Object.values(circuit.wires)) {
    const src = circuit.nodes[wire.from.node];
    const dst = circuit.nodes[wire.to.node];
    if (!src || !dst || !hasOutputPort(src)) continue;
    const worldPts = wirePathPoints(outputPortPos(src), inputPortPos(dst, wire.to.port));
    const pts = worldPts.map((w) => worldToScreen(camera, w));
    const on = wireEnergized(view, wire.id) && !!values?.wireValues[wire.id];
    const selected = selection?.kind === 'wire' && selection.id === wire.id;
    ctx.strokeStyle = selected ? COLORS.gateStrokeSel : on ? COLORS.on : COLORS.wireOff;
    ctx.lineWidth = selected ? 4 : on ? 3.5 : 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // Travelling pulse dot.
    if (view.pulse) {
      const t = view.pulse.travelling.find((p) => p.wireId === wire.id);
      if (t) {
        const at = worldToScreen(camera, pointAlongPath(worldPts, t.progress));
        ctx.fillStyle = values?.wireValues[wire.id] ? COLORS.on : COLORS.off;
        ctx.beginPath();
        ctx.arc(at.x, at.y, Math.max(4, 5 * camera.scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPendingWire(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { circuit, camera, pendingSource, pointerWorld } = view;
  if (!pendingSource || !pointerWorld) return;
  const src = circuit.nodes[pendingSource];
  if (!src || !hasOutputPort(src)) return;
  const pts = wirePathPoints(outputPortPos(src), pointerWorld).map((w) => worldToScreen(camera, w));
  ctx.strokeStyle = COLORS.pending;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPort(ctx: CanvasRenderingContext2D, p: Vec, r: number, state: 'on' | 'off' | 'open'): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  if (state === 'open') {
    ctx.fillStyle = COLORS.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.open;
    ctx.stroke();
  } else {
    ctx.fillStyle = state === 'on' ? COLORS.on : COLORS.off;
    ctx.fill();
  }
}

function drawNodes(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { circuit, camera, selection, pendingSource, values, pulse } = view;
  const driven = drivenPorts(circuit);
  const portR = Math.max(3.5, PORT_R * camera.scale);

  for (const node of Object.values(circuit.nodes)) {
    const b = nodeBounds(node);
    const tl = worldToScreen(camera, { x: b.minX, y: b.minY });
    const br = worldToScreen(camera, { x: b.maxX, y: b.maxY });
    const w = br.x - tl.x;
    const h = br.y - tl.y;

    const nodeOn = !!values?.nodeOutputs[node.id];
    const settled = !pulse || pulse.settled.has(node.id);

    roundRect(ctx, tl.x, tl.y, w, h, 8);
    ctx.fillStyle = nodeFill(node);
    ctx.fill();

    const selected = selection?.kind === 'node' && selection.id === node.id;
    const isSource = pendingSource === node.id;
    const lit = nodeOn && settled && node.kind !== 'output';
    ctx.lineWidth = selected || isSource ? 3 : lit ? 2.5 : 1.5;
    ctx.strokeStyle = selected || isSource ? COLORS.gateStrokeSel : lit ? COLORS.gateLit : COLORS.gateStroke;
    ctx.stroke();

    ctx.fillStyle = COLORS.text;
    ctx.font = `${Math.max(11, Math.round(13 * Math.min(camera.scale, 1.3)))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nodeLabel(node), (tl.x + br.x) / 2, (tl.y + br.y) / 2);

    // Ports. Output ports show the node's value; input ports show incoming value
    // (or an "open" ring when unconnected).
    if (hasOutputPort(node)) {
      const state = settled && nodeOn ? 'on' : 'off';
      drawPort(ctx, worldToScreen(camera, outputPortPos(node)), portR, state);
    }
    for (let p = 0; p < inputPortCount(node); p += 1) {
      const connected = driven.has(`${node.id}:${p}`);
      let state: 'on' | 'off' | 'open' = 'open';
      if (connected) {
        const val = inputValueForPort(view, node, p);
        state = val ? 'on' : 'off';
      }
      drawPort(ctx, worldToScreen(camera, inputPortPos(node, p)), portR, state);
    }
  }
}

/** Value arriving at an input port (respecting animation energize state). */
function inputValueForPort(view: ViewState, node: CircuitNode, port: number): boolean {
  const wire = Object.values(view.circuit.wires).find((wr) => wr.to.node === node.id && wr.to.port === port);
  if (!wire) return false;
  if (!wireEnergized(view, wire.id)) return false;
  return !!view.values?.wireValues[wire.id];
}

/** Full-frame draw. Clears and repaints everything. */
export function draw(ctx: CanvasRenderingContext2D, view: ViewState): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, view.width, view.height);
  drawGrid(ctx, view);
  drawWires(ctx, view);
  drawPendingWire(ctx, view);
  drawNodes(ctx, view);
}
