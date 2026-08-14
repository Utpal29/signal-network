import { useEffect, useRef } from 'react';
import { SEQ_TICK_MS, SPEED_MS, TRAVEL, useGame } from '../state/store';
import { screenToWorld } from '../render/camera';
import { Vec } from '../render/geometry';
import { hitTest } from '../render/picking';
import { draw } from '../render/board';
import { sampleWave } from '../render/animation';
import { evaluate, EvalResult, SeqState } from '../sim/evaluate';
import { Circuit, testTicks } from '../sim/types';
import { sound } from '../audio/sound';
import { GestureController, GestureHandlers } from '../render/input';

/** Duration of the power-up light sweep that plays when a run starts. */
const POWER_UP_MS = 700;
const REDUCED_MOTION =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Evaluate for colouring; tolerate an invalid (mid-edit) circuit. */
function safeEvaluate(circuit: Circuit, inputs: Record<string, boolean>, state?: SeqState): EvalResult | null {
  try {
    return evaluate(circuit, inputs, state);
  } catch {
    return null;
  }
}

/** Build gesture handlers that read live store state (avoids stale closures). */
function makeHandlers(pointerWorld: { current: Vec | null }): GestureHandlers {
  return {
    onPointerMove(screen) {
      const s = useGame.getState();
      pointerWorld.current = screenToWorld(s.camera, screen);
    },
    onTap(screen) {
      const s = useGame.getState();
      if (s.armedGate) {
        s.placeGate(screenToWorld(s.camera, screen));
        return;
      }
      const pick = hitTest(s.circuit, s.camera, screen);
      switch (pick.kind) {
        case 'output':
          s.beginWire(pick.node);
          break;
        case 'input':
          if (s.pendingSource) s.completeWire(pick.node, pick.port);
          else s.select({ kind: 'node', id: pick.node });
          break;
        case 'node': {
          // Tapping an input terminal toggles its value; other nodes select.
          const node = s.circuit.nodes[pick.node];
          if (node?.kind === 'input' && node.terminal) s.toggleInput(node.terminal);
          else s.select({ kind: 'node', id: pick.node });
          break;
        }
        case 'wire':
          s.select({ kind: 'wire', id: pick.wire });
          break;
        case 'empty':
          if (s.pendingSource) s.cancelWire();
          else s.clearSelection();
          break;
      }
    },
    onLongPress(screen) {
      const s = useGame.getState();
      const pick = hitTest(s.circuit, s.camera, screen);
      if (pick.kind === 'node') s.deleteNode(pick.node);
      else if (pick.kind === 'wire') s.deleteWire(pick.wire);
    },
    onDoubleTap() {
      useGame.getState().fitToView();
    },
    onPanStart() {},
    onPan(dx, dy) {
      useGame.getState().panCamera(dx, dy);
    },
    onPanEnd() {},
    onPinch(factor, center) {
      useGame.getState().zoomCamera(factor, center);
    },
    onWheelZoom(factor, center) {
      useGame.getState().zoomCamera(factor, center);
    },
  };
}

export function Board() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerWorld = useRef<Vec | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !parent || !ctx) return;

    let cssW = 0;
    let cssH = 0;

    const resize = () => {
      // Cap DPR at 2: beyond that the extra pixels cost fill rate without a
      // visible gain, which matters on the 60fps-on-a-mid-range-phone target.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = parent.getBoundingClientRect();
      cssW = rect.width;
      cssH = rect.height;
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = useGame.getState();
      const firstLayout = s.viewport.width === 0;
      s.setViewport(cssW, cssH);
      if (firstLayout) s.fitToView();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(parent);
    resize();

    let raf = 0;
    const render = () => {
      const s = useGame.getState();
      // Sequential circuits and the sandbox colour from accrued state;
      // combinational levels from a fresh evaluation.
      const values = safeEvaluate(
        s.circuit,
        s.activeInputs,
        s.sequential || s.sandbox ? s.seqState : undefined,
      );

      let pulse = null;
      let powerUp: number | null = null;
      if (s.running && s.sequential) {
        // Advance the tick timeline over real time; loadTick re-accrues state.
        const ticks = testTicks(s.level.tests[s.activeTest]);
        const elapsed = performance.now() - s.runStartedAt;
        const tick = Math.floor(elapsed / SEQ_TICK_MS[s.speed]);
        if (tick >= ticks.length) {
          s.onAnimationComplete();
        } else if (tick !== s.seqTick) {
          sound.tick(); // metronome as the timeline plays
          s.loadTick(s.activeTest, tick);
        }
      } else if (s.running && s.wave) {
        const sinceRun = performance.now() - s.runStartedAt;
        pulse = sampleWave(s.wave, sinceRun / SPEED_MS[s.speed], TRAVEL);
        if (pulse.done) s.onAnimationComplete();
        // Brief light sweep across the board the instant a run kicks off.
        if (!REDUCED_MOTION && sinceRun < POWER_UP_MS) powerUp = sinceRun / POWER_UP_MS;
      }

      draw(ctx, {
        circuit: s.circuit,
        camera: s.camera,
        width: cssW,
        height: cssH,
        selection: s.selection,
        pendingSource: s.pendingSource,
        pointerWorld: pointerWorld.current,
        values,
        pulse,
        powerUp,
      });
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    const gestures = new GestureController(makeHandlers(pointerWorld));
    const detach = gestures.attach(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      detach();
    };
  }, []);

  return <canvas className="board-canvas" ref={canvasRef} />;
}
