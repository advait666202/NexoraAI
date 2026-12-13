"use client";

import { setMotionPaused, useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import styles from "./shell.module.css";

/**
 * Site-wide pause for every looping animation (WCAG 2.2.2). Hidden when the system already
 * asks for reduced motion, because nothing loops then.
 */
export function MotionToggle() {
  const paused = useMotionPaused();
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <button type="button" className={styles.motionToggle} aria-pressed={paused} onClick={() => setMotionPaused(!paused)}>
      {paused ? "Play motion" : "Pause motion"}
    </button>
  );
}
