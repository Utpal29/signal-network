/**
 * Tick-based evaluation.
 *
 * Within a tick, combinational gates settle in topological order. Stateful
 * components (DFF) contribute their *stored* value as a source and capture a new
 * value at the tick boundary — so the graph is cut at stateful inputs (see
 * {@link buildGraph} `cutStatefulInputs`), which makes feedback loops evaluable.
 *
 * A purely combinational circuit is the one-tick case: {@link evaluate} runs a
 * single tick from empty state, exactly as before.
 */

import { buildGraph, hasOutputPort, inputPortCount, isCombinational, isStateful } from './circuit';
import { Circuit, CircuitNode, GateType, Wire } from './types';

export interface EvalResult {
  /** Level output terminal id → boolean value. */
  outputs: Record<string, boolean>;
  /** Node id → the value on its output port (inputs, gates, and DFF Q). */
  nodeOutputs: Record<string, boolean>;
  /** Wire id → the value it carries. */
  wireValues: Record<string, boolean>;
}

/** Stored value of each stateful node (DFF id → its current output Q). */
export type SeqState = Record<string, boolean>;

/** Apply a gate's boolean function to its ordered input values. */
export function applyGate(kind: GateType, inputs: boolean[]): boolean {
  switch (kind) {
    case 'NOT':
      return !inputs[0];
    case 'AND':
      return inputs[0] && inputs[1];
    case 'OR':
      return inputs[0] || inputs[1];
    case 'NAND':
      return !(inputs[0] && inputs[1]);
  }
}

/**
 * Return node ids in combinational topological order (sources first). Stateful
 * components are sources (their output is stored state), so feedback through
 * them does not create a cycle. Throws only on a genuine *combinational* cycle —
 * callers should {@link validate} first for a friendly message.
 */
export function topoSort(circuit: Circuit): string[] {
  const { adj, indegree } = buildGraph(circuit, undefined, { cutStatefulInputs: true });
  const queue: string[] = [];
  for (const [id, deg] of indegree) if (deg === 0) queue.push(id);
  const order: string[] = [];
  while (queue.length) {
    const n = queue.shift() as string;
    order.push(n);
    for (const m of adj.get(n) as string[]) {
      const d = (indegree.get(m) as number) - 1;
      indegree.set(m, d);
      if (d === 0) queue.push(m);
    }
  }
  if (order.length !== Object.keys(circuit.nodes).length) {
    throw new Error('cannot evaluate: circuit contains a combinational cycle');
  }
  return order;
}

/** Index wires by destination port for O(1) input lookup during evaluation. */
function driverByPort(circuit: Circuit): Map<string, Wire> {
  const map = new Map<string, Wire>();
  for (const w of Object.values(circuit.wires)) {
    map.set(`${w.to.node}:${w.to.port}`, w);
  }
  return map;
}

/** Initial state: every stateful component holds false (off). */
export function initState(circuit: Circuit): SeqState {
  const state: SeqState = {};
  for (const node of Object.values(circuit.nodes)) {
    if (isStateful(node.kind)) state[node.id] = false;
  }
  return state;
}

/**
 * Evaluate one tick: settle every node's output given the input assignment and
 * the current stored state. Unconnected inputs default to false, so evaluation
 * is total for any combinational-acyclic circuit.
 */
export function evaluate(
  circuit: Circuit,
  inputs: Record<string, boolean>,
  state: SeqState = initState(circuit),
): EvalResult {
  const order = topoSort(circuit);
  const drivers = driverByPort(circuit);
  const nodeOutputs: Record<string, boolean> = {};
  const outputs: Record<string, boolean> = {};
  const wireValues: Record<string, boolean> = {};

  const inputValueForPort = (node: CircuitNode, port: number): boolean => {
    const w = drivers.get(`${node.id}:${port}`);
    if (!w) return false; // floating input → treated as OFF
    return nodeOutputs[w.from.node] ?? false;
  };

  for (const id of order) {
    const node = circuit.nodes[id];
    if (node.kind === 'input') {
      nodeOutputs[id] = inputs[node.terminal as string] ?? false;
    } else if (node.kind === 'output') {
      outputs[node.terminal as string] = inputValueForPort(node, 0);
    } else if (isStateful(node.kind)) {
      // A DFF's output is its stored value (independent of its input this tick).
      nodeOutputs[id] = state[id] ?? false;
    } else if (isCombinational(node.kind)) {
      const values: boolean[] = [];
      for (let p = 0; p < inputPortCount(node); p += 1) {
        values.push(inputValueForPort(node, p));
      }
      nodeOutputs[id] = applyGate(node.kind, values);
    }
  }

  for (const w of Object.values(circuit.wires)) {
    const src = circuit.nodes[w.from.node];
    wireValues[w.id] = hasOutputPort(src) ? nodeOutputs[w.from.node] : false;
  }

  return { outputs, nodeOutputs, wireValues };
}

/**
 * Evaluate one tick and compute the next state. Each DFF captures the value on
 * its data input (port 0) as its stored output for the following tick.
 */
export function evaluateTick(
  circuit: Circuit,
  inputs: Record<string, boolean>,
  state: SeqState,
): { result: EvalResult; next: SeqState } {
  const result = evaluate(circuit, inputs, state);
  const drivers = driverByPort(circuit);
  const next: SeqState = {};
  for (const node of Object.values(circuit.nodes)) {
    if (!isStateful(node.kind)) continue;
    if (node.kind === 'CLOCK') {
      next[node.id] = !(state[node.id] ?? false); // free-running oscillator
      continue;
    }
    // DFF: capture whatever is on the data input this tick.
    const w = drivers.get(`${node.id}:0`);
    next[node.id] = w ? result.nodeOutputs[w.from.node] ?? false : false;
  }
  return { result, next };
}

/**
 * Run a circuit over an ordered sequence of per-tick input assignments, starting
 * from a fresh state. Returns each tick's evaluation, threading state forward.
 */
export function run(circuit: Circuit, ticks: Record<string, boolean>[]): EvalResult[] {
  let state = initState(circuit);
  const perTick: EvalResult[] = [];
  for (const inputs of ticks) {
    const { result, next } = evaluateTick(circuit, inputs, state);
    perTick.push(result);
    state = next;
  }
  return perTick;
}
