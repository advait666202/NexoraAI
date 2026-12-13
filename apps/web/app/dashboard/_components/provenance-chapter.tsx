"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Goal, PlanPreview } from "@/lib/api/types";
import { type FiguresFor, INPUTS_TITLE } from "@/lib/figures-for";
import { formatAmount, formatProbability, formatRate } from "@/lib/format";
import { MOTION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import { useTheme } from "@/lib/theme";
import { COLUMNS, EDGES, NODES, PLATE, VIEW, nodePosition, pathThrough } from "./provenance-model";
import type { DrawProgress } from "./provenance-scene";
import styles from "../dashboard.module.css";

// three.js loads only on the client, after the page, and only for this chapter.
const ProvenanceScene = dynamic(() => import("./provenance-scene"), { ssr: false, loading: () => null });

const RISK_LABEL = { cautious: "Cautious", balanced: "Balanced", bold: "Bold" } as const;

function subscribeNothing() {
  return () => {};
}

/** True in a browser that can draw WebGL; false on the server and where WebGL is blocked. */
function useWebGL(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => {
      try {
        const canvas = document.createElement("canvas");
        return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
      } catch {
        return false;
      }
    },
    () => false,
  );
}

/**
 * How the estimate is built: inputs and assumptions flowing through the engine to each
 * estimate. The HTML layer is the real content (labels, values, keyboard control) and stays
 * complete without WebGL; the 3D layer underneath draws the plates and paths.
 */
export function ProvenanceChapter({
  id,
  goal,
  preview,
  figuresFor,
}: {
  id: string;
  goal: Goal;
  preview: PlanPreview | null;
  figuresFor: FiguresFor;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const draw = useRef<DrawProgress>({ progress: 0 });
  const trace = useRef<DrawProgress>({ progress: 1 });
  const requestFrame = useRef<(() => void) | null>(null);
  const onFrameRequest = useCallback((request: (() => void) | null) => {
    requestFrame.current = request;
  }, []);
  const [selected, setSelected] = useState<string | null>(null);
  const webgl = useWebGL();
  const theme = useTheme();
  const highlight = useMemo(() => (selected ? pathThrough(selected) : null), [selected]);

  const shownGoal = preview?.goal ?? goal;
  const values: Record<string, string> = {
    target: formatAmount(shownGoal.target_amount),
    years: `${shownGoal.years} years`,
    savings: formatAmount(shownGoal.current_savings),
    monthly: formatAmount(shownGoal.monthly_saving),
    risk: RISK_LABEL[shownGoal.risk_comfort],
    rate: preview ? `${formatRate(preview.assumptions.annual_rate)} a year` : "Not returned yet",
    inflation: preview ? `${formatRate(preview.assumptions.inflation)} a year` : "Not returned yet",
    volatility: preview ? `${formatRate(preview.assumptions.volatility)} a year` : "Not returned yet",
    tvm: "Compounding and inflation",
    mc: "Simulated market paths",
    nominal: preview ? formatAmount(preview.future_value) : "Not returned yet",
    real: preview ? formatAmount(preview.real_value) : "Not returned yet",
    required: preview ? formatAmount(preview.required_monthly_saving) : "Not returned yet",
    probability: preview ? formatProbability(preview.p_goal_real) : "Not returned yet",
  };

  const redraw = useCallback(() => requestFrame.current?.(), []);

  // Scroll moment (design.md 2.0, 8.5): the paths draw once in cyan, in workflow order, as the
  // chapter comes into view, then settle to neutral. 520ms at most (motion-spatial, 8.2).
  // Any pointer or key input finishes it at once (8.1).
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        draw.current.progress = 0;
        redraw();
        const tween = gsap.to(draw.current, {
          progress: 1,
          duration: MOTION.chapter,
          ease: "nexora-chapter",
          onUpdate: redraw,
          scrollTrigger: { trigger: rootRef.current, start: "top 70%", once: true },
        });
        const finish = () => {
          if (tween.isActive()) tween.progress(1);
        };
        window.addEventListener("pointerdown", finish, { passive: true });
        window.addEventListener("keydown", finish);
        return () => {
          window.removeEventListener("pointerdown", finish);
          window.removeEventListener("keydown", finish);
        };
      });
      mm.add(MOTION_QUERIES.reduced, () => {
        draw.current.progress = 1;
        redraw();
      });
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  // Evidence relationship (8.4): the selected paths trace in cyan over 240ms; reduced motion
  // shows them at once. A new selection retargets from the start.
  const startTrace = useCallback(() => {
    gsap.killTweensOf(trace.current);
    if (window.matchMedia(MOTION_QUERIES.reduced).matches) {
      trace.current.progress = 1;
      redraw();
      return;
    }
    trace.current.progress = 0;
    gsap.to(trace.current, {
      progress: 1,
      duration: MOTION.standard,
      ease: "nexora-emphasis",
      onUpdate: redraw,
    });
  }, [redraw]);

  // Stop a running trace if the chapter unmounts.
  useEffect(() => {
    const target = trace.current;
    return () => {
      gsap.killTweensOf(target);
    };
  }, []);

  const select = (id: string | null) => {
    setSelected(id);
    if (id) startTrace();
  };

  const selectedNode = NODES.find((node) => node.id === selected);

  return (
    <section id={id} ref={rootRef} className={styles.chapter} aria-labelledby={`${id}-title`}>
      <div className={styles.chapterHead}>
        <h2 id={`${id}-title`}>How the estimate is built</h2>
        <p className={styles.scope}>Amounts in AED</p>
      </div>
      <p className={styles.chapterLead}>
        {figuresFor === "your-goal" ? (
          <>Every estimate comes from your inputs and the planning assumptions, passed through the Nexora engine.</>
        ) : (
          <>
            Every estimate here comes from the {figuresFor === "example-goal" ? "example goal's" : "earlier goal's"}{" "}
            inputs, not yours, and the planning assumptions, passed through the Nexora engine.
          </>
        )}{" "}
        Select any item to trace what feeds it and what it feeds.
      </p>

      <div className={styles.map} data-webgl={webgl ? "" : undefined}>
        <div className={styles.mapCanvas}>{webgl ? <ProvenanceScene
              key={theme}
              theme={theme}
              draw={draw}
              trace={trace}
              highlight={highlight}
              onFrameRequest={onFrameRequest}
            /> : null}</div>

        <div className={styles.mapLayer}>
          {COLUMNS.map((column) => (
            <div key={column.id} role="group" aria-labelledby={`map-${column.id}`}>
              <h3
                id={`map-${column.id}`}
                className={styles.mapColumnTitle}
                style={{ left: `${(([-4.5, -1.5, 1.5, 4.5][COLUMNS.indexOf(column)] + VIEW.width / 2) / VIEW.width) * 100}%` }}
              >
                {column.id === "input" ? INPUTS_TITLE[figuresFor] : column.title}
              </h3>
              <ul>
                {NODES.filter((node) => node.column === column.id).map((node) => {
                  const [x, y] = nodePosition(node);
                  const plate = PLATE[node.column];
                  const screenY = y * Math.cos(VIEW.tilt);
                  const active = selected === node.id;
                  const dimmed = highlight ? !highlight.nodes.has(node.id) : false;
                  return (
                    <li
                      key={node.id}
                      className={styles.mapNode}
                      data-column={node.column}
                      data-dimmed={dimmed ? "" : undefined}
                      style={{
                        left: `${((x + VIEW.width / 2) / VIEW.width) * 100}%`,
                        top: `${(0.5 - screenY / VIEW.height) * 100}%`,
                        width: `${(plate.w / VIEW.width) * 100}%`,
                        height: `${((plate.h * Math.cos(VIEW.tilt)) / VIEW.height) * 100}%`,
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => select(active ? null : node.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") select(null);
                        }}
                      >
                        <span className={styles.mapLabel}>{node.label}</span>
                        <span className={`${styles.mapValue} num`}>{values[node.id]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <details className={styles.connections}>
        <summary>List every connection</summary>
        <ul>
          {NODES.filter((node) => EDGES.some((edge) => edge.to === node.id)).map((node) => (
            <li key={node.id}>
              <strong>{node.label}</strong> uses{" "}
              {EDGES.filter((edge) => edge.to === node.id)
                .map((edge) => NODES.find((candidate) => candidate.id === edge.from)!.label.toLowerCase())
                .join(", ")}
              .
            </li>
          ))}
        </ul>
      </details>

      <p className={styles.mapStatus} aria-live="polite">
        {selectedNode
          ? `Showing what feeds ${selectedNode.label.toLowerCase()} and what it feeds. Select it again or press Escape to show everything.`
          : webgl
            ? "Showing every connection."
            : "Showing every item. The 3D paths are not available in this browser; the list of connections below the map is complete."}
      </p>
    </section>
  );
}
