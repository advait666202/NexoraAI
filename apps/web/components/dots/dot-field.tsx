"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { MOTION_QUERIES } from "@/lib/gsap";
import { useMotionPaused } from "@/lib/motion-pref";
import { useTheme } from "@/lib/theme";
import type { DotShape, Pointer } from "./shapes";
import styles from "./dots.module.css";

export type DotIntro = "converge" | "rise" | "sweep" | "none";

/** A lens another component steers: x and y from 0 to 1 across the field, radius in dots. */
export interface LensPoint {
  x: number;
  y: number;
  radius: number;
  strength: number;
}

interface DotFieldProps {
  /** What to draw: layers painted onto a grid where one pixel is one dot. */
  shape: DotShape;
  /** Changing the key morphs the dots from the old picture to the new one. */
  shapeKey: string;
  /** Dot pitch in CSS pixels. */
  cell?: number;
  /** How the dots arrive the first time the field comes into view. */
  intro?: DotIntro;
  /** Seconds the arrival takes. */
  introDuration?: number;
  /** A lens follows a fine pointer: dots swell and part around it. */
  interactive?: boolean;
  /** A lens driven from outside (the evidence grid). */
  lens?: MutableRefObject<LensPoint | null>;
  /** Dots inside the lens turn violet. */
  lensAccent?: boolean;
  /** False holds an animated scene on its current frame. */
  running?: boolean;
  className?: string;
}

interface Live {
  paused: boolean;
  running: boolean;
  interactive: boolean;
  lens?: MutableRefObject<LensPoint | null>;
  lensAccent: boolean;
  intro: DotIntro;
  introDuration: number;
}

const MORPH_SECONDS = 0.75;
const reducedMotion = () => window.matchMedia(MOTION_QUERIES.reduced).matches;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Reads the dot colours from the CSS tokens through a probe, so themes just work. */
function readColours(host: HTMLElement) {
  const probe = document.createElement("span");
  probe.style.display = "none";
  host.appendChild(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const colours = { base: read("--dot-base"), ink: read("--dot-ink"), accent: read("--dot-accent") };
  probe.remove();
  return colours;
}

/**
 * The halftone renderer. Plain closures rather than React state: it runs at frame rate and
 * only while the field is on screen, the tab is visible and something is moving.
 */
function createEngine(
  host: HTMLDivElement,
  canvas: HTMLCanvasElement,
  cell: number,
  shapeRef: MutableRefObject<DotShape>,
  liveRef: MutableRefObject<Live>,
) {
  const ctx = canvas.getContext("2d")!;
  const scratch = document.createElement("canvas");
  const sctx = scratch.getContext("2d", { willReadFrequently: true })!;

  let cols = 0;
  let rows = 0;
  let width = 0;
  let height = 0;
  let offX = 0;
  let offY = 0;
  let ink = new Float32Array(0);
  let accent = new Float32Array(0);
  let fromInk = new Float32Array(0);
  let fromAccent = new Float32Array(0);
  let shownInk = new Float32Array(0);
  let shownAccent = new Float32Array(0);
  let ox = new Float32Array(0);
  let oy = new Float32Array(0);
  let delay = new Float32Array(0);
  let jx = new Float32Array(0);
  let jy = new Float32Array(0);
  let colours = readColours(host);

  let sceneT = 0;
  let last = performance.now();
  let raf = 0;
  let visible = false;
  let needsSample = true;
  let introStart = -1;
  const introPending = liveRef.current.intro !== "none" && !reducedMotion();
  let morphStart = -1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, active: 0, target: 0 };

  const introSeconds = () => liveRef.current.introDuration;
  const introRunning = (now: number) =>
    introStart >= 0 && (now - introStart) / 1000 < introSeconds() * 1.45;
  const morphRunning = (now: number) => morphStart >= 0 && (now - morphStart) / 1000 < MORPH_SECONDS * 1.35;

  function seed() {
    const n = cols * rows;
    ox = new Float32Array(n);
    oy = new Float32Array(n);
    delay = new Float32Array(n);
    jx = new Float32Array(n);
    jy = new Float32Array(n);
    const mode = liveRef.current.intro;
    const diag = Math.hypot(width, height) / 2 || 1;
    for (let i = 0; i < n; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const hx = offX + col * cell;
      const hy = offY + row * cell;
      const a = Math.random() * Math.PI * 2;
      jx[i] = Math.cos(a);
      jy[i] = Math.sin(a);
      if (mode === "rise") {
        ox[i] = (Math.random() - 0.5) * cell * 5;
        oy[i] = height * (0.35 + Math.random() * 0.5);
        delay[i] = (col / cols) * 0.4 + Math.random() * 0.12;
      } else if (mode === "sweep") {
        ox[i] = -(hx + cell * (2 + Math.random() * 8));
        oy[i] = (Math.random() - 0.5) * cell * 3;
        delay[i] = (col / cols) * 0.45 + Math.random() * 0.08;
      } else {
        // Converge: every dot starts somewhere random and finds its place, centre first.
        ox[i] = Math.random() * width - hx;
        oy[i] = Math.random() * height - hy;
        delay[i] = (Math.hypot(hx - width / 2, hy - height / 2) / diag) * 0.3 + Math.random() * 0.18;
      }
    }
  }

  function rebuild() {
    const rect = host.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    const nextCols = Math.max(1, Math.floor(width / cell));
    const nextRows = Math.max(1, Math.floor(height / cell));
    offX = (width - nextCols * cell) / 2 + cell / 2;
    offY = (height - nextRows * cell) / 2 + cell / 2;
    if (nextCols !== cols || nextRows !== rows) {
      cols = nextCols;
      rows = nextRows;
      scratch.width = cols;
      scratch.height = rows;
      const n = cols * rows;
      ink = new Float32Array(n);
      accent = new Float32Array(n);
      fromInk = new Float32Array(n);
      fromAccent = new Float32Array(n);
      shownInk = new Float32Array(n);
      shownAccent = new Float32Array(n);
      seed();
    }
    needsSample = true;
  }

  function sample(looping: boolean) {
    const shape = shapeRef.current;
    const t = reducedMotion() || (!looping && sceneT === 0) ? (shape.still ?? 0) : sceneT;
    const p: Pointer = { x: (pointer.x - offX) / cell, y: (pointer.y - offY) / cell, active: pointer.active };
    const read = (layer: DotShape["ink"], out: Float32Array) => {
      if (!layer) {
        out.fill(0);
        return;
      }
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalAlpha = 1;
      sctx.globalCompositeOperation = "source-over";
      sctx.clearRect(0, 0, cols, rows);
      sctx.save();
      sctx.fillStyle = "#000";
      sctx.strokeStyle = "#000";
      layer(sctx, cols, rows, t, p);
      sctx.restore();
      const data = sctx.getImageData(0, 0, cols, rows).data;
      for (let i = 0; i < out.length; i += 1) out[i] = data[i * 4 + 3] / 255;
    };
    read(shape.ink, ink);
    read(shape.accent, accent);
    if (shape.inkField) {
      for (let i = 0; i < ink.length; i += 1) {
        const value = shape.inkField(i % cols, Math.floor(i / cols), cols, rows, t);
        if (value > ink[i]) ink[i] = Math.min(1, value);
      }
    }
  }

  function draw(now: number) {
    const live = liveRef.current;
    const dpr = canvas.width / Math.max(1, width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // Not yet seen: nothing is drawn, so the arrival is the first thing anyone sees.
    if (introPending && introStart < 0) return;

    const reduced = reducedMotion();
    const introT = introStart < 0 ? Infinity : (now - introStart) / 1000;
    const introDur = introSeconds() * 0.75;
    const introOn = introT < introSeconds() * 1.45;
    const morphT = morphStart < 0 ? Infinity : (now - morphStart) / 1000;
    const morphOn = morphT < MORPH_SECONDS * 1.35;

    const maxR = cell * 0.48;
    const baseR = cell * 0.11;
    const pr = cell * 7.5;
    const pointerOn = pointer.active > 0.01 && !reduced;
    const ext = live.lens?.current;
    const lensOn = !!ext && ext.strength > 0.01;
    const lx = ext ? ext.x * width : 0;
    const ly = ext ? ext.y * height : 0;
    const lr = ext ? ext.radius * cell : 1;

    const basePath = new Path2D();
    const inkPath = new Path2D();
    const accentPath = new Path2D();

    for (let row = 0, i = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1, i += 1) {
        let x = offX + col * cell;
        let y = offY + row * cell;
        let grow = 1;
        if (introOn) {
          const e = easeOutExpo(clamp01((introT - delay[i]) / introDur));
          x += ox[i] * (1 - e);
          y += oy[i] * (1 - e);
          grow = 0.12 + 0.88 * e;
        }
        let ti = ink[i];
        let ta = accent[i];
        if (morphOn) {
          const local = clamp01((morphT - delay[i] * 0.5) / MORPH_SECONDS);
          const m = easeInOut(local);
          ti = fromInk[i] + (ti - fromInk[i]) * m;
          ta = fromAccent[i] + (ta - fromAccent[i]) * m;
          const kick = Math.sin(Math.PI * local) * cell * 1.4;
          x += jx[i] * kick;
          y += jy[i] * kick;
        }
        shownInk[i] = ti;
        shownAccent[i] = ta;

        let lens = 0;
        if (pointerOn) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < pr) {
            const f = (1 - d / pr) ** 2 * pointer.active;
            lens = Math.max(lens, f);
            x += (dx / (d || 1)) * f * cell * 1.1;
            y += (dy / (d || 1)) * f * cell * 1.1;
          }
        }
        let lensTint = 0;
        if (lensOn && ext) {
          const dx = x - lx;
          const dy = y - ly;
          const d = Math.hypot(dx, dy);
          if (d < lr) {
            const f = (1 - d / lr) ** 1.6 * ext.strength;
            lens = Math.max(lens, f);
            lensTint = f;
            if (!reduced) {
              x += (dx / (d || 1)) * f * cell * 0.5;
              y += (dy / (d || 1)) * f * cell * 0.5;
            }
          }
        }

        const tone = Math.max(ti, ta);
        let r: number;
        let path: Path2D;
        if (live.lensAccent && lensTint > 0.16) {
          r = Math.max(baseR, maxR * Math.sqrt(Math.max(tone, lensTint * 0.92)));
          path = accentPath;
        } else if (tone < 0.04) {
          r = baseR * (1 + lens * 2.6);
          path = lens > 0.12 ? inkPath : basePath;
        } else {
          r = Math.max(baseR, maxR * Math.sqrt(tone)) * (1 + lens * 0.35);
          path = ta >= ti ? accentPath : inkPath;
        }
        r *= grow;
        if (r < 0.35) continue;
        if (r < 1.3) {
          path.rect(x - r, y - r, r * 2, r * 2);
        } else {
          path.moveTo(x + r, y);
          path.arc(x, y, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fillStyle = colours.base;
    ctx.fill(basePath);
    ctx.fillStyle = colours.ink;
    ctx.fill(inkPath);
    ctx.fillStyle = colours.accent;
    ctx.fill(accentPath);
  }

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const live = liveRef.current;
    const shape = shapeRef.current;
    const reduced = reducedMotion();
    const looping = !!shape.animated && live.running && !live.paused && !reduced && visible && !document.hidden;
    if (looping) {
      sceneT += dt;
      needsSample = true;
    }
    pointer.x += (pointer.tx - pointer.x) * 0.22;
    pointer.y += (pointer.ty - pointer.y) * 0.22;
    pointer.active += (pointer.target - pointer.active) * 0.12;
    if (pointer.active < 0.002 && pointer.target === 0) pointer.active = 0;
    if (pointer.active > 0 && shape.animated) needsSample = true;
    if (needsSample) {
      sample(looping);
      needsSample = false;
    }
    draw(now);
    const lensOn = (live.lens?.current?.strength ?? 0) > 0.001;
    const busy =
      looping || introRunning(now) || morphRunning(now) || pointer.active > 0 || pointer.target > 0 || lensOn;
    if (busy && visible && !document.hidden) raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  const visibility = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && introPending && introStart < 0) introStart = performance.now();
      if (visible) wake();
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  visibility.observe(host);

  const resize = new ResizeObserver(() => {
    rebuild();
    wake();
  });
  resize.observe(host);

  const finePointer = window.matchMedia("(pointer: fine)");
  const onPointerMove = (event: PointerEvent) => {
    if (!liveRef.current.interactive || !finePointer.matches || reducedMotion()) return;
    const rect = host.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const inside = x > -40 && y > -40 && x < rect.width + 40 && y < rect.height + 40;
    if (inside) {
      if (pointer.active < 0.02) {
        pointer.x = x;
        pointer.y = y;
      }
      pointer.tx = x;
      pointer.ty = y;
    }
    const target = inside ? 1 : 0;
    if (target !== pointer.target || inside) {
      pointer.target = target;
      wake();
    }
  };
  const onPointerLeave = () => {
    pointer.target = 0;
    wake();
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  const onVisibility = () => {
    if (!document.hidden) wake();
  };
  document.addEventListener("visibilitychange", onVisibility);

  rebuild();

  return {
    wake,
    morph() {
      if (reducedMotion() || (introPending && introStart < 0)) {
        needsSample = true;
        wake();
        return;
      }
      fromInk.set(shownInk);
      fromAccent.set(shownAccent);
      morphStart = performance.now();
      needsSample = true;
      wake();
    },
    refreshColours() {
      colours = readColours(host);
      wake();
    },
    destroy() {
      cancelAnimationFrame(raf);
      visibility.disconnect();
      resize.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}

type Engine = ReturnType<typeof createEngine>;

/**
 * Halftone dot field: Nexora's illustration language (docs/interactive-direction.md 2.2).
 * Animated scenes play like film while on screen; dots fly in the first time a field is
 * seen and jump into place when the picture changes. One site-wide pause stops every loop,
 * and reduced motion shows a still, complete frame. Purely visual: always aria-hidden.
 */
export function DotField({
  shape,
  shapeKey,
  cell = 9,
  intro = "converge",
  introDuration = 1.2,
  interactive = false,
  lens,
  lensAccent = false,
  running = true,
  className,
}: DotFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const theme = useTheme();
  const paused = useMotionPaused();

  const shapeRef = useRef(shape);
  const liveRef = useRef<Live>({ paused, running, interactive, lens, lensAccent, intro, introDuration });

  useEffect(() => {
    shapeRef.current = shape;
    engineRef.current?.wake();
  }, [shape]);

  useEffect(() => {
    liveRef.current = { paused, running, interactive, lens, lensAccent, intro, introDuration };
    engineRef.current?.wake();
  }, [paused, running, interactive, lens, lensAccent, intro, introDuration]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const engine = createEngine(host, canvas, cell, shapeRef, liveRef);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [cell]);

  useEffect(() => {
    engineRef.current?.refreshColours();
  }, [theme]);

  const lastKey = useRef(shapeKey);
  useEffect(() => {
    if (lastKey.current === shapeKey) return;
    lastKey.current = shapeKey;
    engineRef.current?.morph();
  }, [shapeKey]);

  return (
    <div ref={hostRef} className={`${styles.field} ${className ?? ""}`} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}
