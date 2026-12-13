"use client";

import { useState } from "react";
import { DotField } from "@/components/dots/dot-field";
import { sevenSignals } from "@/components/dots/shapes";
import styles from "./home.module.css";

/**
 * Home hero visual: seven signals registering into one structure. The only ambient motion in
 * Nexora (a 6px drift over 8s), with a visible pause control (WCAG 2.2.2). Reduced motion
 * shows it still.
 */
export function HeroDots() {
  const [paused, setPaused] = useState(false);
  return (
    <div className={styles.heroVisual}>
      <DotField shape={sevenSignals} shapeKey="seven-signals" cell={10} ambient paused={paused} />
      <button
        type="button"
        className={styles.pause}
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? "Play animation" : "Pause animation"}
      </button>
    </div>
  );
}
