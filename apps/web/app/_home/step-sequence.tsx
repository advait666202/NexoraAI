"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DotField } from "@/components/dots/dot-field";
import { stageIcons } from "@/components/dots/shapes";
import { MOTION_QUERIES } from "@/lib/gsap";
import { WORKFLOW } from "@/lib/workflow";
import styles from "./home.module.css";

const STEP_MS = 3200;

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERIES.reduced);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * "How Nexora works": the nine steps of the agent workflow. On the home page the highlight
 * walks through the steps (a progress bar fills on the active one); every step's text is
 * always visible. There is a pause control, and reduced motion turns the walk off.
 */
export function StepSequence() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(MOTION_QUERIES.reduced).matches,
    () => false,
  );
  const running = !paused && !reduced;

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
      <ol className={styles.stepGrid}>
        {WORKFLOW.map((step, index) => {
          const current = running && index === active;
          return (
            <li key={step.title} className={styles.step} data-active={current ? "" : undefined}>
              <span className={styles.stepBar} aria-hidden="true">
                <span key={current ? `run-${active}` : "idle"} style={{ animationDuration: `${STEP_MS}ms` }} />
              </span>
              <h3 className={styles.stepTitle}>
                <span className="num">{index + 1}.</span> {step.title}
              </h3>
              <p className={styles.stepLine}>{step.line}</p>
              <div className={styles.stepIcon}>
                <DotField shape={stageIcons[step.icon]} shapeKey={step.icon} cell={7} />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
