/**
 * Core simulation types. PURE data — no DOM, no React, no rendering concerns.
 *
 * A signal is a single boolean value travelling on a wire. Evaluation is
 * tick-based: combinational gates settle within a tick, and stateful components
 * (see {@link SeqType}) latch a new value at the tick boundary. A purely
 * combinational circuit is just the one-tick case, so nothing here special-cases
 * it.
 */

/** Combinational gate types — the domain of {@link applyGate}. */
export type GateType = 'NOT' | 'AND' | 'OR' | 'NAND';

/**
 * Stateful (sequential) component types.
 * - `DFF` — a D flip-flop / unit-tick memory: its output holds the value
 *   captured on the previous tick, and at the tick boundary it captures whatever
 *   is on its data input.
 * - `CLOCK` — a free-running oscillator with no inputs: its output flips every
 *   tick (starting low), giving a circuit its own heartbeat.
 * Both derive their output from stored state (not from within-tick inputs), so
 * they *break feedback loops* — a circuit may be cyclic through them and still
 * evaluate.
 */
export type SeqType = 'DFF' | 'CLOCK';

/** Anything the player can place from the palette (gates + stateful parts). */
export type ComponentType = GateType | SeqType;

/**
 * A node in the circuit graph.
 * - `input`  : a level input terminal (a source; drives a value chosen per test)
 * - `output` : a level output terminal (a sink; the value read for verification)
 * - a component type: a gate or a stateful part, with fixed input arity.
 */
export type NodeKind = 'input' | 'output' | ComponentType;

/** Every node exposes exactly one output port (index 0) except output terminals. */
export const OUTPUT_PORT = 0;

/** Number of input ports for each placeable component. */
export const GATE_ARITY: Record<ComponentType, number> = {
  NOT: 1,
  AND: 2,
  OR: 2,
  NAND: 2,
  DFF: 1,
  CLOCK: 0,
};

export interface CircuitNode {
  id: string;
  kind: NodeKind;
  /**
   * For `input` / `output` nodes: the level terminal id this node represents
   * (e.g. "A" or "door"). Undefined for gates.
   */
  terminal?: string;
  /**
   * Human-facing display name for a terminal (from the level's `label`, e.g.
   * "Main" or "Airlock"). Rendering only; the sim never reads this. Undefined
   * for gates and for terminals created without a level (e.g. in tests).
   */
  label?: string;
  /** Board position. Rendering/persistence only; the sim never reads this. */
  pos?: { x: number; y: number };
}

/** A reference to a specific port on a specific node. */
export interface PortRef {
  node: string;
  /** Port index. Output ports are always {@link OUTPUT_PORT}. */
  port: number;
}

/**
 * A directed connection carrying one signal from a source output port to a
 * destination input port. Branching (one source → many destinations) is modelled
 * as multiple wires sharing the same `from`.
 */
export interface Wire {
  id: string;
  from: PortRef;
  to: PortRef;
}

export interface Circuit {
  nodes: Record<string, CircuitNode>;
  wires: Record<string, Wire>;
}

/** 0/1 as used in level JSON. Internally the sim works in booleans. */
export type Bit = 0 | 1;

// ---- Level content -------------------------------------------------------

export interface Terminal {
  id: string;
  label: string;
}

/** One tick of a test: the inputs applied and the outputs expected that tick. */
export interface TickSpec {
  in: Record<string, Bit>;
  out: Record<string, Bit>;
}

/**
 * A test case. Combinational levels use the single-tick `in`/`out` form.
 * Sequential levels use `seq`: an ordered timeline of ticks run against one
 * fresh circuit (state carried across ticks). The two forms are mutually
 * exclusive; {@link testTicks} normalises either into a list of ticks.
 */
export interface TestCase {
  in?: Record<string, Bit>;
  out?: Record<string, Bit>;
  seq?: TickSpec[];
}

/** Normalise a test case to its ordered ticks (combinational = one tick). */
export function testTicks(test: TestCase): TickSpec[] {
  if (test.seq) return test.seq;
  return [{ in: test.in ?? {}, out: test.out ?? {} }];
}

/** Whether a level uses sequential (multi-tick) tests. */
export function isSequential(level: LevelSpec): boolean {
  return level.tests.some((t) => !!t.seq);
}

/** Max count per component type on a level (0 = unavailable). */
export type Palette = Partial<Record<ComponentType, number>>;

export interface LevelSpec {
  id: string;
  title: string;
  brief: string;
  /** Which section of the map this level belongs to. Defaults to 'campaign'. */
  chapter?: 'campaign' | 'advanced';
  inputs: Terminal[];
  outputs: Terminal[];
  palette: Palette;
  tests: TestCase[];
  /** Gate count for the 2-star threshold; reference solution must meet it. */
  parGates: number;
  hint: string;
  tutorialText?: string[];
}
