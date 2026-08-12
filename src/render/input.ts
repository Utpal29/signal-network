/**
 * Gesture recognition over Pointer Events (unifies mouse + touch + pen).
 * Emits high-level intents; the board component maps them to store actions.
 *
 * Model (mobile-first, no hover-dependence):
 *  - one-finger drag on the board  → pan
 *  - tap (down/up, little movement) → select / place / wire
 *  - long-press                     → delete shortcut
 *  - two fingers                    → pinch-zoom about the midpoint
 *  - double-tap                     → zoom-to-fit
 *  - wheel                          → zoom about the cursor (desktop)
 */

import { Vec } from './geometry';

export interface GestureHandlers {
  onTap: (screen: Vec) => void;
  onLongPress: (screen: Vec) => void;
  onDoubleTap: (screen: Vec) => void;
  onPanStart: () => void;
  onPan: (dx: number, dy: number) => void;
  onPanEnd: () => void;
  onPinch: (factor: number, center: Vec) => void;
  onWheelZoom: (factor: number, center: Vec) => void;
  /** Pointer moved (hover or drag) — drives the rubber-band wire. */
  onPointerMove: (screen: Vec) => void;
}

const TAP_MOVE = 8; // px of movement still considered a tap
const LONG_PRESS_MS = 500;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DIST = 30;

interface Tracked {
  id: number;
  start: Vec;
  last: Vec;
}

export class GestureController {
  private el: HTMLElement | null = null;
  private pointers = new Map<number, Tracked>();
  private panning = false;
  private moved = false;
  private longPressTimer: ReturnType<typeof setTimeout> | null = null;
  private pinchDist = 0;
  private lastTapTime = 0;
  private lastTapPos: Vec = { x: 0, y: 0 };

  constructor(private readonly h: GestureHandlers) {}

  attach(el: HTMLElement): () => void {
    this.el = el;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('pointerleave', this.onLeave);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    return () => this.detach();
  }

  detach(): void {
    const el = this.el;
    if (!el) return;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('pointerleave', this.onLeave);
    el.removeEventListener('wheel', this.onWheel);
    this.clearLongPress();
    this.pointers.clear();
    this.el = null;
  }

  private local(e: PointerEvent | WheelEvent): Vec {
    const rect = (this.el as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private onDown = (e: PointerEvent): void => {
    (this.el as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, { id: e.pointerId, start: p, last: p });

    if (this.pointers.size === 2) {
      // Begin pinch: cancel any single-pointer interaction.
      this.clearLongPress();
      if (this.panning) {
        this.h.onPanEnd();
        this.panning = false;
      }
      this.pinchDist = this.currentPinchDistance();
      return;
    }

    this.moved = false;
    this.clearLongPress();
    this.longPressTimer = setTimeout(() => {
      if (!this.moved && this.pointers.size === 1) this.h.onLongPress(p);
    }, LONG_PRESS_MS);
  };

  private onMove = (e: PointerEvent): void => {
    const p = this.local(e);
    const tracked = this.pointers.get(e.pointerId);
    const prev = tracked ? tracked.last : p;
    if (tracked) tracked.last = p;

    if (this.pointers.size === 2) {
      const dist = this.currentPinchDistance();
      if (this.pinchDist > 0 && dist > 0) this.h.onPinch(dist / this.pinchDist, this.pinchCenter());
      this.pinchDist = dist;
      return;
    }

    this.h.onPointerMove(p);
    if (!tracked) return;

    const dx = p.x - tracked.start.x;
    const dy = p.y - tracked.start.y;
    if (!this.panning && Math.hypot(dx, dy) > TAP_MOVE) {
      this.panning = true;
      this.moved = true;
      this.clearLongPress();
      this.h.onPanStart();
    }
    if (this.panning) this.h.onPan(p.x - prev.x, p.y - prev.y);
  };

  private onUp = (e: PointerEvent): void => {
    const tracked = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    this.clearLongPress();

    if (this.panning) {
      // End pan once the last pointer lifts.
      if (this.pointers.size === 0) {
        this.panning = false;
        this.h.onPanEnd();
      }
      return;
    }
    if (this.pinchDist > 0 && this.pointers.size < 2) {
      this.pinchDist = 0;
      return;
    }
    if (!tracked || this.moved) return;

    // A clean tap.
    const p = tracked.last;
    const now = Date.now();
    if (now - this.lastTapTime < DOUBLE_TAP_MS && this.near(p, this.lastTapPos)) {
      this.lastTapTime = 0;
      this.h.onDoubleTap(p);
    } else {
      this.lastTapTime = now;
      this.lastTapPos = p;
      this.h.onTap(p);
    }
  };

  private onLeave = (): void => {
    this.clearLongPress();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0015);
    this.h.onWheelZoom(factor, this.local(e));
  };

  private near(a: Vec, b: Vec): boolean {
    return Math.hypot(a.x - b.x, a.y - b.y) < DOUBLE_TAP_DIST;
  }

  private currentPinchDistance(): number {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return 0;
    return Math.hypot(a.last.x - b.last.x, a.last.y - b.last.y);
  }

  private pinchCenter(): Vec {
    const [a, b] = [...this.pointers.values()];
    return { x: (a.last.x + b.last.x) / 2, y: (a.last.y + b.last.y) / 2 };
  }
}
