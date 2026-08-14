/**
 * Circuit graph model: build, mutate, and validate.
 *
 * All mutation functions are pure — they return a new {@link Circuit} and never
 * touch the input. This keeps the sim trivially testable and plays nicely with
 * an immutable store (Zustand) later.
 */

import {
  Circuit,
  CircuitNode,
  ComponentType,
  GATE_ARITY,
  GateType,
  LevelSpec,
  NodeKind,
  OUTPUT_PORT,
  PortRef,
  SeqType,
  Wire,
} from './types';

export function emptyCircuit(): Circuit {
  return { nodes: {}, wires: {} };
}

/** True for any placeable component (a gate or stateful part), not a terminal. */
export function isGate(kind: NodeKind): kind is ComponentType {
  return kind !== 'input' && kind !== 'output';
}

/** True for combinational gates only — the domain of {@link applyGate}. */
export function isCombinational(kind: NodeKind): kind is GateType {
  return kind === 'NOT' || kind === 'AND' || kind === 'OR' || kind === 'NAND';
}

/** True for stateful components (their output comes from stored state). */
export function isStateful(kind: NodeKind): kind is SeqType {
  return kind === 'DFF' || kind === 'CLOCK';
}

/** Number of input ports a node accepts. Terminals: input=0, output=1. */
export function inputPortCount(node: CircuitNode): number {
  if (node.kind === 'input') return 0;
  if (node.kind === 'output') return 1;
  return GATE_ARITY[node.kind];
}

/** Whether a node exposes an output port that can drive wires. */
export function hasOutputPort(node: CircuitNode): boolean {
  return node.kind !== 'output';
}

let idCounter = 0;
/** Deterministic-enough unique id generator for gates/wires. */
function genId(prefix: string): string {
  idCounter += 1;
  return `${prefix}${idCounter}`;
}

// ---- Node mutations ------------------------------------------------------

export interface AddResult {
  circuit: Circuit;
  id: string;
}

/** Add a level input/output terminal. Terminal ids get a stable node id. */
export function addTerminal(
  circuit: Circuit,
  kind: 'input' | 'output',
  terminal: string,
  pos?: { x: number; y: number },
): AddResult {
  const id = `${kind === 'input' ? 'in' : 'out'}:${terminal}`;
  if (circuit.nodes[id]) {
    throw new Error(`terminal node already exists: ${id}`);
  }
  const node: CircuitNode = { id, kind, terminal };
  if (pos) node.pos = pos;
  return {
    id,
    circuit: { ...circuit, nodes: { ...circuit.nodes, [id]: node } },
  };
}

/** Add a component (gate or stateful part); returns the generated node id. */
export function addGate(
  circuit: Circuit,
  kind: ComponentType,
  pos?: { x: number; y: number },
): AddResult {
  const id = genId('g');
  const node: CircuitNode = { id, kind };
  if (pos) node.pos = pos;
  return {
    id,
    circuit: { ...circuit, nodes: { ...circuit.nodes, [id]: node } },
  };
}

/** Remove a node and every wire attached to it. */
export function removeNode(circuit: Circuit, nodeId: string): Circuit {
  if (!circuit.nodes[nodeId]) return circuit;
  const nodes = { ...circuit.nodes };
  delete nodes[nodeId];
  const wires: Record<string, Wire> = {};
  for (const [wid, w] of Object.entries(circuit.wires)) {
    if (w.from.node !== nodeId && w.to.node !== nodeId) wires[wid] = w;
  }
  return { nodes, wires };
}

// ---- Wire mutations ------------------------------------------------------

export type ConnectError =
  | 'missing-source'
  | 'missing-dest'
  | 'source-has-no-output'
  | 'bad-source-port'
  | 'bad-dest-port'
  | 'self-loop'
  | 'dest-occupied';

export type ConnectResult =
  | { ok: true; circuit: Circuit; id: string }
  | { ok: false; error: ConnectError };

/**
 * Connect a source output port to a destination input port.
 *
 * Enforces the structural rules that make evaluation well-defined:
 * a destination input port may have at most one driver; ports must exist;
 * a node cannot wire to itself. (Cycles across multiple gates are caught by
 * {@link validate}, not here — they require a global view.)
 */
export function connect(circuit: Circuit, from: PortRef, to: PortRef): ConnectResult {
  const src = circuit.nodes[from.node];
  const dst = circuit.nodes[to.node];
  if (!src) return { ok: false, error: 'missing-source' };
  if (!dst) return { ok: false, error: 'missing-dest' };
  if (!hasOutputPort(src)) return { ok: false, error: 'source-has-no-output' };
  if (from.port !== OUTPUT_PORT) return { ok: false, error: 'bad-source-port' };
  if (from.node === to.node) return { ok: false, error: 'self-loop' };
  if (to.port < 0 || to.port >= inputPortCount(dst)) {
    return { ok: false, error: 'bad-dest-port' };
  }
  for (const w of Object.values(circuit.wires)) {
    if (w.to.node === to.node && w.to.port === to.port) {
      return { ok: false, error: 'dest-occupied' };
    }
  }
  const id = genId('w');
  const wire: Wire = { id, from: { ...from }, to: { ...to } };
  return {
    ok: true,
    id,
    circuit: { ...circuit, wires: { ...circuit.wires, [id]: wire } },
  };
}

export function disconnect(circuit: Circuit, wireId: string): Circuit {
  if (!circuit.wires[wireId]) return circuit;
  const wires = { ...circuit.wires };
  delete wires[wireId];
  return { ...circuit, wires };
}

// ---- Level scaffolding ---------------------------------------------------

/** Create a fresh circuit populated with a level's input/output terminals. */
export function createLevelCircuit(level: LevelSpec): Circuit {
  let circuit = emptyCircuit();
  const withLabel = (kind: 'input' | 'output', terminal: string, label: string) => {
    const r = addTerminal(circuit, kind, terminal);
    // Attach the display label to the freshly-created node (rendering only).
    r.circuit.nodes[r.id] = { ...r.circuit.nodes[r.id], label };
    circuit = r.circuit;
  };
  for (const input of level.inputs) withLabel('input', input.id, input.label);
  for (const output of level.outputs) withLabel('output', output.id, output.label);
  return circuit;
}

// ---- Validation ----------------------------------------------------------

export type ValidationErrorType =
  | 'cycle'
  | 'floating-gate-input'
  | 'floating-output'
  | 'bad-ref';

export interface ValidationError {
  type: ValidationErrorType;
  message: string;
  nodeId?: string;
  port?: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}

/**
 * Validate that a circuit is well-formed and fully evaluable:
 * - no dangling wire endpoints (`bad-ref`)
 * - no combinational cycles (`cycle`) — v1 circuits must be DAGs
 * - every gate input port is driven (`floating-gate-input`)
 * - every output terminal is driven (`floating-output`)
 *
 * Unused input terminals and unused gate outputs are allowed (they're just
 * dead) so the player isn't nagged mid-build.
 */
export function validate(circuit: Circuit): ValidationResult {
  const errors: ValidationError[] = [];
  const { nodes, wires } = circuit;

  // Structural: wires must reference existing nodes and in-range ports.
  const structurallyOk: Wire[] = [];
  for (const w of Object.values(wires)) {
    const src = nodes[w.from.node];
    const dst = nodes[w.to.node];
    if (!src || !hasOutputPort(src) || w.from.port !== OUTPUT_PORT) {
      errors.push({ type: 'bad-ref', message: `wire ${w.id} has an invalid source`, nodeId: w.from.node });
      continue;
    }
    if (!dst || w.to.port < 0 || w.to.port >= inputPortCount(dst)) {
      errors.push({ type: 'bad-ref', message: `wire ${w.id} has an invalid destination`, nodeId: w.to.node });
      continue;
    }
    structurallyOk.push(w);
  }

  // Floating inputs: each gate input port and each output terminal needs a driver.
  const driven = new Set<string>();
  for (const w of structurallyOk) driven.add(`${w.to.node}:${w.to.port}`);
  for (const node of Object.values(nodes)) {
    const ports = inputPortCount(node);
    for (let p = 0; p < ports; p += 1) {
      if (!driven.has(`${node.id}:${p}`)) {
        if (node.kind === 'output') {
          const name = node.label ?? node.terminal;
          errors.push({ type: 'floating-output', message: `${name} is not connected`, nodeId: node.id, port: p });
        } else {
          errors.push({ type: 'floating-gate-input', message: `${node.kind} gate has an unconnected input`, nodeId: node.id, port: p });
        }
      }
    }
  }

  // Cycle detection. Only *combinational* loops are illegal — feedback through a
  // stateful component (DFF) is well-defined and allowed.
  if (hasCombinationalCycle(circuit, structurallyOk)) {
    errors.push({ type: 'cycle', message: 'circuit contains a feedback loop' });
  }

  return { ok: errors.length === 0, errors };
}

export interface NodeGraph {
  /** node id → list of distinct successor node ids. */
  adj: Map<string, string[]>;
  /** node id → number of distinct predecessors. */
  indegree: Map<string, number>;
}

/**
 * Build the node-level directed graph induced by `wires`, deduping parallel
 * edges (branching / a source feeding two ports of one gate) so indegree
 * reflects distinct predecessors.
 *
 * Precondition: every wire endpoint references an existing node. Callers that
 * may hold dangling wires must filter first (see {@link validate}, which passes
 * only structurally-sound wires).
 */
export interface GraphOptions {
  /**
   * Drop edges terminating at a stateful component's input. A DFF's output is
   * its stored value, independent of its input within a tick, so cutting these
   * edges breaks feedback loops and yields the *combinational* dependency graph
   * used for topological evaluation and combinational-cycle detection.
   */
  cutStatefulInputs?: boolean;
}

export function buildGraph(
  circuit: Circuit,
  wires: Wire[] = Object.values(circuit.wires),
  opts: GraphOptions = {},
): NodeGraph {
  const indegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const id of Object.keys(circuit.nodes)) {
    indegree.set(id, 0);
    adj.set(id, []);
  }
  for (const w of wires) {
    if (opts.cutStatefulInputs && isStateful(circuit.nodes[w.to.node].kind)) continue;
    const list = adj.get(w.from.node) as string[];
    if (!list.includes(w.to.node)) {
      list.push(w.to.node);
      indegree.set(w.to.node, (indegree.get(w.to.node) as number) + 1);
    }
  }
  return { adj, indegree };
}

function graphHasCycle(circuit: Circuit, graph: NodeGraph): boolean {
  const { adj, indegree } = graph;
  const queue: string[] = [];
  for (const [id, deg] of indegree) if (deg === 0) queue.push(id);
  let visited = 0;
  while (queue.length) {
    const n = queue.shift() as string;
    visited += 1;
    for (const m of adj.get(n) as string[]) {
      const d = (indegree.get(m) as number) - 1;
      indegree.set(m, d);
      if (d === 0) queue.push(m);
    }
  }
  return visited !== Object.keys(circuit.nodes).length;
}

/** True if the raw directed node graph contains any cycle. */
export function hasCycle(circuit: Circuit, wires: Wire[] = Object.values(circuit.wires)): boolean {
  return graphHasCycle(circuit, buildGraph(circuit, wires));
}

/**
 * True if the circuit has a *combinational* cycle — a loop with no stateful
 * component to break it. Feedback through a DFF is legal and is NOT a cycle here.
 */
export function hasCombinationalCycle(
  circuit: Circuit,
  wires: Wire[] = Object.values(circuit.wires),
): boolean {
  return graphHasCycle(circuit, buildGraph(circuit, wires, { cutStatefulInputs: true }));
}

// ---- Builder (for reference solutions & tests) ---------------------------

/**
 * Fluent-ish helper for hand-constructing circuits. Gate methods return the new
 * node id; wiring is by node id (source output port is implicit). Throws on any
 * illegal connection so mistakes in reference solutions fail loudly.
 */
export class CircuitBuilder {
  circuit: Circuit = emptyCircuit();

  input(terminal: string): string {
    const r = addTerminal(this.circuit, 'input', terminal);
    this.circuit = r.circuit;
    return r.id;
  }

  output(terminal: string): string {
    const r = addTerminal(this.circuit, 'output', terminal);
    this.circuit = r.circuit;
    return r.id;
  }

  gate(kind: ComponentType): string {
    const r = addGate(this.circuit, kind);
    this.circuit = r.circuit;
    return r.id;
  }

  /** Place a D flip-flop (unit-tick memory). Alias for `gate('DFF')`. */
  dff(): string {
    return this.gate('DFF');
  }

  /** Wire source node's output → destination node's input port (default 0). */
  wire(fromNode: string, toNode: string, toPort = 0): this {
    const r = connect(this.circuit, { node: fromNode, port: OUTPUT_PORT }, { node: toNode, port: toPort });
    if (!r.ok) throw new Error(`builder.wire failed: ${r.error} (${fromNode} -> ${toNode}:${toPort})`);
    this.circuit = r.circuit;
    return this;
  }

  build(): Circuit {
    return this.circuit;
  }
}

/** Count the gates (non-terminal nodes) in a circuit. */
export function gateCount(circuit: Circuit): number {
  let n = 0;
  for (const node of Object.values(circuit.nodes)) if (isGate(node.kind)) n += 1;
  return n;
}

/** Count components per type used in a circuit. */
export function gateCountsByType(circuit: Circuit): Record<ComponentType, number> {
  const counts: Record<ComponentType, number> = { NOT: 0, AND: 0, OR: 0, NAND: 0, DFF: 0, CLOCK: 0 };
  for (const node of Object.values(circuit.nodes)) {
    if (isGate(node.kind)) counts[node.kind] += 1;
  }
  return counts;
}

/**
 * Whether a circuit's component usage fits within a level palette (max counts
 * per type; a missing/0 entry means that component is unavailable). Returns the
 * offending types so the UI can explain *what* is over budget.
 */
export function withinPalette(
  circuit: Circuit,
  palette: Partial<Record<ComponentType, number>>,
): { ok: boolean; over: ComponentType[] } {
  const counts = gateCountsByType(circuit);
  const over: ComponentType[] = [];
  (Object.keys(counts) as ComponentType[]).forEach((type) => {
    const allowed = palette[type] ?? 0;
    if (counts[type] > allowed) over.push(type);
  });
  return { ok: over.length === 0, over };
}
