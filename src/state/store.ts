/**
 * Game store (Zustand). Holds the editable circuit, the camera, all interaction
 * state (armed gate, in-progress wire, selection), and the Phase 2 game loop:
 * active inputs, the running animation, scoring/progress, hints and victory.
 *
 * Actions are semantic — the board/input layer translates gestures into these
 * calls, and React components subscribe for re-render. v1 is fully client-side;
 * persistence goes through {@link ProgressStore} so a backend can slot in later.
 */

import { create } from 'zustand';
import {
  addGate,
  connect,
  createLevelCircuit,
  disconnect,
  gateCount,
  gateCountsByType,
  hasCycle,
  removeNode,
} from '../sim/circuit';
import { Bit, Circuit, GateType, LevelSpec } from '../sim/types';
import { propagate, Wave } from '../sim/propagate';
import { verify } from '../sim/verify';
import { LEVELS } from '../levels';
import { Camera, makeCamera, panBy, zoomAt, zoomToFit } from '../render/camera';
import { GRID, snapPoint, unionBounds, Vec } from '../render/geometry';
import {
  createProgressStore,
  ProgressStore,
  ScoreRecord,
  starsFor,
} from './progress';
import { sound } from '../audio/sound';

export type Selection = { kind: 'node'; id: string } | { kind: 'wire'; id: string };
/** Top-level app screens. `title` is the landing hero; `menu` is level select. */
export type Screen = 'title' | 'menu' | 'play' | 'manual';
export type Speed = 'slow' | 'fast';

/** Board-time a pulse takes to cross one wire (must match the animation sampler). */
export const TRAVEL = 1;
/** Real milliseconds per board-time unit, per speed setting. */
export const SPEED_MS: Record<Speed, number> = { slow: 650, fast: 240 };

export interface Victory {
  levelId: string;
  stars: number;
  gateCount: number;
  parGates: number;
  hintUsed: boolean;
}

const progressStore: ProgressStore = createProgressStore();
const SPEED_KEY = 'signal-network:speed:v1';

function loadSpeed(): Speed {
  try {
    return globalThis.localStorage?.getItem(SPEED_KEY) === 'slow' ? 'slow' : 'fast';
  } catch {
    return 'fast';
  }
}
function saveSpeed(speed: Speed): void {
  try {
    globalThis.localStorage?.setItem(SPEED_KEY, speed);
  } catch {
    // persistence is best-effort
  }
}

const ONBOARDING_KEY = 'signal-network:onboarding:v1';

function loadOnboarding(): Record<string, boolean> {
  try {
    const raw = globalThis.localStorage?.getItem(ONBOARDING_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}
function saveOnboarding(seen: Record<string, boolean>): void {
  try {
    globalThis.localStorage?.setItem(ONBOARDING_KEY, JSON.stringify(seen));
  } catch {
    // best-effort
  }
}

const bitToBool = (b: Bit): boolean => b === 1;

export interface GameState {
  screen: Screen;
  level: LevelSpec;
  circuit: Circuit;
  camera: Camera;
  armedGate: GateType | null;
  pendingSource: string | null;
  selection: Selection | null;
  message: string | null;
  viewport: { width: number; height: number };

  // ---- game loop ----
  /** Input assignment currently loaded on the board (for display + animation). */
  activeInputs: Record<string, boolean>;
  running: boolean;
  wave: Wave | null;
  runStartedAt: number;
  speed: Speed;
  hintUsed: boolean;
  hintVisible: boolean;
  victory: Victory | null;
  /** Whether the current run's circuit passes every test (drives win on finish). */
  runPassed: boolean;
  progress: Record<string, ScoreRecord>;
  muted: boolean;
  /** Level ids whose onboarding overlay has been dismissed (persisted). */
  onboardingSeen: Record<string, boolean>;

  // ---- navigation / level lifecycle ----
  goToTitle: () => void;
  goToMenu: () => void;
  goToManual: () => void;
  openLevel: (level: LevelSpec) => void;
  /** The next level to play: first unsolved, or the last if all are cleared. */
  continueLevel: () => LevelSpec;
  gatesRemaining: (type: GateType) => number;
  toggleMute: () => void;
  markOnboardingSeen: (levelId: string) => void;

  // ---- palette / placement ----
  armGate: (type: GateType) => void;
  disarm: () => void;
  placeGate: (world: Vec) => void;

  // ---- wiring ----
  beginWire: (sourceNode: string) => void;
  completeWire: (destNode: string, destPort: number) => void;
  cancelWire: () => void;

  // ---- selection / deletion ----
  select: (sel: Selection) => void;
  clearSelection: () => void;
  deleteSelected: () => void;
  deleteNode: (id: string) => void;
  deleteWire: (id: string) => void;

  // ---- inputs / run ----
  toggleInput: (terminal: string) => void;
  loadTestInputs: (inputs: Record<string, boolean>) => void;
  run: () => void;
  skipRun: () => void;
  stopRun: () => void;
  onAnimationComplete: () => void;
  setSpeed: (speed: Speed) => void;

  // ---- hint / victory ----
  useHint: () => void;
  dismissVictory: () => void;

  // ---- camera ----
  panCamera: (dx: number, dy: number) => void;
  zoomCamera: (factor: number, anchor: Vec) => void;
  setViewport: (width: number, height: number) => void;
  fitToView: () => void;

  setMessage: (message: string | null) => void;
}

/** Lay out a level's terminals: inputs down the left, outputs down the right. */
export function layoutLevel(level: LevelSpec): Circuit {
  const circuit = createLevelCircuit(level);
  const colGap = GRID * 12;
  const rowGap = GRID * 2.5;
  const place = (ids: string[], prefix: 'in' | 'out', x: number) => {
    ids.forEach((id, i) => {
      const node = circuit.nodes[`${prefix}:${id}`];
      const y = (i - (ids.length - 1) / 2) * rowGap;
      node.pos = snapPoint({ x, y });
    });
  };
  place(level.inputs.map((t) => t.id), 'in', -colGap / 2);
  place(level.outputs.map((t) => t.id), 'out', colGap / 2);
  return circuit;
}

/** Default input assignment for a freshly opened level (its first test case). */
function defaultInputs(level: LevelSpec): Record<string, boolean> {
  const first = level.tests[0]?.in ?? {};
  const out: Record<string, boolean> = {};
  for (const t of level.inputs) out[t.id] = bitToBool(first[t.id] ?? 0);
  return out;
}

export const useGame = create<GameState>((set, get) => ({
  screen: 'title',
  level: undefined as unknown as LevelSpec,
  circuit: { nodes: {}, wires: {} },
  camera: makeCamera(),
  armedGate: null,
  pendingSource: null,
  selection: null,
  message: null,
  viewport: { width: 0, height: 0 },

  activeInputs: {},
  running: false,
  wave: null,
  runStartedAt: 0,
  speed: loadSpeed(),
  hintUsed: false,
  hintVisible: false,
  victory: null,
  runPassed: false,
  progress: progressStore.all(),
  muted: sound.isMuted(),
  onboardingSeen: loadOnboarding(),

  goToTitle: () => set({ screen: 'title', running: false, wave: null, victory: null }),
  goToMenu: () => set({ screen: 'menu', running: false, wave: null, victory: null }),
  goToManual: () => set({ screen: 'manual' }),

  continueLevel: () => {
    // The imports are at module scope; LEVELS is the campaign in play order.
    const { progress } = get();
    const next = LEVELS.find((l) => !progress[l.id]);
    return next ?? LEVELS[LEVELS.length - 1];
  },

  toggleMute: () => {
    const next = !get().muted;
    sound.setMuted(next);
    set({ muted: next });
  },

  markOnboardingSeen: (levelId) =>
    set((s) => {
      const onboardingSeen = { ...s.onboardingSeen, [levelId]: true };
      saveOnboarding(onboardingSeen);
      return { onboardingSeen };
    }),

  openLevel: (level) =>
    set({
      screen: 'play',
      level,
      circuit: layoutLevel(level),
      camera: makeCamera(),
      armedGate: null,
      pendingSource: null,
      selection: null,
      message: null,
      activeInputs: defaultInputs(level),
      running: false,
      wave: null,
      runStartedAt: 0,
      hintUsed: false,
      hintVisible: false,
      victory: null,
      runPassed: false,
    }),

  gatesRemaining: (type) => {
    const { level, circuit } = get();
    const allowed = level.palette[type] ?? 0;
    return allowed - gateCountsByType(circuit)[type];
  },

  armGate: (type) => {
    if (get().gatesRemaining(type) <= 0) {
      set({ message: `No ${type} gates left` });
      return;
    }
    set({ armedGate: type, pendingSource: null, selection: null, message: null });
  },

  disarm: () => set({ armedGate: null }),

  placeGate: (world) => {
    const { armedGate, circuit } = get();
    if (!armedGate) return;
    if (get().gatesRemaining(armedGate) <= 0) {
      set({ armedGate: null, message: `No ${armedGate} gates left` });
      return;
    }
    const { circuit: next, id } = addGate(circuit, armedGate, snapPoint(world));
    const stillArmed = (get().level.palette[armedGate] ?? 0) - gateCountsByType(next)[armedGate] > 0;
    sound.place();
    set({
      circuit: next,
      selection: { kind: 'node', id },
      armedGate: stillArmed ? armedGate : null,
      message: null,
      running: false,
    });
  },

  beginWire: (sourceNode) => set({ pendingSource: sourceNode, selection: null, message: null }),

  completeWire: (destNode, destPort) => {
    const { pendingSource, circuit } = get();
    if (!pendingSource) return;
    const result = connect(circuit, { node: pendingSource, port: 0 }, { node: destNode, port: destPort });
    if (!result.ok) {
      const reason = result.error === 'dest-occupied' ? 'That input is already wired' : 'Can’t connect there';
      sound.error();
      set({ pendingSource: null, message: reason });
      return;
    }
    if (hasCycle(result.circuit)) {
      sound.error();
      set({ pendingSource: null, message: 'That would create a loop' });
      return;
    }
    sound.connect();
    set({ circuit: result.circuit, pendingSource: null, message: null, running: false });
  },

  cancelWire: () => set({ pendingSource: null }),

  select: (sel) => set({ selection: sel, pendingSource: null, armedGate: null, message: null }),
  clearSelection: () => set({ selection: null }),

  deleteSelected: () => {
    const { selection } = get();
    if (!selection) return;
    if (selection.kind === 'node') get().deleteNode(selection.id);
    else get().deleteWire(selection.id);
  },

  deleteNode: (id) => {
    const node = get().circuit.nodes[id];
    if (!node || node.kind === 'input' || node.kind === 'output') return;
    set((s) => ({ circuit: removeNode(s.circuit, id), selection: null, running: false }));
  },

  deleteWire: (id) => set((s) => ({ circuit: disconnect(s.circuit, id), selection: null, running: false })),

  toggleInput: (terminal) =>
    set((s) => ({
      activeInputs: { ...s.activeInputs, [terminal]: !s.activeInputs[terminal] },
      running: false,
    })),

  loadTestInputs: (inputs) => set({ activeInputs: { ...inputs }, running: false, selection: null }),

  run: () => {
    const { circuit, level, activeInputs } = get();
    const result = verify(circuit, level);
    const wave = propagate(circuit, activeInputs, { travelTime: TRAVEL });
    sound.unlock(); // called from the Run tap — warms the audio context
    sound.tick();
    set({
      wave,
      running: true,
      runStartedAt: (globalThis.performance ?? Date).now(),
      runPassed: result.pass,
      selection: null,
      armedGate: null,
      pendingSource: null,
    });
  },

  skipRun: () => {
    // Jump straight to the settled state and resolve any win immediately.
    set({ running: false });
    get().onAnimationComplete();
  },

  stopRun: () => set({ running: false }),

  onAnimationComplete: () => {
    if (!get().wave) return;
    const { runPassed, level, circuit, hintUsed, victory } = get();
    set({ running: false });
    if (!runPassed) {
      if (!victory) sound.fail();
      return;
    }
    if (victory) return;
    sound.levelComplete();
    const gc = gateCount(circuit);
    const stars = starsFor(gc, level.parGates);
    const record: ScoreRecord = {
      levelId: level.id,
      gateCount: gc,
      stars,
      hintUsed,
      timestamp: Date.now(),
    };
    progressStore.save(record);
    set({
      progress: progressStore.all(),
      victory: { levelId: level.id, stars, gateCount: gc, parGates: level.parGates, hintUsed },
    });
  },

  setSpeed: (speed) => {
    saveSpeed(speed);
    set({ speed });
  },

  useHint: () => set({ hintUsed: true, hintVisible: true }),
  dismissVictory: () => set({ victory: null }),

  panCamera: (dx, dy) => set((s) => ({ camera: panBy(s.camera, dx, dy) })),
  zoomCamera: (factor, anchor) => set((s) => ({ camera: zoomAt(s.camera, factor, anchor) })),
  setViewport: (width, height) => set({ viewport: { width, height } }),
  fitToView: () =>
    set((s) => ({
      camera: zoomToFit(unionBounds(Object.values(s.circuit.nodes)), s.viewport.width, s.viewport.height),
    })),

  setMessage: (message) => set({ message }),
}));
