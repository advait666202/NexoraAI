/**
 * Nexora's own halftone scenes (docs/interactive-direction.md 2.2). Each layer paints in
 * black on a grid where one pixel becomes one dot, and alpha becomes dot size. `ink` draws in
 * near-black, `accent` in Nexora violet. Scenes marked `animated` are painted again on every
 * frame with the scene time `t` (seconds), so the dots move like a rendered film. Every
 * drawing is original and abstract: no third-party objects, logos or marks.
 */
import type { GoalType } from "@/lib/api/types";
import { CUBE, OCTAHEDRON, SLAB, drawSolid, project, rotate, type Camera, type V3 } from "./three";

/** The pointer over the field, in grid units; `active` fades from 0 to 1 while it is near. */
export interface Pointer {
  x: number;
  y: number;
  active: number;
}

export type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, p: Pointer) => void;
/** Tone of one dot from its grid position, for fields that are cheaper as formulas. */
export type Field = (x: number, y: number, w: number, h: number, t: number) => number;

export interface DotShape {
  ink?: Paint;
  accent?: Paint;
  /** Added to the ink layer, cell by cell. */
  inkField?: Field;
  /** Painted again every frame while the field is on screen. */
  animated?: boolean;
  /** The scene time shown when motion is reduced. */
  still?: number;
}

const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x: number) => {
  const v = clamp01(x);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};
/** Deterministic noise, so a frame depends only on its time. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const line = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number) => {
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
};

const ring = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, width: number) => {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, TAU);
  ctx.stroke();
};

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, TAU);
  ctx.fill();
};

const quad = (x0: number, y0: number, qx: number, qy: number, x1: number, y1: number, s: number): [number, number] => {
  const u = 1 - s;
  return [u * u * x0 + 2 * u * s * qx + s * s * x1, u * u * y0 + 2 * u * s * qy + s * s * y1];
};

/* ------------------------------------------------------------------------------------------
 * Home hero: the evidence field. Evidence records (blocks and slabs) drift toward you out of
 * the depth, seven signal streams (the seven agents) run into one violet core (the shared
 * state), and each signal that lands sends a ring across the floor. The pointer steers the
 * camera a little. The first 2.2 seconds are the intro: the camera pulls in from far away,
 * the core grows and the streams draw themselves.
 * ---------------------------------------------------------------------------------------- */

const HERO_INTRO = 2.2;
const STREAMS: [number, number][] = [
  [0, 0.28],
  [0, 0.7],
  [0.14, 1.04],
  [1, 0.24],
  [1, 0.68],
  [0.86, 1.04],
  [0.5, 1.08],
];
const heroCore = (w: number, h: number): [number, number] => [w * 0.5, h * 0.79];
const streamPath = (w: number, h: number, i: number) => {
  const [ex, ey] = heroCore(w, h);
  const sx = STREAMS[i][0] * w;
  const sy = STREAMS[i][1] * h;
  return { sx, sy, qx: (sx + ex) / 2, qy: Math.max(sy, ey) + h * 0.06, ex, ey };
};

export const heroField: DotShape = {
  animated: true,
  still: 7,
  inkField: (x, y, w, h, t) => {
    // Slow bands of movement under everything: the market, never still.
    const u = x / w;
    const v = y / h;
    const wave = 0.5 + 0.5 * Math.sin(u * 8 + t * 0.4 + Math.sin(v * 6 - t * 0.3) * 1.8);
    return Math.pow(wave, 7) * 0.3 * (0.35 + 0.65 * v) * easeOut(t / 1.8);
  },
  ink: (ctx, w, h, t, p) => {
    const intro = easeOut(t / HERO_INTRO);
    const px = p.active * (p.x / w - 0.5);
    const py = p.active * (p.y / h - 0.5);
    const cam: Camera = { cx: w * 0.5, cy: h * 0.42, focal: Math.min(w * 0.55, h * 1.15) };
    const solids: { z: number; center: V3; size: number; slab: boolean; rot: [number, number, number]; strength: number }[] = [];
    for (let i = 0; i < 14; i += 1) {
      const range = 9;
      const travel = t * 0.5 + hash(i + 0.5) * range;
      const cycle = Math.floor(travel / range);
      const seed = i * 17.3 + cycle * 5.1;
      const z = 12 - (travel % range) + (1 - intro) * 7;
      const side = i % 2 === 0 ? -1 : 1;
      const y = (hash(seed + 2) - 0.5) * 3.6;
      // Lower blocks keep further out, leaving the core in clear space.
      const x = side * (1.25 + Math.max(0, y) * 0.5 + hash(seed + 1) * 2.6);
      solids.push({
        z,
        center: [x - px * 1.6, y - py * 0.9, z],
        size: 0.2 + hash(seed + 3) * 0.26,
        slab: hash(seed + 4) < 0.35,
        rot: [t * (0.25 + hash(seed + 5) * 0.4) + i, t * (0.2 + hash(seed + 6) * 0.35) + i * 1.7, hash(seed + 7)],
        strength: 0.82 * clamp01((12 - z) / 2.6) * clamp01((z - 3) / 1.6),
      });
    }
    solids
      .sort((a, b) => b.z - a.z)
      .forEach((s) =>
        drawSolid(ctx, s.slab ? SLAB : CUBE, { center: s.center, size: s.size, rot: s.rot, cam, strength: s.strength }),
      );

    // The seven streams draw themselves in during the intro.
    const drawn = easeOut((t - 0.35) / 1.5);
    ctx.strokeStyle = "rgba(0,0,0,0.34)";
    ctx.lineWidth = 0.75;
    for (let i = 0; i < STREAMS.length; i += 1) {
      const { sx, sy, qx, qy, ex, ey } = streamPath(w, h, i);
      ctx.beginPath();
      const steps = 48;
      for (let k = 0; k <= Math.round(steps * drawn); k += 1) {
        const [x, y] = quad(sx, sy, qx, qy, ex, ey, k / steps);
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
  accent: (ctx, w, h, t, p) => {
    const [ex, ey] = heroCore(w, h);
    const appear = easeOut((t - 0.2) / 1.4);
    const cam: Camera = { cx: ex, cy: ey, focal: Math.min(w * 0.55, h * 1.15) };
    const tilt = p.active * (p.x / w - 0.5) * 0.9;
    drawSolid(ctx, OCTAHEDRON, {
      center: [0, 0, 5.2],
      size: 0.95 * (0.35 + 0.65 * appear),
      rot: [0.4 + Math.sin(t * 0.5) * 0.12, t * 0.5 + tilt, 0],
      cam,
      strength: appear,
      floor: 0.4,
    });
    // Rings across the floor as signals register.
    ctx.strokeStyle = "#000";
    for (let k = 0; k < 2; k += 1) {
      if (t < 1.5) break;
      const phase = ((t - 1.5) / 2.6 + k / 2) % 1;
      ctx.globalAlpha = Math.pow(1 - phase, 2) * 0.8;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(ex, ey + h * 0.03, (0.12 + phase) * w * 0.2, (0.12 + phase) * h * 0.09, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Pulses travel each stream into the core.
    const drawn = easeOut((t - 0.35) / 1.5);
    if (t > 1.1) {
      for (let i = 0; i < STREAMS.length; i += 1) {
        const { sx, sy, qx, qy } = streamPath(w, h, i);
        const head = ((t - 1.1) * 0.3 + i * 0.143) % 1;
        [0, 0.035, 0.07].forEach((lag, j) => {
          const s = head - lag;
          if (s < 0 || s > drawn) return;
          const [x, y] = quad(sx, sy, qx, qy, ex, ey, s);
          disc(ctx, x, y, 1.35 - j * 0.35);
        });
      }
    }
  },
};

/* ------------------------------------------------------------------------------------------
 * Setup and stage scenes
 * ---------------------------------------------------------------------------------------- */

/** A target with rings travelling inward: the savings goal being aimed at. */
export const goalTarget: DotShape = {
  animated: true,
  still: 1.4,
  ink: (ctx, w, h, t) => {
    const s = Math.min(w, h);
    for (let k = 0; k < 3; k += 1) {
      const phase = (t * 0.22 + k / 3) % 1;
      ctx.globalAlpha = Math.pow(1 - phase, 1.3) * 0.95;
      ring(ctx, w / 2, h / 2, s * (0.46 - phase * 0.3), s * 0.055);
    }
    ctx.globalAlpha = 0.35;
    ring(ctx, w / 2, h / 2, s * 0.47, s * 0.02);
  },
  accent: (ctx, w, h, t) => {
    const s = Math.min(w, h);
    disc(ctx, w / 2, h / 2, s * 0.12 * (1 + 0.1 * Math.sin(t * 2.6)));
  },
};

/** Rising bars that breathe in a wave: years adding up. The last bar is the horizon. */
export const horizonSteps: DotShape = {
  animated: true,
  still: 0.8,
  ink: (ctx, w, h, t) => {
    const n = 8;
    const bw = w / (n * 1.5);
    for (let i = 0; i < n - 1; i += 1) {
      const grow = 0.88 + 0.12 * Math.sin(t * 1.8 - i * 0.65);
      const bh = h * (0.14 + (i / n) * 0.66) * grow;
      ctx.globalAlpha = 0.4 + (i / n) * 0.55;
      ctx.fillRect(w * 0.06 + i * bw * 1.5, h * 0.9 - bh, bw, bh);
    }
  },
  accent: (ctx, w, h, t) => {
    const n = 8;
    const bw = w / (n * 1.5);
    const bh = h * 0.8 * (0.9 + 0.1 * Math.sin(t * 1.8 - (n - 1) * 0.65));
    ctx.fillRect(w * 0.06 + (n - 1) * bw * 1.5, h * 0.9 - bh, bw, bh);
  },
};

/** Today's savings as one block; monthly contributions drop in and stack beside it. */
export const positionBlocks: DotShape = {
  animated: true,
  still: 7.2,
  ink: (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.9);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(w * 0.08, h * 0.25, w * 0.3, h * 0.62);
  },
  accent: (ctx, w, h, t) => {
    const cols = 4;
    const rows = 3;
    const total = cols * rows;
    const bw = (w * 0.42) / (cols * 1.3);
    const bh = (h * 0.62) / (rows * 1.3);
    const beat = t * 1.7;
    const placed = Math.floor(beat) % (total + 3);
    const drop = easeOut(beat - Math.floor(beat));
    for (let i = 0; i < Math.min(placed + 1, total); i += 1) {
      const r = rows - 1 - Math.floor(i / cols);
      const c = i % cols;
      const falling = i === placed;
      const y = h * 0.25 + r * bh * 1.3 - (falling ? (1 - drop) * h * 0.35 : 0);
      ctx.globalAlpha = falling ? drop : 0.55 + (i / total) * 0.45;
      ctx.fillRect(w * 0.5 + c * bw * 1.3, y, bw, bh);
    }
  },
};

/** Three moving waves from calm to wide: risk comfort. The chosen wave is the accent. */
export function riskBands(chosen: "cautious" | "balanced" | "bold" | ""): DotShape {
  const amp = { cautious: 0.05, balanced: 0.11, bold: 0.19 } as const;
  const speed = { cautious: 0.8, balanced: 1.3, bold: 1.9 } as const;
  const order = ["cautious", "balanced", "bold"] as const;
  const wave = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, index: number) => {
    const level = order[index];
    const y0 = h * (0.2 + index * 0.3);
    const a = amp[level] * (level === chosen ? 1 + 0.15 * Math.sin(t * 2) : 1);
    ctx.lineWidth = Math.max(1.2, h * 0.07);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 0.5) {
      const y = y0 + Math.sin((x / w) * TAU * 2 - t * speed[level]) * a * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  return {
    animated: true,
    still: 0.6,
    ink: (ctx, w, h, t) =>
      order.forEach((level, i) => {
        if (level === chosen) return;
        ctx.globalAlpha = 0.5;
        wave(ctx, w, h, t, i);
      }),
    accent: chosen ? (ctx, w, h, t) => wave(ctx, w, h, t, order.indexOf(chosen)) : undefined,
  };
}

/** A shaded block turning in place: the portfolio being put together. */
const turningBlock: DotShape = {
  animated: true,
  still: 0.9,
  ink: (ctx, w, h, t) => {
    const s = Math.min(w, h);
    drawSolid(ctx, CUBE, {
      center: [0, 0, 4],
      size: 0.95,
      rot: [0.55, t * 0.7 + 0.6, 0],
      cam: { cx: w / 2, cy: h / 2, focal: s * 1.25 },
      floor: 0.3,
    });
  },
};

/** Icons for the stages of the analysis (from the agent workflow), each with its own loop. */
export const stageIcons: Record<string, DotShape> = {
  intake: goalTarget,
  profiling: {
    animated: true,
    still: 0.5,
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      disc(ctx, w / 2, h * 0.38, s * 0.15);
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.88, s * 0.3, s * 0.24, 0, Math.PI, 0);
      ctx.fill();
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const a = t * 1.8;
      disc(ctx, w / 2 + Math.cos(a) * s * 0.34, h * 0.5 + Math.sin(a) * s * 0.2, s * 0.07);
    },
  },
  research: {
    animated: true,
    still: 0.4,
    ink: (ctx, w, h) => {
      [0.25, 0.5, 0.75].forEach((x) => {
        ctx.globalAlpha = 0.3;
        ctx.fillRect(w * x - w * 0.06, h * 0.12, w * 0.12, h * 0.56);
      });
      ctx.globalAlpha = 1;
      ctx.fillRect(w * 0.16, h * 0.76, w * 0.68, h * 0.1);
    },
    accent: (ctx, w, h, t) => {
      // Three sources gathering in parallel, feeding one line.
      [0.25, 0.5, 0.75].forEach((x, i) => {
        const y = h * (0.12 + ((t * 0.7 + i * 0.37) % 1) * 0.5);
        ctx.fillRect(w * x - w * 0.06, y, w * 0.12, h * 0.1);
      });
    },
  },
  quality_gate: {
    animated: true,
    still: 0.3,
    ink: (ctx, w, h) => {
      ctx.fillRect(w * 0.1, h * 0.16, w * 0.14, h * 0.7);
      ctx.fillRect(w * 0.76, h * 0.16, w * 0.14, h * 0.7);
    },
    accent: (ctx, w, h, t) => {
      const y = h * (0.22 + (0.5 + 0.5 * Math.sin(t * 2.2)) * 0.56);
      ctx.fillRect(w * 0.28, y - h * 0.05, w * 0.44, h * 0.1);
    },
  },
  risk: {
    animated: true,
    still: 0.7,
    ink: (ctx, w, h, t) => {
      // A spread of outcomes: a fan of paths that keeps shifting.
      for (let i = 0; i < 6; i += 1) {
        if (i === 3) continue;
        ctx.globalAlpha = 0.3 + i * 0.1;
        const end = h * (0.12 + i * 0.14 + Math.sin(t * 1.4 + i) * 0.04);
        line(ctx, w * 0.1, h * 0.8, w * 0.9, end, Math.max(1, h * 0.05));
      }
    },
    accent: (ctx, w, h, t) => {
      line(ctx, w * 0.1, h * 0.8, w * 0.9, h * (0.54 + Math.sin(t * 1.4 + 3) * 0.04), Math.max(1.2, h * 0.06));
    },
  },
  portfolio: turningBlock,
  critic: {
    animated: true,
    still: 1.6,
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.lineWidth = s * 0.08;
      ctx.strokeRect(w / 2 - s * 0.32, h / 2 - s * 0.32, s * 0.64, s * 0.64);
    },
    accent: (ctx, w, h, t) => {
      // The check draws itself, holds, and draws again.
      const s = Math.min(w, h);
      const progress = easeInOut(((t * 0.55) % 1.5) / 0.8);
      const pts: [number, number][] = [
        [w / 2 - s * 0.17, h / 2],
        [w / 2 - s * 0.03, h / 2 + s * 0.14],
        [w / 2 + s * 0.2, h / 2 - s * 0.14],
      ];
      const first = 0.38;
      ctx.lineWidth = s * 0.1;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      const a = clamp01(progress / first);
      ctx.lineTo(pts[0][0] + (pts[1][0] - pts[0][0]) * a, pts[0][1] + (pts[1][1] - pts[0][1]) * a);
      if (progress > first) {
        const b = clamp01((progress - first) / (1 - first));
        ctx.lineTo(pts[1][0] + (pts[2][0] - pts[1][0]) * b, pts[1][1] + (pts[2][1] - pts[1][1]) * b);
      }
      ctx.stroke();
    },
  },
  approval: {
    animated: true,
    still: 0.4,
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      disc(ctx, w / 2, h * 0.34, s * 0.14);
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.84, s * 0.28, s * 0.22, 0, Math.PI, 0);
      ctx.fill();
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      ctx.lineWidth = s * 0.08;
      ctx.lineCap = "round";
      const start = t * 1.2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, s * 0.44, start, start + Math.PI * 0.45);
      ctx.stroke();
    },
  },
  report: {
    animated: true,
    still: 2.2,
    ink: (ctx, w, h) => {
      ctx.globalAlpha = 0.35;
      ctx.fillRect(w * 0.28, h * 0.1, w * 0.5, h * 0.74);
      ctx.globalAlpha = 1;
      ctx.fillRect(w * 0.22, h * 0.18, w * 0.5, h * 0.74);
    },
    accent: (ctx, w, h, t) => {
      const grow = easeOut((t * 0.6) % 1.6);
      ctx.fillRect(w * 0.3, h * 0.32, w * 0.34 * grow, h * 0.06);
      ctx.fillRect(w * 0.3, h * 0.48, w * 0.26 * easeOut(grow * 1.3 - 0.3), h * 0.06);
      ctx.fillRect(w * 0.3, h * 0.64, w * 0.3 * easeOut(grow * 1.6 - 0.6), h * 0.06);
    },
  },
};

/* ------------------------------------------------------------------------------------------
 * Goal types (Setup, first step). One small loop per type, readable at icon size. Abstract
 * and original: no third-party symbols. They frame the goal only; none carries a figure.
 * ---------------------------------------------------------------------------------------- */

/** A point at fraction s along a polyline given in 0..1 units. */
function along(pts: [number, number][], s: number): [number, number] {
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lengths.reduce((sum, l) => sum + l, 0);
  let left = clamp01(s) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] ? clamp01(left / lengths[i]) : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    }
    left -= lengths[i];
  }
  return pts[pts.length - 1];
}

/** A toothed wheel; the hole in the middle is cut out of whatever is beneath. */
function gear(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, teeth: number, angle: number) {
  const steps = teeth * 4;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const a = angle + (i / steps) * TAU;
    const rr = i % 4 < 2 ? r : r * 0.76;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = "destination-out";
  disc(ctx, cx, cy, r * 0.3);
  ctx.globalCompositeOperation = "source-over";
}

/**
 * One page of an open book, from the spine to an edge at x offset `reach` (negative is left).
 * The spine sits lower than the outer edges, so the pair reads as a spread. `lines` cuts rows
 * of text out of the page.
 */
function page(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  reach: number,
  ph: number,
  lift: number,
  lines = false,
) {
  const top = (k: number) => cy - ph * (0.32 + 0.24 * k) - lift * k;
  const bottom = (k: number) => cy + ph * (0.58 - 0.16 * k) - lift * k;
  ctx.beginPath();
  ctx.moveTo(cx, top(0));
  ctx.lineTo(cx + reach, top(1));
  ctx.lineTo(cx + reach, bottom(1));
  ctx.lineTo(cx, bottom(0));
  ctx.closePath();
  ctx.fill();
  if (!lines) return;
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineWidth = Math.max(0.6, ph * 0.07);
  for (let row = 1; row <= 3; row += 1) {
    const f = row / 4.2;
    ctx.beginPath();
    ctx.moveTo(cx + reach * 0.18, top(0.18) + (bottom(0.18) - top(0.18)) * f);
    ctx.lineTo(cx + reach * 0.82, top(0.82) + (bottom(0.82) - top(0.82)) * f);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}

const RISING: [number, number][] = [
  [0.1, 0.8],
  [0.3, 0.6],
  [0.44, 0.68],
  [0.62, 0.42],
  [0.75, 0.5],
  [0.9, 0.18],
];

export const goalTypeIcons: Record<GoalType, DotShape> = {
  /** A sun resting on the horizon, rising a little and settling: life after work. */
  retirement: {
    animated: true,
    still: 1.3,
    ink: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const cx = w / 2;
      const hy = h * 0.68;
      ctx.fillRect(cx - s * 0.48, hy, s * 0.96, Math.max(1, s * 0.07));
      ctx.globalAlpha = 0.35;
      ctx.fillRect(cx - s * 0.3, hy + s * 0.14, s * 0.6, Math.max(1, s * 0.05));
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 7; i += 1) {
        const a = Math.PI + ((i + 0.5) / 7) * Math.PI + Math.sin(t * 0.6) * 0.07;
        const inner = s * (0.31 + 0.02 * Math.sin(t * 1.6 + i));
        line(ctx, cx + Math.cos(a) * inner, hy + Math.sin(a) * inner, cx + Math.cos(a) * s * 0.45, hy + Math.sin(a) * s * 0.45, Math.max(0.8, s * 0.05));
      }
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const hy = h * 0.68;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, hy);
      ctx.clip();
      disc(ctx, w / 2, hy + s * 0.05 - s * 0.05 * Math.sin(t * 0.9), s * 0.22);
      ctx.restore();
    },
  },
  /** An open book whose page keeps turning: studies being paid for. */
  education: {
    animated: true,
    still: 0.6,
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      const cx = w / 2;
      const cy = h * 0.55;
      ctx.globalAlpha = 0.85;
      page(ctx, cx - s * 0.02, cy, -s * 0.42, s * 0.62, 0, true);
      ctx.globalAlpha = 0.5;
      page(ctx, cx + s * 0.02, cy, s * 0.42, s * 0.62, 0, true);
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const turn = easeInOut(((t * 0.42) % 1.3) / 1);
      const reach = Math.cos(turn * Math.PI) * s * 0.42;
      page(ctx, w / 2, h * 0.55, reach, s * 0.62, Math.sin(turn * Math.PI) * s * 0.12);
    },
  },
  /** A rising path with a point climbing it: money growing toward a target. */
  investments: {
    animated: true,
    still: 2.6,
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(ox + s * 0.06, oy + s * 0.88, s * 0.88, Math.max(1, s * 0.04));
      ctx.globalAlpha = 0.42;
      ctx.lineJoin = "round";
      for (let i = 1; i < RISING.length; i += 1) {
        const [x1, y1] = RISING[i - 1];
        const [x2, y2] = RISING[i];
        line(ctx, ox + x1 * s, oy + y1 * s, ox + x2 * s, oy + y2 * s, Math.max(0.9, s * 0.06));
      }
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      const head = easeInOut(((t * 0.32) % 1.25) / 1);
      const steps = 30;
      let [px, py] = RISING[0];
      for (let k = 1; k <= Math.round(steps * head); k += 1) {
        const [x, y] = along(RISING, k / steps);
        line(ctx, ox + px * s, oy + py * s, ox + x * s, oy + y * s, Math.max(1, s * 0.07));
        [px, py] = [x, y];
      }
      const [hx, hy] = along(RISING, head);
      disc(ctx, ox + hx * s, oy + hy * s, s * 0.09);
    },
  },
  /** A block with a second block growing beside it: a business adding capacity. */
  business_expansion: {
    animated: true,
    still: 2,
    ink: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const cam: Camera = { cx: w / 2, cy: h * 0.5, focal: s * 1.3 };
      ctx.globalAlpha = 0.35;
      ctx.fillRect(w / 2 - s * 0.46, h * 0.5 + s * 0.31, s * 0.92, Math.max(1, s * 0.05));
      ctx.globalAlpha = 1;
      drawSolid(ctx, CUBE, { center: [-0.5, -0.04, 4], size: 0.5, rot: [0.45, 0.62 + Math.sin(t * 0.5) * 0.12, 0], cam, floor: 0.32 });
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const cam: Camera = { cx: w / 2, cy: h * 0.5, focal: s * 1.3 };
      const grow = easeOut(((t * 0.38) % 1.4) / 0.9);
      const size = 0.08 + 0.3 * grow;
      drawSolid(ctx, CUBE, { center: [0.62, 0.46 - size, 4], size, rot: [0.45, 0.62 + Math.sin(t * 0.5) * 0.12, 0], cam, floor: 0.45 });
    },
  },
  /** A canopy holding off steady rain: a reserve for the unexpected. */
  emergency_fund: {
    animated: true,
    still: 0.7,
    ink: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const cx = w / 2;
      const cy = h * 0.42;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 11; i += 1) {
        const x = cx + (hash(i + 1) - 0.5) * s * 1.05;
        const y = (((t * 0.7 + hash(i + 7)) % 1) * 1.2 - 0.15) * h;
        if (Math.abs(x - cx) < s * 0.42 && y > cy - s * 0.1) continue;
        line(ctx, x, y, x - s * 0.03, y + s * 0.12, Math.max(0.8, s * 0.035));
      }
      ctx.globalAlpha = 0.85;
      line(ctx, cx, cy, cx, cy + s * 0.4, Math.max(0.9, s * 0.05));
      ctx.lineWidth = Math.max(0.9, s * 0.05);
      ctx.beginPath();
      ctx.arc(cx - s * 0.07, cy + s * 0.4, s * 0.07, 0, Math.PI);
      ctx.stroke();
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      const cx = w / 2;
      const cy = h * 0.42;
      ctx.save();
      ctx.translate(cx, cy + s * 0.4);
      ctx.rotate(Math.sin(t * 1.1) * 0.06);
      ctx.translate(-cx, -(cy + s * 0.4));
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.42, Math.PI, 0);
      for (let k = 2; k >= 0; k -= 1) {
        const x = cx - s * 0.42 + (k + 0.5) * ((s * 0.84) / 3);
        ctx.arc(x, cy, (s * 0.84) / 6, 0, Math.PI, true);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
  },
  /** Two meshed gears turning: a machine or vehicle to buy. */
  equipment_purchase: {
    animated: true,
    still: 0.4,
    ink: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      ctx.globalAlpha = 0.6;
      gear(ctx, w / 2 + s * 0.27, h / 2 - s * 0.2, s * 0.2, 6, -t * 0.9 * (8 / 6) + 0.3);
    },
    accent: (ctx, w, h, t) => {
      const s = Math.min(w, h);
      gear(ctx, w / 2 - s * 0.1, h / 2 + s * 0.08, s * 0.34, 8, t * 0.9);
    },
  },
};

/* ------------------------------------------------------------------------------------------
 * Home section scenes
 * ---------------------------------------------------------------------------------------- */

/** Where each of the seven agents sits on its slowly turning ring, in screen space. */
function networkNodes(w: number, h: number, t: number) {
  const cam: Camera = { cx: w / 2, cy: h * 0.52, focal: Math.min(w * 0.42, h * 1.5) };
  return Array.from({ length: 7 }, (_, i) => {
    const a = t * 0.22 + (i / 7) * TAU;
    const world = rotate([Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1], -0.42, 0, 0);
    const center: V3 = [world[0], world[1], world[2] + 6];
    const [x, y, k] = project(center, cam);
    return { i, center, x, y, k, cam };
  });
}

/**
 * The orchestrator and its seven agents: a ring of blocks turning around one core, with
 * signals running out to each agent and back. One agent at a time is lit in violet.
 */
export const agentNetwork: DotShape = {
  animated: true,
  still: 2,
  ink: (ctx, w, h, t) => {
    const nodes = networkNodes(w, h, t);
    const cam = nodes[0].cam;
    const [cx, cy] = project([0, 0, 6], cam);
    const lit = Math.floor(t / 1.6) % 7;
    ctx.strokeStyle = "#000";
    nodes.forEach((n) => {
      ctx.globalAlpha = 0.18 + 0.25 * clamp01((8.6 - n.center[2]) / 5.2);
      line(ctx, cx, cy, n.x, n.y, 0.7);
    });
    ctx.globalAlpha = 1;
    const far = nodes.filter((n) => n.center[2] > 6).sort((a, b) => b.center[2] - a.center[2]);
    const near = nodes.filter((n) => n.center[2] <= 6).sort((a, b) => b.center[2] - a.center[2]);
    const block = (n: (typeof nodes)[number]) => {
      if (n.i === lit) return;
      drawSolid(ctx, CUBE, { center: n.center, size: 0.24, rot: [t * 0.5 + n.i, t * 0.4 + n.i, 0], cam, floor: 0.2, strength: 0.85 });
    };
    far.forEach(block);
    drawSolid(ctx, OCTAHEDRON, { center: [0, 0, 6], size: 0.6, rot: [0.3, t * 0.35, 0], cam, floor: 0.25, strength: 0.9 });
    near.forEach(block);
  },
  accent: (ctx, w, h, t) => {
    const nodes = networkNodes(w, h, t);
    const cam = nodes[0].cam;
    const [cx, cy] = project([0, 0, 6], cam);
    const lit = Math.floor(t / 1.6) % 7;
    const node = nodes[lit];
    drawSolid(ctx, CUBE, { center: node.center, size: 0.28, rot: [t * 0.5 + lit, t * 0.4 + lit, 0], cam, floor: 0.45 });
    nodes.forEach((n) => {
      const s = (t * 0.45 + n.i / 7) % 1;
      const out = s < 0.5 ? s * 2 : 2 - s * 2;
      disc(ctx, cx + (n.x - cx) * out, cy + (n.y - cy) * out, 1.1);
    });
  },
};

/** A quiet sheet of evidence records, shimmering; the lens does the work. */
export const evidenceGrid: DotShape = {
  animated: true,
  still: 0,
  inkField: (x, y, w, h, t) => 0.1 + 0.07 * (0.5 + 0.5 * Math.sin(x * 0.35 + y * 0.2 - t * 1.6)),
};

/**
 * A rolling terrain running to a horizon, with one violet point where it meets the sky:
 * many possible paths, one decision.
 */
export const decisionTerrain: DotShape = {
  animated: true,
  still: 3,
  inkField: (x, y, w, h, t) => {
    const v = y / h;
    if (v < 0.3) return 0;
    const depth = 1 / (v - 0.24);
    const u = (x / w - 0.5) * depth * 5;
    const z = depth * 3.2 - t * 0.9;
    const height = Math.sin(u * 0.9 + Math.sin(z * 0.55) * 1.2) * Math.cos(z * 0.85 + u * 0.25);
    return Math.pow(0.5 + 0.5 * height, 2.6) * clamp01((v - 0.3) / 0.3) * 0.95;
  },
  accent: (ctx, w, h, t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.8);
    disc(ctx, w / 2, h * 0.27, Math.min(w, h) * (0.035 + pulse * 0.012));
    ctx.globalAlpha = 0.5 * (1 - pulse);
    ring(ctx, w / 2, h * 0.27, Math.min(w, h) * (0.06 + pulse * 0.05), 0.8);
  },
};

/* ------------------------------------------------------------------------------------------
 * Advisor orb: a sphere of dots laid out on a Fibonacci spiral, turning slowly, with a violet
 * band round its equator. While the advisor is thinking it spins faster, twists into a swirl
 * and ripples from pole to pole; it eases back to the idle spin when the answer arrives.
 * Each orb keeps its own spin, so make one per field with createAdvisorOrb().
 * ---------------------------------------------------------------------------------------- */

const ORB_POINTS = 80;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const ORB_SPHERE: V3[] = Array.from({ length: ORB_POINTS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / ORB_POINTS;
  const r = Math.sqrt(1 - y * y);
  const a = i * GOLDEN_ANGLE;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

export interface AdvisorOrb {
  shape: DotShape;
  /** True while an answer is on its way: faster swirl and a ripple. */
  setThinking: (thinking: boolean) => void;
}

export function createAdvisorOrb(): AdvisorOrb {
  let thinking = false;
  let energy = 0;
  let spin = 0;
  let lastT = -1;
  let frameT = Number.NaN;
  let points: { x: number; y: number; r: number; tone: number; band: boolean }[] = [];

  const frame = (w: number, h: number, t: number) => {
    if (t === frameT && points.length) return points;
    frameT = t;
    const dt = lastT < 0 ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    energy += ((thinking ? 1 : 0) - energy) * Math.min(1, dt * 3);
    spin += dt * (0.32 + 1.9 * energy);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.38;
    const tilt = 0.42 + Math.sin(t * 0.35) * 0.06;
    points = ORB_SPHERE.map(([x, y, z]) => {
      const polar = Math.acos(y);
      const swell = 1 + energy * 0.1 * Math.sin(polar * 5 - t * 7);
      const twist = energy * 1.6 * y * Math.sin(t * 1.4);
      const [rx, ry, rz] = rotate([x * swell, y * swell, z * swell], tilt, spin + twist);
      const near = (1 - rz) / 2; // 1 at the front, 0 at the back
      const scale = radius * (3.2 / (3.2 + rz));
      return {
        x: cx + rx * scale,
        y: cy + ry * scale,
        r: 0.5 + 0.42 * near,
        tone: 0.35 + 0.65 * near,
        band: Math.abs(y) < 0.17,
      };
    });
    return points;
  };

  const paint = (band: boolean): Paint => (ctx, w, h, t) => {
    const lift = band ? 0.15 + 0.25 * energy : 0;
    for (const point of frame(w, h, t)) {
      if (point.band !== band) continue;
      ctx.fillStyle = `rgba(0,0,0,${clamp01(point.tone + lift)})`;
      disc(ctx, point.x, point.y, point.r * (band ? 1.1 : 1));
    }
  };

  return {
    shape: { animated: true, still: 1.4, ink: paint(false), accent: paint(true) },
    setThinking: (value) => {
      thinking = value;
    },
  };
}
