import { describe, expect, it } from 'vitest';
import { CircuitBuilder } from '../../sim/circuit';
import { makeCamera, worldToScreen } from '../camera';
import { inputPortPos, outputPortPos } from '../geometry';
import { hitTest } from '../picking';

/** A small circuit: input A -> AND(port0), input B -> AND(port1), AND -> OUT. */
function fixture() {
  const b = new CircuitBuilder();
  const a = b.input('A');
  const bIn = b.input('B');
  const out = b.output('OUT');
  const and = b.gate('AND');
  // give everything positions
  b.circuit.nodes[a].pos = { x: -200, y: -60 };
  b.circuit.nodes[bIn].pos = { x: -200, y: 60 };
  b.circuit.nodes[and].pos = { x: 0, y: 0 };
  b.circuit.nodes[out].pos = { x: 200, y: 0 };
  b.wire(a, and, 0);
  b.wire(and, out);
  return { circuit: b.build(), a, bIn, out, and };
}

describe('hitTest', () => {
  const cam = makeCamera(400, 300, 1);

  it('picks an output port', () => {
    const { circuit, a } = fixture();
    const screen = worldToScreen(cam, outputPortPos(circuit.nodes[a]));
    expect(hitTest(circuit, cam, screen)).toEqual({ kind: 'output', node: a });
  });

  it('picks an input port with its index', () => {
    const { circuit, and } = fixture();
    const screen = worldToScreen(cam, inputPortPos(circuit.nodes[and], 1));
    expect(hitTest(circuit, cam, screen)).toEqual({ kind: 'input', node: and, port: 1 });
  });

  it('picks the node body when away from ports', () => {
    const { circuit, and } = fixture();
    const screen = worldToScreen(cam, { x: 0, y: 0 }); // gate center
    expect(hitTest(circuit, cam, screen)).toEqual({ kind: 'node', node: and });
  });

  it('picks a wire along its route', () => {
    const { circuit, and, out } = fixture();
    // midpoint of the AND->OUT wire in world space
    const from = outputPortPos(circuit.nodes[and]);
    const to = inputPortPos(circuit.nodes[out], 0);
    const mid = worldToScreen(cam, { x: (from.x + to.x) / 2, y: from.y });
    const pick = hitTest(circuit, cam, mid);
    expect(pick.kind).toBe('wire');
  });

  it('returns empty on blank board', () => {
    const { circuit } = fixture();
    const screen = worldToScreen(cam, { x: -400, y: 300 });
    expect(hitTest(circuit, cam, screen)).toEqual({ kind: 'empty' });
  });

  it('enlarges touch targets when zoomed out (port still hittable a few px off)', () => {
    const { circuit, a } = fixture();
    const zoomed = makeCamera(400, 300, 0.3);
    const portScreen = worldToScreen(zoomed, outputPortPos(circuit.nodes[a]));
    // 15px away — larger than the drawn radius but within the 22px touch target
    const near = { x: portScreen.x + 15, y: portScreen.y };
    expect(hitTest(circuit, zoomed, near)).toEqual({ kind: 'output', node: a });
  });
});
