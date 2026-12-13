"use client";

import { useEffect, useRef } from "react";
import { MOTION, MOTION_QUERIES, gsap } from "@/lib/gsap";
import { useTheme } from "@/lib/theme";
import type { DotShape } from "./shapes";
import styles from "./dots.module.css";

interface DotFieldProps {
  /** What to draw. Each layer paints in black on a grid where one pixel is one dot. */
  shape: DotShape;
  /** Changing the key morphs the dots from the old shape to the new one. */
  shapeKey: string;
  /** Dot pitch in CSS pixels. */
  cell?: number;
  /**
   * Home page only: a slow vertical drift (at most 6px over 8s). Never on screens with
   * financial figures (design-spec 2.0, 8.1). Stops under reduced motion and off-screen.
   */
  ambient?: boolean;
  /** Freezes ambient drift (the visible pause control, WCAG 2.2.2). */
  paused?: boolean;
  className?: string;
}

interface Grid {
  cols: number;
  rows: number;
  ink: Float32Array;
  accent: Float32Array;
}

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

/** Rasterises each layer onto a cols x rows canvas and reads its alpha as dot intensity. */
function sample(shape: DotShape, cols: number, rows: number): Grid {
  const scratch = document.createElement("canvas");
  scratch.width = cols;
  scratch.height = rows;
  const ctx = scratch.getContext("2d", { willReadFrequently: true })!;
  const read = (layer: DotShape["ink"]) => {
    const out = new Float32Array(cols * rows);
    if (!layer) return out;
    ctx.clearRect(0, 0, cols, rows);
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.strokeStyle = "#000";
    layer(ctx, cols, rows);
    ctx.restore();
    const data = ctx.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < out.length; i += 1) out[i] = data[i * 4 + 3] / 255;
    return out;
  };
  return { cols, rows, ink: read(shape.ink), accent: read(shape.accent) };
}

/**
 * Halftone dot field: Nexora's illustration language (docs/interactive-direction.md 2.2).
 * Dot area follows tone. The dots assemble once when first seen and morph when the shape
 * changes, each with a small random delay, within 520ms (motion-spatial). Purely visual:
 * always aria-hidden, and every value it shows is also printed as text beside it.
 */
export function DotField({ shape, shapeKey, cell = 9, ambient = false, paused = false, className }: DotFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();

  // Mutable render state lives in one ref so effects can share it without re-rendering.
  const state = useRef({
    grid: null as Grid | null,
    fromInk: new Float32Array(0),
    fromAccent: new Float32Array(0),
    curInk: new Float32Array(0),
    curAccent: new Float32Array(0),
    delay: new Float32Array(0),
    progress: 1,
    drift: 0,
    visible: false,
    seen: false,
    colours: { base: "#ccc", ink: "#000", accent: "#000" },
    width: 0,
    height: 0,
    pendingKey: "",
  });

  const shapeRef = useRef(shape);
  const morphRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    shapeRef.current = shape;
  }, [shape]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const s = state.current;
    const ctx = canvas.getContext("2d")!;
    const reduced = () => window.matchMedia(MOTION_QUERIES.reduced).matches;
    let tween: gsap.core.Tween | null = null;
    let frame = 0;

    s.colours = readColours(host);

    const render = () => {
      const grid = s.grid;
      if (!grid) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.width, s.height);
      const offsetX = (s.width - grid.cols * cell) / 2 + cell / 2;
      const offsetY = (s.height - grid.rows * cell) / 2 + cell / 2 + s.drift;
      const maxR = cell * 0.48;
      const baseR = cell * 0.1;
      const t = s.progress;
      const inkPath = new Path2D();
      const accentPath = new Path2D();
      const basePath = new Path2D();
      for (let row = 0; row < grid.rows; row += 1) {
        for (let col = 0; col < grid.cols; col += 1) {
          const i = row * grid.cols + col;
          // Each dot resolves on its own slightly offset schedule, then holds still.
          const local = Math.min(1, Math.max(0, (t - s.delay[i]) / (1 - 0.35)));
          const eased = 1 - Math.pow(1 - local, 3);
          const ink = s.fromInk[i] + (grid.ink[i] - s.fromInk[i]) * eased;
          const accent = s.fromAccent[i] + (grid.accent[i] - s.fromAccent[i]) * eased;
          s.curInk[i] = ink;
          s.curAccent[i] = accent;
          const x = offsetX + col * cell;
          const y = offsetY + row * cell;
          const tone = Math.max(ink, accent);
          if (tone < 0.04) {
            basePath.moveTo(x + baseR, y);
            basePath.arc(x, y, baseR, 0, Math.PI * 2);
            continue;
          }
          const r = Math.max(baseR, maxR * Math.sqrt(tone));
          const path = accent >= ink ? accentPath : inkPath;
          path.moveTo(x + r, y);
          path.arc(x, y, r, 0, Math.PI * 2);
        }
      }
      ctx.fillStyle = s.colours.base;
      ctx.fill(basePath);
      ctx.fillStyle = s.colours.ink;
      ctx.fill(inkPath);
      ctx.fillStyle = s.colours.accent;
      ctx.fill(accentPath);
    };

    const startMorph = () => {
      tween?.kill();
      if (reduced()) {
        s.progress = 1;
        render();
        return;
      }
      s.progress = 0;
      tween = gsap.to(s, { progress: 1, duration: MOTION.chapter, ease: "none", onUpdate: render });
    };

    const rebuild = (morph: boolean) => {
      const rect = host.getBoundingClientRect();
      s.width = rect.width;
      s.height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const cols = Math.max(1, Math.floor(rect.width / cell));
      const rows = Math.max(1, Math.floor(rect.height / cell));
      const sizeChanged = !s.grid || s.grid.cols !== cols || s.grid.rows !== rows;
      const next = sample(shapeRef.current, cols, rows);
      if (sizeChanged) {
        s.fromInk = new Float32Array(cols * rows);
        s.fromAccent = new Float32Array(cols * rows);
        s.curInk = new Float32Array(cols * rows);
        s.curAccent = new Float32Array(cols * rows);
        s.delay = Float32Array.from({ length: cols * rows }, () => Math.random() * 0.35);
      } else {
        s.fromInk = s.curInk.slice();
        s.fromAccent = s.curAccent.slice();
      }
      s.grid = next;
      if (morph && s.seen) startMorph();
      else if (s.seen) {
        s.progress = 1;
        render();
      } else render();
    };

    // First sight: the dots assemble once (8.5: content never appears only while scrolling;
    // the shape is complete after 520ms and stays).
    const visibility = new IntersectionObserver(
      ([entry]) => {
        s.visible = entry.isIntersecting;
        if (entry.isIntersecting && !s.seen) {
          s.seen = true;
          startMorph();
        }
      },
      { threshold: 0.15 },
    );
    visibility.observe(host);

    const resize = new ResizeObserver(() => rebuild(false));
    resize.observe(host);

    // Interaction finishes choreography at once (8.1).
    const finish = () => {
      if (tween?.isActive()) tween.progress(1);
    };
    window.addEventListener("pointerdown", finish, { passive: true });
    window.addEventListener("keydown", finish);

    const ambientLoop = (time: number) => {
      frame = requestAnimationFrame(ambientLoop);
      if (!s.visible || hostRef.current?.dataset.paused === "true") return;
      s.drift = Math.sin((time / 8000) * Math.PI * 2) * 3; // 6px peak to peak over 8s
      render();
    };
    if (ambient && !reduced()) frame = requestAnimationFrame(ambientLoop);

    morphRef.current = () => rebuild(true);
    const morphSlot = morphRef;

    return () => {
      tween?.kill();
      cancelAnimationFrame(frame);
      visibility.disconnect();
      resize.disconnect();
      window.removeEventListener("pointerdown", finish);
      window.removeEventListener("keydown", finish);
      morphSlot.current = null;
    };
  }, [cell, ambient, theme]);

  // A new shape key morphs the existing dots into the new shape.
  useEffect(() => {
    const s = state.current;
    if (s.pendingKey && s.pendingKey !== shapeKey) morphRef.current?.();
    s.pendingKey = shapeKey;
  }, [shapeKey]);

  return (
    <div
      ref={hostRef}
      className={`${styles.field} ${className ?? ""}`}
      data-paused={paused ? "true" : "false"}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}
