/**
 * Animation sampling. Turns a {@link Wave} (ordered signal events from the sim)
 * plus an elapsed time into a per-frame snapshot the renderer can draw:
 * which wires have energized, which pulses are mid-flight (and how far), and
 * which nodes have settled. Pure — the renderer looks up ON/OFF values from the
 * evaluation result separately.
 *
 * "Skip" is just sampling at a time past `wave.duration`.
 */

import { Wave } from '../sim/propagate';

export interface PulseState {
  /** Wire ids whose pulse has fully arrived (draw them at their steady value). */
  arrived: Set<string>;
  /** Pulses currently travelling; progress is 0..1 along the wire. */
  travelling: { wireId: string; progress: number }[];
  /** Node ids whose output has settled (for gate "fire" lighting). */
  settled: Set<string>;
  done: boolean;
}

export function emptyPulse(): PulseState {
  return { arrived: new Set(), travelling: [], settled: new Set(), done: true };
}

/**
 * Sample the wave at `elapsed` board-time units. `travelTime` must match the
 * value passed to {@link propagate} so pulse geometry lines up with settle times.
 */
export function sampleWave(wave: Wave, elapsed: number, travelTime: number): PulseState {
  const arrived = new Set<string>();
  const travelling: { wireId: string; progress: number }[] = [];

  for (const e of wave.events) {
    const arrival = e.time + travelTime;
    if (elapsed >= arrival) {
      arrived.add(e.wireId);
    } else if (elapsed >= e.time) {
      travelling.push({ wireId: e.wireId, progress: (elapsed - e.time) / travelTime });
    }
  }

  const settled = new Set<string>();
  for (const [node, t] of Object.entries(wave.settleTime)) {
    if (elapsed >= t) settled.add(node);
  }

  return { arrived, travelling, settled, done: elapsed >= wave.duration };
}
