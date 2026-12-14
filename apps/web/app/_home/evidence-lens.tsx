"use client";

import { useEffect, useRef, useState } from "react";
import { DotField, type LensPoint } from "@/components/dots/dot-field";
import { evidenceGrid } from "@/components/dots/shapes";
import { gsap } from "@/lib/gsap";
import { useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import styles from "./home.module.css";

/** The kinds of evidence a run saves today (docs/data-sources.md); none is shown as live prices. */
const SOURCES = [
  { label: "Synthetic price series", x: 0.13, y: 0.34 },
  { label: "World Bank inflation", x: 0.35, y: 0.7 },
  { label: "Engine calculations", x: 0.52, y: 0.3 },
  { label: "NewsData.io headlines", x: 0.69, y: 0.68 },
  { label: "Bayanat records, planned", x: 0.87, y: 0.36 },
];

const HOLD = 1.7;
const TRAVEL = 1.05;

/**
 * A sheet of evidence records with a lens that travels from source to source, swelling the
 * dots under it into violet. Hovering takes the lens over: it follows the pointer and the
 * nearest source lights. The global pause stops the tour; reduced motion holds the lens on
 * the first source. Every source is also a plain list item.
 */
export function EvidenceLens() {
  const bandRef = useRef<HTMLDivElement>(null);
  const lens = useRef<LensPoint | null>({ x: SOURCES[0].x, y: SOURCES[0].y, radius: 9, strength: 0 });
  const tour = useRef<gsap.core.Timeline | null>(null);
  const hovering = useRef(false);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const paused = useMotionPaused();
  const reduced = useReducedMotion();

  const pausedRef = useRef(paused);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const point = lens.current;
    if (!point) return;
    if (reduced) {
      Object.assign(point, { x: SOURCES[0].x, y: SOURCES[0].y, strength: 1 });
      return;
    }
    const build = (from: number) => {
      tour.current?.kill();
      const timeline = gsap.timeline({ repeat: -1 });
      for (let k = 1; k <= SOURCES.length; k += 1) {
        const index = (from + k) % SOURCES.length;
        timeline
          .to(point, { x: SOURCES[index].x, y: SOURCES[index].y, duration: TRAVEL, ease: "power3.inOut" }, `+=${HOLD}`)
          .call(() => setActive(index), undefined, `-=${TRAVEL * 0.35}`);
      }
      tour.current = timeline;
      return timeline;
    };
    gsap.to(point, { strength: 1, duration: 0.9, ease: "power2.out", delay: 0.4 });
    build(0);

    const band = bandRef.current;
    if (!band) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = band.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (!hovering.current) {
        hovering.current = true;
        tour.current?.pause();
      }
      gsap.to(point, { x, y, duration: 0.45, ease: "power3.out", overwrite: "auto" });
      let nearest = 0;
      SOURCES.forEach((s, i) => {
        if (Math.hypot(s.x - x, s.y - y) < Math.hypot(SOURCES[nearest].x - x, SOURCES[nearest].y - y)) nearest = i;
      });
      setActive(nearest);
    };
    const onLeave = () => {
      hovering.current = false;
      const timeline = build(activeRef.current);
      gsap.to(point, {
        x: SOURCES[activeRef.current].x,
        y: SOURCES[activeRef.current].y,
        duration: 0.6,
        ease: "power3.inOut",
      });
      if (pausedRef.current) timeline.pause();
    };
    band.addEventListener("pointermove", onMove);
    band.addEventListener("pointerleave", onLeave);
    return () => {
      band.removeEventListener("pointermove", onMove);
      band.removeEventListener("pointerleave", onLeave);
      tour.current?.kill();
      gsap.killTweensOf(point);
    };
  }, [reduced]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) tour.current?.pause();
    else if (!hovering.current) tour.current?.resume();
  }, [paused]);

  return (
    <div className={styles.lensBlock}>
      <div ref={bandRef} className={styles.lensBand}>
        <DotField shape={evidenceGrid} shapeKey="evidence" cell={13} intro="rise" introDuration={1.3} lens={lens} lensAccent />
        <ul className={styles.lensLabels} aria-label="Evidence the research agents gather">
          {SOURCES.map((source, i) => (
            <li
              key={source.label}
              className={styles.lensLabel}
              data-active={i === active ? "" : undefined}
              style={{ left: `${source.x * 100}%`, top: `${source.y * 100}%` }}
            >
              {source.label}
            </li>
          ))}
        </ul>
      </div>
      <p className={styles.lensCaption} data-reveal="up">
        Every fact is saved with its source, its link and the time it was retrieved.
      </p>
    </div>
  );
}
