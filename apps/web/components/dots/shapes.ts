/**
 * Nexora's own halftone subjects (docs/interactive-direction.md 2.2). Each layer paints in
 * black on a grid where one pixel becomes one dot; alpha becomes dot size. `ink` draws in
 * near-black, `accent` in Nexora violet. Drawings are original and abstract: no third-party
 * objects, logos or marks.
 */

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export interface DotShape {
  ink?: Paint;
  accent?: Paint;
}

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
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
};

/** A soft tonal fade so shapes read as lit objects rather than flat stamps. */
const fade = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, from = 1, to = 0.15) => {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, `rgba(0,0,0,${from})`);
  g.addColorStop(1, `rgba(0,0,0,${to})`);
  return g;
};

/** Stacked isometric planes: the shape of a plan being assembled. */
function planes(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, count: number) {
  for (let i = 0; i < count; i += 1) {
    const y = cy + (count / 2 - i) * size * 0.22;
    ctx.globalAlpha = 0.35 + (i / Math.max(1, count - 1)) * 0.65;
    ctx.beginPath();
    ctx.moveTo(cx - size, y);
    ctx.lineTo(cx, y - size * 0.45);
    ctx.lineTo(cx + size, y);
    ctx.lineTo(cx, y + size * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Home hero: seven signals (the seven agents) travelling in from different directions and
 * registering into one stacked structure (the plan the person reviews).
 */
export const sevenSignals: DotShape = {
  ink: (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.56;
    const s = Math.min(w, h);
    const starts: [number, number][] = [
      [0.02, 0.12],
      [0.0, 0.5],
      [0.06, 0.92],
      [0.5, 0.0],
      [0.96, 0.08],
      [1.0, 0.52],
      [0.94, 0.96],
    ];
    starts.forEach(([sx, sy], i) => {
      if (i === 4) return; // the accent signal is drawn on its own layer
      ctx.strokeStyle = fade(ctx, cx, cy, sx * w, sy * h, 0.9, 0.08);
      line(ctx, sx * w, sy * h, cx, cy, Math.max(1.2, s * 0.022));
    });
    ctx.fillStyle = "#000";
    planes(ctx, cx, cy, s * 0.2, 4);
  },
  accent: (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.56;
    const s = Math.min(w, h);
    ctx.strokeStyle = fade(ctx, cx, cy, w * 0.96, h * 0.08, 1, 0.1);
    line(ctx, w * 0.96, h * 0.08, cx, cy, Math.max(1.4, s * 0.026));
    // The top plane: the one the person reviews.
    const y = cy - s * 0.2 * 0.22 * 2;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.2, y);
    ctx.lineTo(cx, y - s * 0.09);
    ctx.lineTo(cx + s * 0.2, y);
    ctx.lineTo(cx, y + s * 0.09);
    ctx.closePath();
    ctx.fill();
  },
};

/** A target: the savings goal. */
export const goalTarget: DotShape = {
  ink: (ctx, w, h) => {
    const s = Math.min(w, h);
    ring(ctx, w / 2, h / 2, s * 0.42, s * 0.06);
    ctx.globalAlpha = 0.6;
    ring(ctx, w / 2, h / 2, s * 0.28, s * 0.06);
  },
  accent: (ctx, w, h) => {
    const s = Math.min(w, h);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, s * 0.13, 0, Math.PI * 2);
    ctx.fill();
  },
};

/** Rising steps: time. */
export const horizonSteps: DotShape = {
  ink: (ctx, w, h) => {
    const n = 7;
    const bw = w / (n * 1.5);
    for (let i = 0; i < n - 1; i += 1) {
      const bh = h * (0.18 + (i / n) * 0.62);
      ctx.globalAlpha = 0.45 + (i / n) * 0.5;
      ctx.fillRect(w * 0.06 + i * bw * 1.5, h * 0.9 - bh, bw, bh);
    }
  },
  accent: (ctx, w, h) => {
    const n = 7;
    const bw = w / (n * 1.5);
    const bh = h * 0.82;
    ctx.fillRect(w * 0.06 + (n - 1) * bw * 1.5, h * 0.9 - bh, bw, bh);
  },
};

/** Where you are today: one solid block (savings) and a run of monthly blocks. */
export const positionBlocks: DotShape = {
  ink: (ctx, w, h) => {
    ctx.fillStyle = fade(ctx, 0, h * 0.2, 0, h * 0.9, 1, 0.55);
    ctx.fillRect(w * 0.08, h * 0.25, w * 0.3, h * 0.6);
  },
  accent: (ctx, w, h) => {
    const cols = 4;
    const rows = 3;
    const bw = (w * 0.42) / (cols * 1.35);
    const bh = (h * 0.6) / (rows * 1.35);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.globalAlpha = 0.5 + ((r * cols + c) / (rows * cols)) * 0.5;
        ctx.fillRect(w * 0.5 + c * bw * 1.35, h * 0.25 + r * bh * 1.35, bw, bh);
      }
    }
  },
};

/** Three bands from calm to wide: risk comfort. The chosen band is the accent. */
export function riskBands(chosen: "cautious" | "balanced" | "bold" | ""): DotShape {
  const amp = { cautious: 0.05, balanced: 0.11, bold: 0.18 } as const;
  const order = ["cautious", "balanced", "bold"] as const;
  const wave = (ctx: CanvasRenderingContext2D, w: number, h: number, index: number, a: number) => {
    const y0 = h * (0.2 + index * 0.3);
    ctx.lineWidth = Math.max(1.2, h * 0.07);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 0.5) {
      const y = y0 + Math.sin((x / w) * Math.PI * 4) * a * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  return {
    ink: (ctx, w, h) =>
      order.forEach((level, i) => {
        if (level === chosen) return;
        ctx.globalAlpha = 0.55;
        wave(ctx, w, h, i, amp[level]);
      }),
    accent: chosen ? (ctx, w, h) => wave(ctx, w, h, order.indexOf(chosen), amp[chosen]) : undefined,
  };
}

/** Icons for the stages of the analysis (from the agent workflow). */
export const stageIcons: Record<string, DotShape> = {
  intake: goalTarget,
  profiling: {
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.36, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.86, s * 0.3, s * 0.22, 0, Math.PI, 0);
      ctx.fill();
    },
  },
  research: {
    ink: (ctx, w, h) => {
      // Three parallel sources feeding one line.
      [0.25, 0.5, 0.75].forEach((x, i) => {
        ctx.globalAlpha = 0.5 + i * 0.2;
        ctx.fillRect(w * x - w * 0.07, h * 0.15, w * 0.14, h * 0.5);
      });
      ctx.globalAlpha = 1;
      ctx.fillRect(w * 0.18, h * 0.74, w * 0.64, h * 0.1);
    },
  },
  quality_gate: {
    ink: (ctx, w, h) => {
      ctx.fillRect(w * 0.1, h * 0.2, w * 0.14, h * 0.62);
      ctx.fillRect(w * 0.76, h * 0.2, w * 0.14, h * 0.62);
    },
    accent: (ctx, w, h) => {
      ctx.globalAlpha = 0.85;
      ctx.fillRect(w * 0.3, h * 0.46, w * 0.4, h * 0.1);
    },
  },
  risk: {
    ink: (ctx, w, h) => {
      // A spread of outcomes: a fan of paths.
      for (let i = 0; i < 5; i += 1) {
        ctx.globalAlpha = 0.35 + i * 0.12;
        line(ctx, w * 0.1, h * 0.8, w * 0.9, h * (0.15 + i * 0.15), Math.max(1, h * 0.05));
      }
    },
  },
  portfolio: {
    ink: (ctx, w, h) => {
      ctx.fillStyle = "#000";
      planes(ctx, w / 2, h / 2, Math.min(w, h) * 0.36, 3);
    },
  },
  critic: {
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.lineWidth = s * 0.08;
      ctx.strokeRect(w / 2 - s * 0.32, h / 2 - s * 0.32, s * 0.64, s * 0.64);
    },
    accent: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.lineWidth = s * 0.1;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(w / 2 - s * 0.17, h / 2);
      ctx.lineTo(w / 2 - s * 0.03, h / 2 + s * 0.14);
      ctx.lineTo(w / 2 + s * 0.2, h / 2 - s * 0.14);
      ctx.stroke();
    },
  },
  approval: {
    ink: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.32, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.8, s * 0.28, s * 0.2, 0, Math.PI, 0);
      ctx.fill();
    },
    accent: (ctx, w, h) => {
      const s = Math.min(w, h);
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, s * 0.44, -Math.PI * 0.15, Math.PI * 0.15);
      ctx.stroke();
    },
  },
  report: {
    ink: (ctx, w, h) => {
      ctx.globalAlpha = 0.35;
      ctx.fillRect(w * 0.28, h * 0.12, w * 0.5, h * 0.72);
      ctx.globalAlpha = 1;
      ctx.fillRect(w * 0.22, h * 0.2, w * 0.5, h * 0.72);
    },
    accent: (ctx, w, h) => {
      ctx.fillRect(w * 0.3, h * 0.34, w * 0.34, h * 0.06);
      ctx.fillRect(w * 0.3, h * 0.5, w * 0.26, h * 0.06);
    },
  },
};

/**
 * Two estimate bars against a goal mark, drawn to scale on one axis. Lengths are drawing
 * geometry from API values; no number is derived or shown by this shape.
 */
export function outcomeBars(nominal: number, real: number, goal: number): DotShape {
  const max = Math.max(nominal, real, goal) * 1.08;
  return {
    ink: (ctx, w, h) => {
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, h * 0.14, (nominal / max) * w, h * 0.28);
      ctx.globalAlpha = 1;
      ctx.fillRect(0, h * 0.58, (real / max) * w, h * 0.28);
    },
    accent: (ctx, w, h) => {
      ctx.fillRect((goal / max) * w - Math.max(1, w * 0.006), 0, Math.max(1.5, w * 0.012), h);
    },
  };
}
