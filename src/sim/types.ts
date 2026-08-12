/**
 * Core simulation types. PURE data — no DOM, no React, no rendering concerns.
 *
 * A signal is a single boolean value travelling on a wire. v1 is combinational
 * only, but the model is deliberately kept extensible: nothing here assumes a
 * single evaluation pass, so tick-based evaluation (delays, latches) can be
 * layered on later without reshaping the graph.
 */

/** Gate types available in v1. NAND is introduced in level 9. */
export type GateType = 'NOT' | 'AND' | 'OR' | 'NAND';

/**
 * A node in the circuit graph.
 * - `input`  : a level input terminal (a source; drives a value chosen per test)
 * - `output` : a level output terminal (a sink; the value read for verification)
 * - a gate type: a logic gate with fixed input arity and one output.
 */
export type NodeKind = 'input' | 'output' | GateType;

/** Every node exposes exactly one output port (index 0) except output terminals. */
export const OUTPUT_PORT = 0;

/** Number of input ports for each gate type. */
export const GATE_ARITY: Record<GateType, number> = {
  NOT: 1,
  AND: 2,
  OR: 2,
  NAND: 2,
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

export interface TestCase {
  in: Record<string, Bit>;
  out: Record<string, Bit>;
}

/** Max count per gate type on a level (0 = unavailable). */
export type Palette = Partial<Record<GateType, number>>;

export interface LevelSpec {
  id: string;
  title: string;
  brief: string;
  inputs: Terminal[];
  outputs: Terminal[];
  palette: Palette;
  tests: TestCase[];
  /** Gate count for the 2-star threshold; reference solution must meet it. */
  parGates: number;
  hint: string;
  tutorialText?: string[];
}
