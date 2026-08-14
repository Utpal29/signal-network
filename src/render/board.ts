/**
 * Canvas renderer — "Retro hardware" direction (Phase 3), maxed out.
 *
 * The board is drawn as a real, densely-detailed printed circuit board: green
 * solder-mask substrate with copper-pour hatch, scattered vias and silkscreen
 * fiducials, gates rendered as IC chips (epoxy body, pin-1 notch, reference
 * designators, metal pins), terminals as edge connectors with status LEDs, and
 * gold plated through-holes for ports.
 *
 * DESIGN DISCIPLINE (pillar #1 — clarity over realism): all this detail lives in
 * the *substrate and chrome* and is kept low-contrast, so the play-critical
 * signals stay obvious. A live trace is amber, brighter, thicker, glowing, and
 * flowing (marching copper) — never distinguished by colour alone. Everything
 * decorative sits quietly underneath.
 *
 * The renderer is a pure consumer of sim state; it never mutates circuit logic.
 */

import { hasOutputPort, inputPortCount, isGate, isStateful } from '../sim/circuit';
import { Circuit, CircuitNode } from '../sim/types';
import { EvalResult } from '../sim/evaluate';
import { Camera, screenToWorld, worldToScreen } from './camera';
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
  /** Power-up sweep progress 0..1 for the moment just after Run; null otherwise. */
  powerUp?: number | null;
}

const COLORS = {
  // substrate
  bg: '#08160f',
  bgHi: '#0c2016', // lighter mask under the top-left sheen
  hatch: 'rgba(120, 200, 150, 0.045)', // copper-pour cross-hatch
  vignette: 'rgba(0, 0, 0, 0.55)',
  silk: '#5f9276', // silkscreen ink (fiducials, ref designators, coord labels)

  // copper traces
  on: '#ffb300',
  onCore: '#ffd873',
  off: '#6a5a30',
  wireOff: '#584a28',
  casing: '#05100a', // dark shadow under a trace
  glow: 'rgba(255, 179, 0, 0.85)',
  pulse: '#fff3cf',

  // pads / vias / solder
  pad: '#d9a441',
  padHi: '#ffe6a6',
  padDark: '#7a5a22',
  drill: '#06110b',
  open: '#ffe08a',
  via: '#b8893a',

  // IC chips (gates)
  chip: '#0b1512',
  chipTopBevel: 'rgba(255, 255, 255, 0.07)',
  chipBotBevel: 'rgba(0, 0, 0, 0.45)',
  chipStroke: '#20402f',
  chipLitStroke: '#ffb300',
  pin: '#9a8a5a',
  pinHi: '#d8c78a',

  // connectors (terminals)
  conn: '#123324',
  connStroke: '#2c6a49',
  ledOff: '#3a2c12',

  // text + selection
  text: '#e0f2e2',
  textDim: '#8fc0a2',
  sel: '#8fe6ff', // cool cyan — selection only, never "on"
  good: '#7dffb0',

  // board edge rail + mounting holes
  rail: '#0a2417',
  railEdge: '#2c6a49',
  railHi: 'rgba(180, 230, 200, 0.10)',
  mountRing: '#c9a24a',

  // decorative passives
  resBody: '#b6a06a', // resistor tan
  resLead: '#8f8f96',
  capBody: '#284a86', // electrolytic blue
  capStripe: '#cdd7ef',
  ceramic: '#c9942f', // ceramic-disc mustard
};

/** Resistor colour-band palette (decorative only). */
const BANDS = ['#8a4b2a', '#c0392b', '#e08a1e', '#d4c24a', '#3f7d3f'];

const GRID_SCREEN_MIN = 14;
const CORNER = 3;
const REDUCED_MOTION =
  typeof globalThis.matchMedia === 'function' &&
  globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Stable hash of two integers → [0,1). Drives deterministic via/silk scatter. */
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---- substrate ------------------------------------------------------------

let hatchPattern: CanvasPattern | null = null;
/** Lazily build the diagonal copper-pour cross-hatch as a repeatable pattern. */
function getHatch(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (hatchPattern) return hatchPattern;
  const tile = document.createElement('canvas');
  tile.width = 16;
  tile.height = 16;
  const t = tile.getContext('2d');
  if (!t) return null;
  t.strokeStyle = COLORS.hatch;
  t.lineWidth = 1;
  t.beginPath();
  // two diagonals for a woven hatch
  t.moveTo(0, 16);
  t.lineTo(16, 0);
  t.moveTo(-4, 4);
  t.lineTo(4, -4);
  t.moveTo(12, 20);
  t.lineTo(20, 12);
  t.stroke();
  hatchPattern = ctx.createPattern(tile, 'repeat');
  return hatchPattern;
}

function drawSubstrate(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { width, height, camera } = view;

  // Base solder-mask with a soft top-left sheen.
  const sheen = ctx.createLinearGradient(0, 0, width, height);
  sheen.addColorStop(0, COLORS.bgHi);
  sheen.addColorStop(0.4, COLORS.bg);
  sheen.addColorStop(1, COLORS.bg);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  // Copper-pour hatch, panned/zoomed with the board.
  const hatch = getHatch(ctx);
  if (hatch) {
    ctx.save();
    if ('setTransform' in hatch && typeof (hatch as CanvasPattern).setTransform === 'function') {
      const s = Math.max(0.5, Math.min(2, camera.scale));
      (hatch as CanvasPattern).setTransform(new DOMMatrix([s, 0, 0, s, camera.x, camera.y]));
    }
    ctx.fillStyle = hatch;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/** Scattered vias + silkscreen fiducials/coordinate labels across the board. */
function drawSilkAndVias(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { camera, width, height } = view;
  if (camera.scale < 0.45) return; // too dense to be worth it when zoomed out

  const wtl = screenToWorld(camera, { x: 0, y: 0 });
  const wbr = screenToWorld(camera, { x: width, y: height });

  // --- vias (plated holes dotting the copper pour) ---
  const S = 104;
  const r = Math.max(1.5, 2.6 * camera.scale);
  ctx.save();
  const gx0 = Math.floor(wtl.x / S) - 1;
  const gy0 = Math.floor(wtl.y / S) - 1;
  const gx1 = Math.ceil(wbr.x / S) + 1;
  const gy1 = Math.ceil(wbr.y / S) + 1;
  for (let gx = gx0; gx <= gx1; gx += 1) {
    for (let gy = gy0; gy <= gy1; gy += 1) {
      const h = hash2(gx, gy);
      if (h > 0.4) continue;
      const jx = (hash2(gx + 91, gy) - 0.5) * S * 0.6;
      const jy = (hash2(gx, gy + 57) - 0.5) * S * 0.6;
      const p = worldToScreen(camera, { x: gx * S + jx, y: gy * S + jy });
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.via;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.drill;
      ctx.globalAlpha = 0.5;
      ctx.fill();
    }
  }
  ctx.restore();

  // --- silkscreen fiducials + coordinate labels on a coarser grid ---
  if (camera.scale < 0.6) return;
  const M = 208;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = COLORS.silk;
  ctx.fillStyle = COLORS.silk;
  ctx.lineWidth = 1;
  ctx.font = `${Math.round(9 * Math.min(camera.scale, 1.4))}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const mx0 = Math.floor(wtl.x / M);
  const my0 = Math.floor(wtl.y / M);
  const mx1 = Math.ceil(wbr.x / M);
  const my1 = Math.ceil(wbr.y / M);
  const cross = 5;
  for (let mx = mx0; mx <= mx1; mx += 1) {
    for (let my = my0; my <= my1; my += 1) {
      const p = worldToScreen(camera, { x: mx * M, y: my * M });
      ctx.beginPath();
      ctx.moveTo(p.x - cross, p.y);
      ctx.lineTo(p.x + cross, p.y);
      ctx.moveTo(p.x, p.y - cross);
      ctx.lineTo(p.x, p.y + cross);
      ctx.stroke();
      const col = String.fromCharCode(65 + (((mx % 26) + 26) % 26));
      ctx.fillText(`${col}${((my % 100) + 100) % 100}`, p.x + 7, p.y + 4);
    }
  }
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { camera, width, height } = view;
  const step = 40 * camera.scale;
  if (step < GRID_SCREEN_MIN) return;
  ctx.save();
  ctx.fillStyle = 'rgba(120, 190, 150, 0.05)';
  const startX = ((camera.x % step) + step) % step;
  const startY = ((camera.y % step) + step) % step;
  for (let x = startX; x < width; x += step) {
    for (let y = startY; y < height; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { width, height } = view;
  const g = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.3,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, COLORS.vignette);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

// ---- geometry helpers -----------------------------------------------------

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function nodeLabel(node: CircuitNode): string {
  // Terminals show their friendly label (e.g. "Main"), falling back to the id;
  // uppercased for the silkscreen look. Gates show their type.
  if (node.kind === 'input' || node.kind === 'output') {
    return (node.label ?? node.terminal ?? '').toUpperCase();
  }
  return node.kind;
}

/** Largest font size (px, ≤ base) at which `text` fits within `maxWidth`. */
function fitFontSize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, base: number): number {
  let size = base;
  while (size > 8) {
    ctx.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

function drivenPorts(circuit: Circuit): Set<string> {
  const s = new Set<string>();
  for (const w of Object.values(circuit.wires)) s.add(`${w.to.node}:${w.to.port}`);
  return s;
}

/** Stable reference designators: gates → U1,U2…; inputs → J1,J2…; ordered by id. */
function referenceDesignators(circuit: Circuit): Map<string, string> {
  const map = new Map<string, string>();
  const numeric = (id: string) => parseInt(id.replace(/\D/g, ''), 10) || 0;
  const gates = Object.values(circuit.nodes)
    .filter((n) => isGate(n.kind))
    .sort((a, b) => numeric(a.id) - numeric(b.id));
  gates.forEach((g, i) => map.set(g.id, `U${i + 1}`));
  const inputs = Object.values(circuit.nodes)
    .filter((n) => n.kind === 'input')
    .sort((a, b) => (a.terminal ?? '').localeCompare(b.terminal ?? ''));
  inputs.forEach((n, i) => map.set(n.id, `J${i + 1}`));
  return map;
}

function wireEnergized(view: ViewState, wireId: string): boolean {
  if (view.pulse) return view.pulse.arrived.has(wireId);
  return true;
}

/** Value arriving at an input port (respecting animation energize state). */
function inputValueForPort(view: ViewState, node: CircuitNode, port: number): boolean {
  const wire = Object.values(view.circuit.wires).find((wr) => wr.to.node === node.id && wr.to.port === port);
  if (!wire) return false;
  if (!wireEnergized(view, wire.id)) return false;
  return !!view.values?.wireValues[wire.id];
}

// ---- traces ---------------------------------------------------------------

function strokePath(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

/** A plated through-hole / solder pad (gold annulus + dark drill + sheen). */
function drawPad(ctx: CanvasRenderingContext2D, p: Vec, r: number, state: 'on' | 'off' | 'open'): void {
  ctx.save();
  // gold annulus
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  if (state === 'open') {
    ctx.fillStyle = COLORS.bg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = COLORS.open;
    ctx.stroke();
  } else {
    if (state === 'on') {
      ctx.shadowColor = COLORS.glow;
      ctx.shadowBlur = 9;
    }
    ctx.fillStyle = state === 'on' ? COLORS.on : COLORS.pad;
    ctx.fill();
    ctx.shadowBlur = 0;
    // drill hole
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.drill;
    ctx.fill();
    // specular sheen
    ctx.beginPath();
    ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = state === 'on' ? COLORS.padHi : COLORS.padHi;
    ctx.globalAlpha = 0.6;
    ctx.fill();
  }
  ctx.restore();
}

function drawWires(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { circuit, camera, selection, values } = view;
  const dashPhase = REDUCED_MOTION ? 0 : (globalThis.performance?.now() ?? 0) * 0.012;
  const scale = camera.scale;

  for (const wire of Object.values(circuit.wires)) {
    const src = circuit.nodes[wire.from.node];
    const dst = circuit.nodes[wire.to.node];
    if (!src || !dst || !hasOutputPort(src)) continue;
    const worldPts = wirePathPoints(outputPortPos(src), inputPortPos(dst, wire.to.port));
    const pts = worldPts.map((w) => worldToScreen(camera, w));
    const on = wireEnergized(view, wire.id) && !!values?.wireValues[wire.id];
    const selected = selection?.kind === 'wire' && selection.id === wire.id;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1) dark casing under every trace (gives copper thickness)
    ctx.strokeStyle = COLORS.casing;
    ctx.lineWidth = (on ? 6 : 4) * Math.max(0.6, Math.min(scale, 1.4));
    strokePath(ctx, pts);

    // 2) the copper itself
    if (selected) {
      ctx.strokeStyle = COLORS.sel;
      ctx.lineWidth = 4;
      strokePath(ctx, pts);
    } else if (on) {
      ctx.strokeStyle = COLORS.on;
      ctx.lineWidth = 3.6;
      ctx.shadowColor = COLORS.glow;
      ctx.shadowBlur = 8;
      strokePath(ctx, pts);
      // bright marching core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = COLORS.onCore;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -dashPhase;
      strokePath(ctx, pts);
    } else {
      ctx.strokeStyle = COLORS.wireOff;
      ctx.lineWidth = 2.2;
      strokePath(ctx, pts);
    }
    ctx.restore();

    // 3) vias at each interior bend (routed-trace look)
    ctx.save();
    for (let i = 1; i < pts.length - 1; i += 1) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, Math.max(1.8, 2.6 * scale), 0, Math.PI * 2);
      ctx.fillStyle = on ? COLORS.on : COLORS.via;
      if (on) {
        ctx.shadowColor = COLORS.glow;
        ctx.shadowBlur = 6;
      }
      ctx.fill();
    }
    ctx.restore();

    // 4) travelling pulse dot (brightest thing on the wire)
    if (view.pulse) {
      const t = view.pulse.travelling.find((p) => p.wireId === wire.id);
      if (t) {
        const at = worldToScreen(camera, pointAlongPath(worldPts, t.progress));
        ctx.save();
        ctx.fillStyle = values?.wireValues[wire.id] ? COLORS.pulse : COLORS.off;
        if (values?.wireValues[wire.id]) {
          ctx.shadowColor = COLORS.glow;
          ctx.shadowBlur = 12;
        }
        ctx.beginPath();
        ctx.arc(at.x, at.y, Math.max(4, 5 * scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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
  ctx.save();
  ctx.strokeStyle = COLORS.open;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  strokePath(ctx, pts);
  ctx.restore();
}

// ---- nodes: IC chips + connectors ----------------------------------------

/** Short metal pin stub protruding from a chip edge toward a port. */
function drawPin(ctx: CanvasRenderingContext2D, from: Vec, to: Vec, scale: number): void {
  ctx.save();
  ctx.strokeStyle = COLORS.pin;
  ctx.lineCap = 'butt';
  ctx.lineWidth = Math.max(2.5, 4 * scale);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.strokeStyle = COLORS.pinHi;
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y - 1);
  ctx.lineTo(to.x, to.y - 1);
  ctx.stroke();
  ctx.restore();
}

function drawGate(
  ctx: CanvasRenderingContext2D,
  view: ViewState,
  node: CircuitNode,
  designator: string,
): void {
  const { camera, selection, pendingSource, values, pulse } = view;
  const scale = camera.scale;
  const b = nodeBounds(node);
  const tl = worldToScreen(camera, { x: b.minX, y: b.minY });
  const br = worldToScreen(camera, { x: b.maxX, y: b.maxY });
  const w = br.x - tl.x;
  const h = br.y - tl.y;

  const nodeOn = !!values?.nodeOutputs[node.id];
  const settled = !pulse || pulse.settled.has(node.id);
  const lit = nodeOn && settled;
  const selected = selection?.kind === 'node' && selection.id === node.id;
  const isSource = pendingSource === node.id;

  // pins first (behind the body), one per port
  for (let p = 0; p < inputPortCount(node); p += 1) {
    const port = worldToScreen(camera, inputPortPos(node, p));
    drawPin(ctx, { x: port.x + 6, y: port.y }, { x: tl.x, y: port.y }, scale);
  }
  if (hasOutputPort(node)) {
    const op = worldToScreen(camera, outputPortPos(node));
    drawPin(ctx, { x: br.x, y: op.y }, { x: op.x - 6, y: op.y }, scale);
  }

  // chip body with bevel + optional lit bloom
  ctx.save();
  roundRectPath(ctx, tl.x, tl.y, w, h, CORNER);
  if (lit && !selected && !isSource) {
    ctx.shadowColor = COLORS.glow;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = COLORS.chip;
  ctx.fill();
  ctx.restore();

  // bevel edges
  ctx.save();
  roundRectPath(ctx, tl.x + 1, tl.y + 1, w - 2, h - 2, CORNER);
  ctx.clip();
  ctx.strokeStyle = COLORS.chipTopBevel;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y + 1);
  ctx.lineTo(br.x, tl.y + 1);
  ctx.stroke();
  ctx.strokeStyle = COLORS.chipBotBevel;
  ctx.beginPath();
  ctx.moveTo(tl.x, br.y - 1);
  ctx.lineTo(br.x, br.y - 1);
  ctx.stroke();
  ctx.restore();

  // outline
  ctx.save();
  roundRectPath(ctx, tl.x, tl.y, w, h, CORNER);
  ctx.lineWidth = selected || isSource ? 3 : lit ? 2.2 : 1.4;
  ctx.strokeStyle = selected || isSource ? COLORS.sel : lit ? COLORS.chipLitStroke : COLORS.chipStroke;
  ctx.stroke();
  ctx.restore();

  // pin-1 notch (half-circle cut, top edge) + pin-1 dot
  const cx = (tl.x + br.x) / 2;
  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.beginPath();
  ctx.arc(cx, tl.y, Math.max(2.5, 3.5 * scale), 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = COLORS.textDim;
  ctx.beginPath();
  ctx.arc(tl.x + Math.max(7, 9 * scale), tl.y + Math.max(7, 9 * scale), Math.max(1.3, 1.8 * scale), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // silkscreen: reference designator above, gate type centered
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (scale > 0.55) {
    ctx.fillStyle = COLORS.silk;
    ctx.globalAlpha = 0.85;
    ctx.font = `${Math.round(9 * Math.min(scale, 1.4))}px ui-monospace, Menlo, monospace`;
    ctx.fillText(designator, cx, tl.y - 4);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = lit ? COLORS.text : COLORS.textDim;
  const size = Math.max(11, Math.round(13 * Math.min(scale, 1.3)));
  ctx.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  ctx.textBaseline = 'middle';
  ctx.fillText(nodeLabel(node), cx, (tl.y + br.y) / 2 + 1);
  ctx.restore();

  // Stateful markers, schematic-style.
  if (isStateful(node.kind) && scale > 0.5) {
    ctx.save();
    ctx.strokeStyle = lit ? COLORS.chipLitStroke : COLORS.textDim;
    ctx.lineWidth = 1.5;
    const s = Math.max(4, 6 * scale);
    if (node.kind === 'CLOCK') {
      // A little square wave under the label — the oscillator glyph.
      const y = br.y - Math.max(9, 11 * scale);
      const u = Math.max(3, 4 * scale);
      ctx.beginPath();
      ctx.moveTo(cx - 2 * u, y + u);
      ctx.lineTo(cx - 2 * u, y - u);
      ctx.lineTo(cx, y - u);
      ctx.lineTo(cx, y + u);
      ctx.lineTo(cx + 2 * u, y + u);
      ctx.lineTo(cx + 2 * u, y - u);
      ctx.stroke();
    } else {
      // DFF: a ▷ at the data-input edge (edge-triggered memory).
      const port = worldToScreen(camera, inputPortPos(node, 0));
      ctx.beginPath();
      ctx.moveTo(tl.x + 3, port.y - s);
      ctx.lineTo(tl.x + 3 + s, port.y);
      ctx.lineTo(tl.x + 3, port.y + s);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTerminal(ctx: CanvasRenderingContext2D, view: ViewState, node: CircuitNode): void {
  const { camera, selection, pendingSource, values, pulse } = view;
  const scale = camera.scale;
  const b = nodeBounds(node);
  const tl = worldToScreen(camera, { x: b.minX, y: b.minY });
  const br = worldToScreen(camera, { x: b.maxX, y: b.maxY });
  const w = br.x - tl.x;
  const h = br.y - tl.y;
  const isInput = node.kind === 'input';

  const on = isInput
    ? !!values?.nodeOutputs[node.id]
    : inputValueForPort(view, node, 0);
  const settled = !pulse || pulse.settled.has(node.id);
  const live = on && (isInput || settled);
  const selected = selection?.kind === 'node' && selection.id === node.id;
  const isSource = pendingSource === node.id;

  // connector body
  ctx.save();
  roundRectPath(ctx, tl.x, tl.y, w, h, CORNER);
  ctx.fillStyle = COLORS.conn;
  ctx.fill();
  ctx.lineWidth = selected || isSource ? 3 : 1.4;
  ctx.strokeStyle = selected || isSource ? COLORS.sel : COLORS.connStroke;
  ctx.stroke();
  ctx.restore();

  // gold contact fingers on the wiring edge (right for input, left for output)
  ctx.save();
  const fingerX = isInput ? br.x - 6 : tl.x + 2;
  ctx.fillStyle = COLORS.pad;
  for (let i = 0; i < 3; i += 1) {
    const fy = tl.y + h * (0.28 + i * 0.22);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(fingerX, fy - 2, 4, 4);
  }
  ctx.restore();

  // status LED
  ctx.save();
  const ledX = isInput ? tl.x + 12 : br.x - 12;
  const ledY = tl.y + 12;
  ctx.beginPath();
  ctx.arc(ledX, ledY, Math.max(3, 4 * scale), 0, Math.PI * 2);
  if (live) {
    ctx.shadowColor = COLORS.glow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = COLORS.on;
  } else {
    ctx.fillStyle = COLORS.ledOff;
  }
  ctx.fill();
  ctx.restore();

  // label (fit to the box so long ship-system names don't overflow) + 1/0 value
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = live ? COLORS.text : COLORS.textDim;
  const label = nodeLabel(node);
  const base = Math.round(13 * Math.min(scale, 1.3));
  const size = fitFontSize(ctx, label, w - 14, base);
  ctx.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  const labelY = isInput ? (tl.y + br.y) / 2 - 4 : (tl.y + br.y) / 2 + 1;
  ctx.fillText(label, (tl.x + br.x) / 2, labelY);
  if (isInput && scale > 0.5) {
    ctx.fillStyle = live ? COLORS.on : COLORS.textDim;
    ctx.font = `${Math.round(10 * Math.min(scale, 1.3))}px ui-monospace, Menlo, monospace`;
    ctx.fillText(on ? '1' : '0', (tl.x + br.x) / 2, br.y - 9);
  }
  ctx.restore();
}

function drawNodes(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { circuit, camera, values, pulse } = view;
  const driven = drivenPorts(circuit);
  const designators = referenceDesignators(circuit);
  const portR = Math.max(3.5, PORT_R * camera.scale);
  const settledOf = (id: string) => !pulse || pulse.settled.has(id);

  for (const node of Object.values(circuit.nodes)) {
    if (isGate(node.kind)) drawGate(ctx, view, node, designators.get(node.id) ?? '');
    else drawTerminal(ctx, view, node);

    // ports (gold plated through-holes) drawn on top of pins/body
    if (hasOutputPort(node)) {
      const on = !!values?.nodeOutputs[node.id] && settledOf(node.id);
      drawPad(ctx, worldToScreen(camera, outputPortPos(node)), portR, on ? 'on' : 'off');
    }
    for (let p = 0; p < inputPortCount(node); p += 1) {
      const connected = driven.has(`${node.id}:${p}`);
      const state = !connected ? 'open' : inputValueForPort(view, node, p) ? 'on' : 'off';
      drawPad(ctx, worldToScreen(camera, inputPortPos(node, p)), portR, state);
    }
  }
}

// ---- decorative passives (resistors / capacitors between chips) -----------

function drawResistor(ctx: CanvasRenderingContext2D, c: Vec, len: number, vertical: boolean, seed: number): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  if (vertical) ctx.rotate(Math.PI / 2);
  const bodyLen = len * 0.62;
  const bodyH = Math.max(4, len * 0.3);
  // leads
  ctx.strokeStyle = COLORS.resLead;
  ctx.lineWidth = Math.max(1, len * 0.05);
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(len / 2, 0);
  ctx.stroke();
  // body
  ctx.fillStyle = COLORS.resBody;
  ctx.beginPath();
  ctx.roundRect?.(-bodyLen / 2, -bodyH / 2, bodyLen, bodyH, bodyH * 0.4);
  if (!ctx.roundRect) ctx.rect(-bodyLen / 2, -bodyH / 2, bodyLen, bodyH);
  ctx.fill();
  // colour bands
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = BANDS[Math.floor(hash2(seed + i, seed) * BANDS.length)];
    const bx = -bodyLen / 2 + bodyLen * (0.22 + i * 0.22);
    ctx.fillRect(bx, -bodyH / 2, Math.max(1.2, bodyLen * 0.08), bodyH);
  }
  ctx.restore();
}

function drawCapacitor(ctx: CanvasRenderingContext2D, c: Vec, r: number, electrolytic: boolean): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.strokeStyle = COLORS.resLead;
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.lineTo(0, r * 1.7);
  ctx.moveTo(-r * 0.5, r);
  ctx.lineTo(-r * 0.5, r * 1.5);
  ctx.stroke();
  if (electrolytic) {
    ctx.fillStyle = COLORS.capBody;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.capStripe; // polarity stripe
    ctx.fillRect(-r, -r * 0.2, r * 0.5, r * 0.4);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    ctx.fillStyle = COLORS.ceramic; // ceramic disc
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Scatter decorative passives on empty board areas, avoiding real components. */
function drawDecorations(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { camera, width, height, circuit } = view;
  if (camera.scale < 0.55) return;
  const centers = Object.values(circuit.nodes).map((n) => n.pos ?? { x: 0, y: 0 });
  const wtl = screenToWorld(camera, { x: 0, y: 0 });
  const wbr = screenToWorld(camera, { x: width, y: height });
  const D = 150;
  ctx.save();
  ctx.globalAlpha = 0.9;
  for (let gx = Math.floor(wtl.x / D) - 1; gx <= Math.ceil(wbr.x / D) + 1; gx += 1) {
    for (let gy = Math.floor(wtl.y / D) - 1; gy <= Math.ceil(wbr.y / D) + 1; gy += 1) {
      const h = hash2(gx * 3 + 11, gy * 7 + 5);
      if (h > 0.34) continue;
      const wx = gx * D + (hash2(gx + 3, gy) - 0.5) * D * 0.7;
      const wy = gy * D + (hash2(gx, gy + 9) - 0.5) * D * 0.7;
      // keep clear of actual components
      let tooClose = false;
      for (const c of centers) {
        if (Math.abs(c.x - wx) < 90 && Math.abs(c.y - wy) < 70) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const p = worldToScreen(camera, { x: wx, y: wy });
      const kind = hash2(gx + 1, gy + 2);
      if (kind < 0.5) {
        drawResistor(ctx, p, Math.max(16, 26 * camera.scale), hash2(gx, gy + 4) > 0.5, gx * 13 + gy);
      } else {
        drawCapacitor(ctx, p, Math.max(5, 7 * camera.scale), kind < 0.78);
      }
    }
  }
  ctx.restore();
}

// ---- celebratory power-up sweep -------------------------------------------

function drawPowerUp(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const p = view.powerUp;
  if (p == null) return;
  const { width, height } = view;
  const bandW = width * 0.22;
  const cx = -bandW + p * (width + 2 * bandW);
  const env = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI); // fade in/out
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(cx - bandW, 0, cx + bandW, 0);
  g.addColorStop(0, 'rgba(255,179,0,0)');
  g.addColorStop(0.5, `rgba(255,206,80,${0.28 * env})`);
  g.addColorStop(1, 'rgba(255,179,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - bandW, 0, bandW * 2, height);
  ctx.restore();
}

// ---- CRT sheen + scanlines ------------------------------------------------

let scanlinePattern: CanvasPattern | null = null;
/** Cache a 1-line-per-3px scanline tile so we fill once instead of looping. */
function getScanlines(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (scanlinePattern) return scanlinePattern;
  const tile = document.createElement('canvas');
  tile.width = 1;
  tile.height = 3;
  const t = tile.getContext('2d');
  if (!t) return null;
  t.fillStyle = 'rgba(0, 0, 0, 0.045)';
  t.fillRect(0, 0, 1, 1);
  scanlinePattern = ctx.createPattern(tile, 'repeat');
  return scanlinePattern;
}

function drawScanlines(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { width, height } = view;
  ctx.save();
  const lines = getScanlines(ctx);
  if (lines) {
    ctx.fillStyle = lines;
    ctx.fillRect(0, 0, width, height);
  }
  // soft glass reflection near the top
  const sheen = ctx.createLinearGradient(0, 0, 0, height * 0.5);
  sheen.addColorStop(0, 'rgba(180, 230, 200, 0.05)');
  sheen.addColorStop(1, 'rgba(180, 230, 200, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height * 0.5);
  ctx.restore();
}

// ---- board-edge rail with mounting holes ----------------------------------

function drawRail(ctx: CanvasRenderingContext2D, view: ViewState): void {
  const { width, height } = view;
  const band = 15;
  ctx.save();

  // rail band (four sides) — punch the interior out so only the frame paints
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(band, band, width - 2 * band, height - 2 * band);
  ctx.fillStyle = COLORS.rail;
  ctx.fill('evenodd');

  // silkscreen inner + outer edge lines
  ctx.strokeStyle = COLORS.railEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(band + 0.5, band + 0.5, width - 2 * band - 1, height - 2 * band - 1);
  ctx.strokeStyle = COLORS.railHi;
  ctx.strokeRect(1.5, 1.5, width - 3, height - 3);

  // corner mounting holes
  const holeR = 6;
  const inset = band / 2 + 1;
  const corners: Vec[] = [
    { x: inset + 3, y: inset + 3 },
    { x: width - inset - 3, y: inset + 3 },
    { x: inset + 3, y: height - inset - 3 },
    { x: width - inset - 3, y: height - inset - 3 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, holeR, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.mountRing;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y, holeR * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.drill;
    ctx.fill();
    // silkscreen ring
    ctx.beginPath();
    ctx.arc(c.x, c.y, holeR + 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.railEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // gold edge-connector fingers along the bottom rail
  ctx.fillStyle = COLORS.pad;
  const fingerW = 7;
  const gap = 6;
  const startX = width * 0.34;
  const endX = width * 0.66;
  for (let x = startX; x < endX; x += fingerW + gap) {
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, height - band + 3, fingerW, band - 5);
  }
  ctx.globalAlpha = 1;

  // silkscreen board label
  ctx.fillStyle = COLORS.silk;
  ctx.globalAlpha = 0.7;
  ctx.font = '9px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('SIGNAL-NET · REV.3', width - band - 4, height - band - 4);
  ctx.restore();
}

/**
 * Full-frame draw. Layer order (bottom→top): substrate, reference marks,
 * decorative passives, signal traces, live parts, the celebratory sweep, then
 * the CRT sheen and the physical board-edge rail framing it all.
 */
export function draw(ctx: CanvasRenderingContext2D, view: ViewState): void {
  drawSubstrate(ctx, view);
  drawGrid(ctx, view);
  drawSilkAndVias(ctx, view);
  drawDecorations(ctx, view);
  drawWires(ctx, view);
  drawPendingWire(ctx, view);
  drawNodes(ctx, view);
  drawPowerUp(ctx, view);
  drawVignette(ctx, view);
  drawScanlines(ctx, view);
  drawRail(ctx, view);
}
