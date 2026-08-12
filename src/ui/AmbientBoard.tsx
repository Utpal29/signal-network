import { useEffect, useRef } from 'react';

/**
 * Decorative ambient PCB for the title screen — a calm, self-animating circuit
 * that echoes the game's board (amber traces flowing on green solder-mask) but
 * is purpose-built as a legible backdrop: low density, slow motion, dimmed so
 * overlaid text stays readable. Not the real renderer (that's tuned for play);
 * this is quieter on purpose. Honors prefers-reduced-motion (renders static).
 */

interface Trace {
  pts: { x: number; y: number }[];
  len: number;
  speed: number; // pulses per second along this trace
  phase: number;
}

const AMBER = '#ffb300';
const GREEN_TRACE = '#5a4a2a';

function buildTraces(w: number, h: number): Trace[] {
  const traces: Trace[] = [];
  const rows = Math.max(4, Math.round(h / 90));
  for (let i = 0; i < rows; i += 1) {
    const y = ((i + 0.5) / rows) * h;
    // a horizontal bus with a couple of orthogonal jogs
    const pts = [{ x: -40, y }];
    let x = Math.random() * 120;
    while (x < w + 40) {
      x += 80 + Math.random() * 160;
      pts.push({ x, y });
      if (Math.random() < 0.5) {
        const ny = y + (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 50);
        pts.push({ x, y: ny });
        pts.push({ x: x + 40 + Math.random() * 60, y: ny });
        x += 40 + Math.random() * 60;
        pts.push({ x, y });
      }
    }
    let len = 0;
    for (let k = 1; k < pts.length; k += 1) {
      len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
    }
    traces.push({ pts, len, speed: 30 + Math.random() * 40, phase: Math.random() });
  }
  return traces;
}

function pointAt(pts: { x: number; y: number }[], dist: number): { x: number; y: number } {
  let d = dist;
  for (let i = 1; i < pts.length; i += 1) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (d <= seg) {
      const t = seg === 0 ? 0 : d / seg;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
    }
    d -= seg;
  }
  return pts[pts.length - 1];
}

export function AmbientBoard() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    let traces: Trace[] = [];

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      traces = buildTraces(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    let raf = 0;
    const start = performance.now();
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      ctx.clearRect(0, 0, w, h);

      for (const tr of traces) {
        // trace line
        ctx.strokeStyle = GREEN_TRACE;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(tr.pts[0].x, tr.pts[0].y);
        for (let k = 1; k < tr.pts.length; k += 1) ctx.lineTo(tr.pts[k].x, tr.pts[k].y);
        ctx.stroke();

        // vias at junctions
        ctx.fillStyle = '#8a6a2a';
        for (const p of tr.pts) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
          ctx.fill();
        }

        // travelling pulse(s)
        const cycle = reduced ? tr.phase * tr.len : ((t * tr.speed + tr.phase * tr.len) % tr.len);
        const p = pointAt(tr.pts, cycle);
        ctx.save();
        ctx.shadowColor = 'rgba(255,179,0,0.8)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        // a short lit tail behind the pulse
        const tail = pointAt(tr.pts, Math.max(0, cycle - 26));
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }

      if (!reduced) raf = requestAnimationFrame(frame);
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas className="ambient" ref={ref} aria-hidden="true" />;
}
