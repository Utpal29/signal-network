import { describe, expect, it } from 'vitest';
import {
  clampScale,
  makeCamera,
  MAX_SCALE,
  MIN_SCALE,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
  zoomToFit,
} from '../camera';

describe('camera transforms', () => {
  it('world<->screen round-trips', () => {
    const cam = makeCamera(30, -12, 1.7);
    const w = { x: 4.5, y: -9 };
    const s = worldToScreen(cam, w);
    const back = screenToWorld(cam, s);
    expect(back.x).toBeCloseTo(w.x, 10);
    expect(back.y).toBeCloseTo(w.y, 10);
  });

  it('panBy shifts the offset in screen px', () => {
    const cam = panBy(makeCamera(10, 10, 2), 5, -3);
    expect(cam).toMatchObject({ x: 15, y: 7, scale: 2 });
  });

  it('clampScale respects the limits', () => {
    expect(clampScale(100)).toBe(MAX_SCALE);
    expect(clampScale(0.001)).toBe(MIN_SCALE);
    expect(clampScale(1)).toBe(1);
  });

  it('zoomAt keeps the world point under the anchor fixed', () => {
    const cam = makeCamera(0, 0, 1);
    const anchor = { x: 200, y: 120 };
    const before = screenToWorld(cam, anchor);
    const zoomed = zoomAt(cam, 1.5, anchor);
    const after = screenToWorld(zoomed, anchor);
    expect(after.x).toBeCloseTo(before.x, 8);
    expect(after.y).toBeCloseTo(before.y, 8);
    expect(zoomed.scale).toBeCloseTo(1.5, 8);
  });

  it('zoomAt clamps scale at the max', () => {
    const zoomed = zoomAt(makeCamera(0, 0, MAX_SCALE), 4, { x: 0, y: 0 });
    expect(zoomed.scale).toBe(MAX_SCALE);
  });

  it('zoomToFit centers bounds within the viewport', () => {
    const bounds = { minX: -100, minY: -50, maxX: 100, maxY: 50 };
    const cam = zoomToFit(bounds, 800, 600, 40);
    // center of bounds is (0,0) → should map to viewport center
    const c = worldToScreen(cam, { x: 0, y: 0 });
    expect(c.x).toBeCloseTo(400, 6);
    expect(c.y).toBeCloseTo(300, 6);
    // bounds should fit inside with padding
    const tl = worldToScreen(cam, { x: -100, y: -50 });
    expect(tl.x).toBeGreaterThanOrEqual(40 - 1e-6);
    expect(tl.y).toBeGreaterThanOrEqual(40 - 1e-6);
  });

  it('zoomToFit returns a default camera for empty or degenerate input', () => {
    expect(zoomToFit(null, 800, 600)).toEqual(makeCamera());
    expect(zoomToFit({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, 0, 600)).toEqual(makeCamera());
  });
});
