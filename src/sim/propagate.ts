/**
 * Propagation wave generation for animation.
 *
 * Separate from {@link evaluate}: evaluation gives the instant final state, this
 * gives an *ordered* list of signal events so the renderer can play travelling
 * pulses. Each wire's pulse departs when its source node settles and takes a
 * fixed `travelTime` to cross. "Skip" in the UI just jumps to the eval result
 * and ignores these events.
 *
 * The model is time-based (not tick-based) but intentionally shaped so a future
 * tick/delay model can reuse the same event shape.
 */

import { inputPortCount, isGate } from './circuit';
import { evaluate } from './evaluate';
import { topoSort } from './evaluate';
import { Circuit, Wire } from './types';

export interface WaveEvent {
  /** When the pulse departs the source (arrives at dest at time + travelTime). */
  time: number;
  wireId: string;
  value: boolean;
}

export interface Wave {
  events: WaveEvent[];
  /** Node id → time the node's output settled. */
  settleTime: Record<string, number>;
  /** Time the last pulse finishes arriving; drives "done" in the animation. */
  duration: number;
}

export interface PropagateOptions {
  /** Time for a pulse to cross one wire. */
  travelTime?: number;
  /** Extra time a gate takes to react after all its inputs have arrived. */
  gateDelay?: number;
}

/**
 * Compute the propagation wave for a circuit under a given input assignment.
 *
 * Settle times: input terminals settle at t=0. A downstream node settles at the
 * latest arrival across its driven input ports (source settle + travelTime),
 * plus an optional gateDelay for gates. Every wire emits one event at its
 * source's settle time carrying the evaluated value.
 */
export function propagate(
  circuit: Circuit,
  inputs: Record<string, boolean>,
  opts: PropagateOptions = {},
): Wave {
  const travelTime = opts.travelTime ?? 1;
  const gateDelay = opts.gateDelay ?? 0;

  const order = topoSort(circuit);
  const { wireValues } = evaluate(circuit, inputs);

  // Index wires by destination port to find each node's input drivers.
  const driverByPort = new Map<string, Wire>();
  for (const w of Object.values(circuit.wires)) {
    driverByPort.set(`${w.to.node}:${w.to.port}`, w);
  }

  const settleTime: Record<string, number> = {};
  for (const id of order) {
    const node = circuit.nodes[id];
    if (node.kind === 'input') {
      settleTime[id] = 0;
      continue;
    }
    // Latest arrival across all connected input ports.
    let arrival = 0;
    const ports = inputPortCount(node);
    for (let p = 0; p < ports; p += 1) {
      const w = driverByPort.get(`${id}:${p}`);
      if (!w) continue; // floating input contributes nothing
      const at = settleTime[w.from.node] + travelTime;
      if (at > arrival) arrival = at;
    }
    settleTime[id] = arrival + (isGate(node.kind) ? gateDelay : 0);
  }

  const events: WaveEvent[] = [];
  let duration = 0;
  for (const w of Object.values(circuit.wires)) {
    const time = settleTime[w.from.node];
    events.push({ time, wireId: w.id, value: wireValues[w.id] });
    const arrival = time + travelTime;
    if (arrival > duration) duration = arrival;
  }

  // Stable ordering: by departure time, then wire id (ids are unique).
  events.sort((a, b) => (a.time - b.time) || a.wireId.localeCompare(b.wireId));

  return { events, settleTime, duration };
}
