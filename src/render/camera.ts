/**
 * Camera: the transform between board (world) space and screen (canvas CSS px)
 * space. Pure and immutable — every operation returns a new camera.
 *
 * Convention:  screen = world * scale + offset
 *   sx = wx * scale + x
 *   sy = wy * scale + y
 */

import { Bounds, Vec } from './geometry';

export interface Camera {
  /** Screen-pixel offset (translation). */
  x: number;
  y: number;
  /** Screen pixels per board unit. */
  scale: number;
}

export const MIN_SCALE = 0.25;
export const MAX_SCALE = 4;

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function makeCamera(x = 0, y = 0, scale = 1): Camera {
  return { x, y, scale: clampScale(scale) };
}

export function worldToScreen(cam: Camera, w: Vec): Vec {
  return { x: w.x * cam.scale + cam.x, y: w.y * cam.scale + cam.y };
}

export function screenToWorld(cam: Camera, s: Vec): Vec {
  return { x: (s.x - cam.x) / cam.scale, y: (s.y - cam.y) / cam.scale };
}

/** Pan by a screen-pixel delta. */
export function panBy(cam: Camera, dx: number, dy: number): Camera {
  return { ...cam, x: cam.x + dx, y: cam.y + dy };
}

/**
 * Zoom by `factor` while keeping the world point currently under `anchor`
 * (a screen point) fixed on screen. Scale is clamped; when clamping bites the
 * anchor may drift, which is expected behaviour at the zoom limits.
 */
export function zoomAt(cam: Camera, factor: number, anchor: Vec): Camera {
  const newScale = clampScale(cam.scale * factor);
  const world = screenToWorld(cam, anchor);
  return {
    scale: newScale,
    x: anchor.x - world.x * newScale,
    y: anchor.y - world.y * newScale,
  };
}

/**
 * Fit `bounds` into a viewport of `width`×`height` with `padding` screen px on
 * every side, centered. Returns the identity-ish camera when bounds are empty
 * or degenerate.
 */
export function zoomToFit(
  bounds: Bounds | null,
  width: number,
  height: number,
  padding = 40,
): Camera {
  if (!bounds || width <= 0 || height <= 0) return makeCamera();
  const bw = Math.max(bounds.maxX - bounds.minX, 1);
  const bh = Math.max(bounds.maxY - bounds.minY, 1);
  const availW = Math.max(width - padding * 2, 1);
  const availH = Math.max(height - padding * 2, 1);
  const scale = clampScale(Math.min(availW / bw, availH / bh));
  // Center of bounds should land at the center of the viewport.
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return {
    scale,
    x: width / 2 - cx * scale,
    y: height / 2 - cy * scale,
  };
}
