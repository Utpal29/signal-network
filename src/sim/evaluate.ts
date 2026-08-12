/**
 * Combinational evaluation via topological sort. Each gate is evaluated exactly
 * once; the result is instant. The full port-value map is returned so both the
 * renderer and {@link propagate} can reuse it.
 */

import { buildGraph, hasOutputPort, inputPortCount, isGate } from './circuit';
import { Circuit, CircuitNode, GateType, Wire } from './types';

export interface EvalResult {
  /** Level output terminal id → boolean value. */
  outputs: Record<string, boolean>;
  /** Node id → the value on its output port (input terminals + gates). */
  nodeOutputs: Record<string, boolean>;
  /** Wire id → the value it carries. */
  wireValues: Record<string, boolean>;
}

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
 * Return node ids in a topological order (sources first). Throws if the graph
 * has a cycle — callers should {@link validate} first for a friendly message.
 */
export function topoSort(circuit: Circuit): string[] {
  const { adj, indegree } = buildGraph(circuit);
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
    throw new Error('cannot evaluate: circuit contains a cycle');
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

/**
 * Evaluate a circuit for a given assignment of input terminals.
 *
 * Unconnected gate inputs default to `false` — this lets the renderer show a
 * live (if incomplete) circuit without throwing. Use {@link validate} to decide
 * whether a circuit is "complete"; evaluation itself is total for any DAG.
 */
export function evaluate(circuit: Circuit, inputs: Record<string, boolean>): EvalResult {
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
    } else if (isGate(node.kind)) {
      const values: boolean[] = [];
      for (let p = 0; p < inputPortCount(node); p += 1) {
        values.push(inputValueForPort(node, p));
      }
      nodeOutputs[id] = applyGate(node.kind, values);
    }
  }

  // Fill wire values now that every source node has settled. A source without
  // an output port (a degenerate wire out of an output terminal) carries false.
  for (const w of Object.values(circuit.wires)) {
    const src = circuit.nodes[w.from.node];
    wireValues[w.id] = hasOutputPort(src) ? nodeOutputs[w.from.node] : false;
  }

  return { outputs, nodeOutputs, wireValues };
}
