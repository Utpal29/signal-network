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
  hasCombinationalCycle,
  isGate,
  removeNode,
} from '../sim/circuit';
import { Bit, Circuit, ComponentType, isSequential, LevelSpec, testTicks } from '../sim/types';
import { propagate, Wave } from '../sim/propagate';
import { evaluateTick, initState, SeqState } from '../sim/evaluate';
import { verify } from '../sim/verify';
import { LEVELS } from '../levels';
import { buildCustomLevel, encodeLevel, fromCode, toCode } from '../levels/share';
import { BEAT_ON_COMPLETE, BEAT_ON_OPEN } from './story';
import { dailyLevel, loadDaily, recordDailySolve, todayKey } from './daily';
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
export type Screen = 'title' | 'menu' | 'play' | 'manual' | 'stats' | 'settings';
export type Speed = 'slow' | 'fast';

/** Board-time a pulse takes to cross one wire (must match the animation sampler). */
export const TRAVEL = 1;
/** Real milliseconds per board-time unit, per speed setting. */
export const SPEED_MS: Record<Speed, number> = { slow: 650, fast: 240 };
/** Real milliseconds per tick when a sequential circuit plays. */
export const SEQ_TICK_MS: Record<Speed, number> = { slow: 700, fast: 340 };

export interface Victory {
  levelId: string;
  stars: number;
  gateCount: number;
  parGates: number;
  hintUsed: boolean;
  /** True if this clear improved on the player's previous best (or is the first). */
  newBest: boolean;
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

const STORY_KEY = 'signal-network:story:v1';

function loadStory(): { enabled: boolean; seen: Record<string, boolean> } {
  try {
    const raw = globalThis.localStorage?.getItem(STORY_KEY);
    if (raw) return JSON.parse(raw) as { enabled: boolean; seen: Record<string, boolean> };
  } catch {
    // fall through
  }
  return { enabled: true, seen: {} };
}
function saveStory(enabled: boolean, seen: Record<string, boolean>): void {
  try {
    globalThis.localStorage?.setItem(STORY_KEY, JSON.stringify({ enabled, seen }));
  } catch {
    // best-effort
  }
}

const bitToBool = (b: Bit): boolean => b === 1;

/**
 * The sandbox "level": a few inputs and outputs with every part unlocked and no
 * objective. Its one trivial test just keeps code that reads `tests[0]` happy;
 * the sandbox suppresses the verify/win path entirely.
 */
export const SANDBOX_LEVEL: LevelSpec = {
  id: 'sandbox',
  title: 'Sandbox',
  brief: 'Free build — every part, no objective. Toggle inputs; Step to advance a tick.',
  inputs: [
    { id: 'A', label: 'A' },
    { id: 'B', label: 'B' },
    { id: 'C', label: 'C' },
  ],
  outputs: [
    { id: 'X', label: 'X' },
    { id: 'Y', label: 'Y' },
  ],
  palette: { NOT: 99, AND: 99, OR: 99, NAND: 99, DFF: 99, CLOCK: 99 },
  tests: [{ in: { A: 0, B: 0, C: 0 }, out: { X: 0, Y: 0 } }],
  parGates: 0,
  hint: '',
};

/**
 * The editor board: three inputs, two outputs, and the combinational gates
 * (deriving a truth table requires a stateless circuit). The author builds a
 * circuit whose behaviour becomes the shared puzzle.
 */
export const EDITOR_LEVEL: LevelSpec = {
  id: 'editor',
  title: 'New puzzle',
  brief: 'Build a circuit — its behaviour becomes the puzzle. Publish to get a share code.',
  inputs: [
    { id: 'A', label: 'A' },
    { id: 'B', label: 'B' },
    { id: 'C', label: 'C' },
  ],
  outputs: [
    { id: 'X', label: 'X' },
    { id: 'Y', label: 'Y' },
  ],
  palette: { NOT: 99, AND: 99, OR: 99, NAND: 99 },
  tests: [{ in: { A: 0, B: 0, C: 0 }, out: { X: 0, Y: 0 } }],
  parGates: 0,
  hint: '',
};

export interface GameState {
  screen: Screen;
  level: LevelSpec;
  circuit: Circuit;
  camera: Camera;
  armedGate: ComponentType | null;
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

  // ---- story mode ----
  storyEnabled: boolean;
  storySeen: Record<string, boolean>;
  /** Beat id currently displayed, or null. */
  activeBeat: string | null;
  toggleStory: () => void;
  dismissBeat: () => void;

  // ---- history (undo/redo of circuit structure) ----
  past: Circuit[];
  future: Circuit[];
  undo: () => void;
  redo: () => void;

  // ---- sandbox (free-build) ----
  /** True when the current board is the objective-free sandbox. */
  sandbox: boolean;
  openSandbox: () => void;
  /** Advance one tick using the live inputs (sandbox manual stepping). */
  freeStep: () => void;
  /** Clear sandbox stored state back to zero. */
  freeReset: () => void;

  // ---- level editor / custom levels ----
  /** True while authoring a puzzle in the editor. */
  editing: boolean;
  /** True while playing a shared/custom level (progress isn't persisted). */
  custom: boolean;
  editorTitle: string;
  /** Non-null when a share code is ready to show. */
  shareCode: string | null;
  openEditor: () => void;
  setEditorTitle: (title: string) => void;
  publish: () => void;
  openCustomLevel: (level: LevelSpec) => void;
  closeShare: () => void;

  // ---- daily puzzle ----
  /** True while playing today's daily puzzle. */
  daily: boolean;
  dailyStreak: number;
  /** Date key of the last solved daily. */
  dailyDate: string;
  openDaily: () => void;

  // ---- sequential runtime (only meaningful when the level is sequential) ----
  /** True if the current level uses multi-tick tests. */
  sequential: boolean;
  /** Stored state (DFF values) at the currently displayed tick. */
  seqState: SeqState;
  /** Index of the test whose timeline is loaded on the board. */
  activeTest: number;
  /** Currently displayed tick within the active test. */
  seqTick: number;

  // ---- navigation / level lifecycle ----
  goToTitle: () => void;
  goToMenu: () => void;
  goToManual: () => void;
  goToStats: () => void;
  goToSettings: () => void;
  /** Wipe all saved progress and onboarding (Settings). */
  resetProgress: () => void;
  /** A portable code of the player's progress (Settings → back up / transfer). */
  exportProgressCode: () => string;
  /** Merge an imported progress code; returns false if it wasn't valid. */
  importProgressCode: (code: string) => boolean;
  openLevel: (level: LevelSpec) => void;
  /** The next level to play: first unsolved, or the last if all are cleared. */
  continueLevel: () => LevelSpec;
  gatesRemaining: (type: ComponentType) => number;
  toggleMute: () => void;
  markOnboardingSeen: (levelId: string) => void;

  // ---- palette / placement ----
  armGate: (type: ComponentType) => void;
  disarm: () => void;
  placeGate: (world: Vec) => void;

  // ---- wiring ----
  beginWire: (sourceNode: string) => void;
  completeWire: (destNode: string, destPort: number) => void;
  cancelWire: () => void;

  // ---- selection / deletion ----
  select: (sel: Selection) => void;
  clearSelection: () => void;
  /** Stamp a copy of the selected gate nearby (respects palette budget). */
  duplicateSelected: () => void;
  deleteSelected: () => void;
  deleteNode: (id: string) => void;
  deleteWire: (id: string) => void;

  // ---- inputs / run ----
  toggleInput: (terminal: string) => void;
  loadTestInputs: (inputs: Record<string, boolean>) => void;
  /** Load a specific tick of a sequential test onto the board (state accrued). */
  loadTick: (testIndex: number, tick: number) => void;
  /** Advance the sequential timeline one tick (wraps at the end). */
  stepTick: () => void;
  /** Return the sequential timeline to tick 0 with fresh state. */
  resetTicks: () => void;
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

/** Default input assignment for a freshly opened level (its first test's tick 0). */
function defaultInputs(level: LevelSpec): Record<string, boolean> {
  const first = level.tests[0] ? testTicks(level.tests[0])[0].in : {};
  const out: Record<string, boolean> = {};
  for (const t of level.inputs) out[t.id] = bitToBool(first[t.id] ?? 0);
  return out;
}

/** Max circuit snapshots kept for undo. */
const HISTORY_CAP = 60;

export const useGame = create<GameState>((set, get) => {
  /**
   * Apply a structural circuit change, recording the previous circuit for undo
   * and clearing the redo stack. All mutations that change the graph go through
   * here; view/input state (inputs, camera, ticks) is not part of history.
   */
  const commit = (next: Circuit, extra: Partial<GameState> = {}) =>
    set((s) => ({
      past: [...s.past.slice(-(HISTORY_CAP - 1)), s.circuit],
      future: [],
      circuit: next,
      ...extra,
    }));

  return {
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
  storyEnabled: loadStory().enabled,
  storySeen: loadStory().seen,
  activeBeat: null,
  daily: false,
  dailyStreak: loadDaily().streak,
  dailyDate: loadDaily().lastDate,
  past: [],
  future: [],
  sandbox: false,
  editing: false,
  custom: false,
  editorTitle: '',
  shareCode: null,
  sequential: false,
  seqState: {},
  activeTest: 0,
  seqTick: 0,

  goToTitle: () =>
    set({ screen: 'title', running: false, wave: null, victory: null, sandbox: false, editing: false, custom: false, shareCode: null }),

  openSandbox: () =>
    set({
      screen: 'play',
      sandbox: true,
      level: SANDBOX_LEVEL,
      circuit: layoutLevel(SANDBOX_LEVEL),
      camera: makeCamera(),
      armedGate: null,
      pendingSource: null,
      selection: null,
      message: null,
      activeInputs: { A: false, B: false, C: false },
      running: false,
      wave: null,
      victory: null,
      past: [],
      future: [],
      sequential: false,
      seqState: {},
      seqTick: 0,
    }),

  freeStep: () => {
    const { circuit, activeInputs, seqState, seqTick } = get();
    sound.unlock();
    sound.tick();
    set({ seqState: evaluateTick(circuit, activeInputs, seqState).next, seqTick: seqTick + 1, running: false });
  },

  freeReset: () => set({ seqState: initState(get().circuit), seqTick: 0, running: false }),

  openEditor: () =>
    set({
      screen: 'play',
      editing: true,
      sandbox: false,
      custom: false,
      shareCode: null,
      editorTitle: '',
      level: EDITOR_LEVEL,
      circuit: layoutLevel(EDITOR_LEVEL),
      camera: makeCamera(),
      armedGate: null,
      pendingSource: null,
      selection: null,
      message: null,
      activeInputs: { A: false, B: false, C: false },
      running: false,
      wave: null,
      victory: null,
      past: [],
      future: [],
      sequential: false,
      seqState: {},
      seqTick: 0,
    }),

  setEditorTitle: (title) => set({ editorTitle: title }),

  publish: () => {
    const { circuit, editorTitle } = get();
    const result = buildCustomLevel(circuit, EDITOR_LEVEL.inputs, EDITOR_LEVEL.outputs, editorTitle);
    if (!result.ok) {
      sound.error();
      set({ message: result.error });
      return;
    }
    set({ shareCode: encodeLevel(result.level) });
  },

  closeShare: () => set({ shareCode: null }),

  openCustomLevel: (level) => {
    get().openLevel(level);
    set({ custom: true, daily: false, sandbox: false, editing: false, shareCode: null });
    // The board is already mounted (we came from the editor), so its one-time
    // auto-fit won't re-run — fit the new circuit into view explicitly.
    get().fitToView();
  },

  openDaily: () => {
    get().openCustomLevel(dailyLevel(todayKey()));
    set({ daily: true });
  },
  goToMenu: () => set({ screen: 'menu', running: false, wave: null, victory: null }),
  goToManual: () => set({ screen: 'manual' }),
  goToStats: () => set({ screen: 'stats' }),
  goToSettings: () => set({ screen: 'settings' }),

  resetProgress: () => {
    progressStore.clear();
    saveOnboarding({});
    set({ progress: {}, onboardingSeen: {} });
  },

  exportProgressCode: () => toCode(get().progress),

  importProgressCode: (code) => {
    const data = fromCode<Record<string, ScoreRecord>>(code);
    if (!data || typeof data !== 'object') return false;
    let any = false;
    for (const rec of Object.values(data)) {
      if (rec && typeof rec.levelId === 'string' && typeof rec.stars === 'number' && typeof rec.gateCount === 'number') {
        progressStore.save({ ...rec, hintUsed: !!rec.hintUsed, timestamp: rec.timestamp ?? Date.now() });
        any = true;
      }
    }
    if (any) set({ progress: progressStore.all() });
    return any;
  },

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

  toggleStory: () =>
    set((s) => {
      const storyEnabled = !s.storyEnabled;
      saveStory(storyEnabled, s.storySeen);
      return { storyEnabled, activeBeat: storyEnabled ? s.activeBeat : null };
    }),

  dismissBeat: () =>
    set((s) => {
      if (!s.activeBeat) return {};
      const storySeen = { ...s.storySeen, [s.activeBeat]: true };
      saveStory(s.storyEnabled, storySeen);
      return { storySeen, activeBeat: null };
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
      past: [],
      future: [],
      sandbox: false,
      editing: false,
      custom: false,
      daily: false,
      shareCode: null,
      sequential: isSequential(level),
      seqState: {},
      activeTest: 0,
      seqTick: 0,
      // Fire this level's story beat the first time it's opened.
      activeBeat:
        get().storyEnabled && BEAT_ON_OPEN[level.id] && !get().storySeen[BEAT_ON_OPEN[level.id]]
          ? BEAT_ON_OPEN[level.id]
          : null,
    }),

  undo: () => {
    const { past, circuit, future } = get();
    if (!past.length) return;
    set({
      circuit: past[past.length - 1],
      past: past.slice(0, -1),
      future: [circuit, ...future],
      selection: null,
      pendingSource: null,
      armedGate: null,
      running: false,
      wave: null,
    });
  },

  redo: () => {
    const { past, circuit, future } = get();
    if (!future.length) return;
    set({
      circuit: future[0],
      future: future.slice(1),
      past: [...past, circuit],
      selection: null,
      pendingSource: null,
      armedGate: null,
      running: false,
      wave: null,
    });
  },

  loadTick: (testIndex, tick) => {
    const { level, circuit } = get();
    const spec = testTicks(level.tests[testIndex]);
    const clamped = Math.max(0, Math.min(tick, spec.length - 1));
    // Accrue state by running ticks 0..clamped-1 from a fresh start.
    let state = initState(circuit);
    for (let i = 0; i < clamped; i += 1) {
      const inputs: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(spec[i].in)) inputs[k] = v === 1;
      state = evaluateTick(circuit, inputs, state).next;
    }
    const activeInputs: Record<string, boolean> = {};
    for (const t of level.inputs) activeInputs[t.id] = spec[clamped].in[t.id] === 1;
    set({ activeTest: testIndex, seqTick: clamped, seqState: state, activeInputs, selection: null });
  },

  stepTick: () => {
    const { level, activeTest, seqTick } = get();
    const len = testTicks(level.tests[activeTest]).length;
    sound.unlock();
    sound.tick();
    get().loadTick(activeTest, (seqTick + 1) % len);
    set({ running: false });
  },

  resetTicks: () => {
    get().loadTick(get().activeTest, 0);
    set({ running: false });
  },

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
    sound.place(armedGate);
    commit(next, {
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
    if (hasCombinationalCycle(result.circuit)) {
      sound.error();
      set({ pendingSource: null, message: 'That loop has no memory to break it' });
      return;
    }
    sound.connect();
    commit(result.circuit, { pendingSource: null, message: null, running: false });
  },

  cancelWire: () => set({ pendingSource: null }),

  select: (sel) => set({ selection: sel, pendingSource: null, armedGate: null, message: null }),
  clearSelection: () => set({ selection: null }),

  duplicateSelected: () => {
    const { selection, circuit } = get();
    if (selection?.kind !== 'node') return;
    const node = circuit.nodes[selection.id];
    if (!node || !isGate(node.kind)) return;
    if (get().gatesRemaining(node.kind) <= 0) {
      sound.error();
      set({ message: `No ${node.kind} left to duplicate` });
      return;
    }
    const base = node.pos ?? { x: 0, y: 0 };
    const { circuit: next, id } = addGate(circuit, node.kind, snapPoint({ x: base.x + GRID, y: base.y + GRID }));
    sound.place(node.kind);
    commit(next, { selection: { kind: 'node', id }, running: false });
  },

  deleteSelected: () => {
    const { selection } = get();
    if (!selection) return;
    if (selection.kind === 'node') get().deleteNode(selection.id);
    else get().deleteWire(selection.id);
  },

  deleteNode: (id) => {
    const { circuit } = get();
    const node = circuit.nodes[id];
    if (!node || node.kind === 'input' || node.kind === 'output') return;
    commit(removeNode(circuit, id), { selection: null, running: false });
  },

  deleteWire: (id) => commit(disconnect(get().circuit, id), { selection: null, running: false }),

  toggleInput: (terminal) =>
    set((s) => ({
      activeInputs: { ...s.activeInputs, [terminal]: !s.activeInputs[terminal] },
      running: false,
    })),

  loadTestInputs: (inputs) => set({ activeInputs: { ...inputs }, running: false, selection: null }),

  run: () => {
    const { circuit, level, activeInputs, sequential } = get();
    const result = verify(circuit, level);
    sound.unlock(); // called from the Run tap — warms the audio context
    sound.tick();
    if (sequential) {
      // Play the active test's timeline: the Board loop advances seqTick over
      // time (see SEQ_TICK_MS) and calls loadTick; a null wave signals seq mode.
      get().loadTick(get().activeTest, 0);
      set({
        wave: null,
        running: true,
        runStartedAt: (globalThis.performance ?? Date).now(),
        runPassed: result.pass,
        selection: null,
        armedGate: null,
        pendingSource: null,
      });
      return;
    }
    const wave = propagate(circuit, activeInputs, { travelTime: TRAVEL });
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
    get().onAnimationComplete();
  },

  stopRun: () => set({ running: false }),

  onAnimationComplete: () => {
    // Only resolve an active run (works for both the combinational wave and the
    // sequential tick playback, which has no wave). The running flag also guards
    // against the Board loop calling this on every frame past the end.
    if (!get().running) return;
    const { runPassed, level, circuit, hintUsed } = get();
    set({ running: false });
    if (!runPassed) {
      sound.fail();
      return;
    }
    sound.levelComplete();
    const gc = gateCount(circuit);
    const stars = starsFor(gc, level.parGates);
    if (get().custom) {
      // Shared/custom levels celebrate but don't touch campaign progress. The
      // daily puzzle extends the streak.
      if (get().daily) {
        const next = recordDailySolve({ streak: get().dailyStreak, lastDate: get().dailyDate }, todayKey());
        set({ dailyStreak: next.streak, dailyDate: next.lastDate });
      }
      set({
        victory: { levelId: level.id, stars, gateCount: gc, parGates: level.parGates, hintUsed, newBest: false },
      });
      return;
    }
    const prev = progressStore.get(level.id);
    const newBest = !prev || stars > prev.stars || (stars === prev.stars && gc < prev.gateCount);
    const record: ScoreRecord = {
      levelId: level.id,
      gateCount: gc,
      stars,
      hintUsed,
      timestamp: Date.now(),
    };
    progressStore.save(record);
    // A finale beat (campaign end / advanced end) is the payoff instead of the
    // normal victory card.
    const finaleBeat = BEAT_ON_COMPLETE[level.id];
    if (finaleBeat && get().storyEnabled && !get().storySeen[finaleBeat]) {
      set({ progress: progressStore.all(), activeBeat: finaleBeat });
      return;
    }
    set({
      progress: progressStore.all(),
      victory: { levelId: level.id, stars, gateCount: gc, parGates: level.parGates, hintUsed, newBest },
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
  };
});
