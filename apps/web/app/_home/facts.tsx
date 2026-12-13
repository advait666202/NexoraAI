"use client";

import { useRef } from "react";
import { MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import styles from "./home.module.css";

/**
 * Four facts about how Nexora is built (tech stack document), not performance claims. Their
 * digits roll into place once, like a counter wheel. These are product facts, never financial
 * figures: figures from the engine are always shown still, exactly as returned.
 */
const FACTS = [
  { value: 7, label: "agents, each with one job and one typed output" },
  { value: 9, label: "steps, each one visible while it runs" },
  { value: 1, label: "revision at most, then a person decides" },
  { value: 0, label: "trades: there is no order endpoint" },
];

const DIGITS = Array.from({ length: 20 }, (_, i) => i % 10);
/** The strip holds two runs of 0 to 9; it stops on the second run. */
const restingShift = (value: number) => -((10 + value) / DIGITS.length) * 100;

export function Facts() {
  const ref = useRef<HTMLDListElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        const strips = gsap.utils.toArray<HTMLElement>("[data-strip]", ref.current);
        strips.forEach((strip, i) => {
          gsap.fromTo(
            strip,
            // y: 0 drops the resting offset set in the markup, so only yPercent moves the strip.
            { y: 0, yPercent: 0 },
            {
              y: 0,
              yPercent: restingShift(Number(strip.dataset.strip)),
              duration: 1.8 + i * 0.18,
              ease: "expo.out",
              scrollTrigger: { trigger: ref.current, start: "top 85%", once: true },
            },
          );
        });
        gsap.fromTo(
          gsap.utils.toArray("[data-fact-label]", ref.current),
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.9,
            ease: "expo.out",
            stagger: 0.1,
            delay: 0.35,
            scrollTrigger: { trigger: ref.current, start: "top 85%", once: true },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <dl ref={ref} className={styles.facts}>
      {FACTS.map((fact) => (
        <div key={fact.label} className={styles.fact}>
          <dt className={styles.factValue}>
            <span className="visually-hidden">{fact.value}</span>
            <span className={styles.digitWindow} aria-hidden="true">
              <span
                className={styles.digitStrip}
                data-strip={fact.value}
                style={{ transform: `translateY(${restingShift(fact.value)}%)` }}
              >
                {DIGITS.map((digit, i) => (
                  <span key={i}>{digit}</span>
                ))}
              </span>
            </span>
          </dt>
          <dd className={styles.factLabel} data-fact-label="">
            {fact.label}
          </dd>
        </div>
      ))}
    </dl>
  );
}
