"use client";

import { useEffect, useState } from "react";
import { DotField } from "@/components/dots/dot-field";
import { stageIcons } from "@/components/dots/shapes";
import { useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import { WORKFLOW } from "@/lib/workflow";
import styles from "./home.module.css";

const STEP_MS = 3200;

/**
 * "How Nexora works": the nine steps of the agent workflow. Every step's icon plays its own
 * loop; the highlight walks through the steps while a bar fills on the active one. Every
 * step's text is always visible. The walkthrough has its own pause, follows the site-wide
 * pause, and is off under reduced motion.
 */
export function StepSequence() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const globalPaused = useMotionPaused();
  const reduced = useReducedMotion();
  const running = !paused && !globalPaused && !reduced;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % WORKFLOW.length), STEP_MS);
    return () => window.clearInterval(timer);
  }, [running]);

  return (
    <div className={styles.steps}>
      <div className={styles.stepsTools}>
        {!reduced ? (
          <button
            type="button"
            className={styles.pause}
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? "Play the walkthrough" : "Pause the walkthrough"}
          </button>
        ) : null}
      </div>
      <ol className={styles.stepGrid} data-reveal="items">
        {WORKFLOW.map((step, index) => {
          const current = running && index === active;
          return (
            <li key={step.title} className={styles.step} data-active={current ? "" : undefined} data-item="">
              <span className={styles.stepBar} aria-hidden="true">
                <span key={current ? `run-${active}` : "idle"} style={{ animationDuration: `${STEP_MS}ms` }} />
              </span>
              <h3 className={styles.stepTitle}>
                <span className="num">{index + 1}.</span> {step.title}
              </h3>
              <p className={styles.stepLine}>{step.line}</p>
              <div className={styles.stepIcon}>
                <DotField shape={stageIcons[step.icon]} shapeKey={step.icon} cell={7} intro="rise" introDuration={1} />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
