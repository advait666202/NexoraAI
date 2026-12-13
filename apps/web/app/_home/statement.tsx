"use client";

import { Fragment, useRef } from "react";
import { MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import styles from "./home.module.css";

const PARTS: { text: string; strong?: boolean; mark?: boolean }[] = [
  { text: "Most savings plans rest on" },
  { text: "guesses.", mark: true },
  { text: "Nexora shows what it" },
  { text: "knows,", strong: true },
  { text: "what it" },
  { text: "assumes,", strong: true },
  { text: "and what" },
  { text: "you are deciding.", strong: true },
];

/**
 * The statement lights up word by word as it scrolls toward the middle of the screen, and a
 * hand-drawn violet line strikes under "guesses" as that word lights. Scrubbed to scroll, so
 * it never plays ahead of the reader; it is fully lit by the time it reaches mid-screen.
 * Reduced motion: shown fully lit.
 */
export function Statement() {
  const ref = useRef<HTMLParagraphElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        const q = gsap.utils.selector(ref);
        const words = q("[data-sword]");
        const timeline = gsap.timeline({
          scrollTrigger: { trigger: ref.current, start: "top 82%", end: "center 52%", scrub: 0.6 },
        });
        timeline.fromTo(words, { opacity: 0.18 }, { opacity: 1, ease: "none", stagger: 0.1, duration: 0.3 }, 0);
        const markAt = words.findIndex((w) => w.hasAttribute("data-mark-word"));
        timeline.fromTo(
          q("[data-squiggle]"),
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, ease: "power2.out", duration: 0.5 },
          Math.max(0, markAt) * 0.1 + 0.15,
        );
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <p ref={ref} className={styles.statement}>
      {PARTS.map((part, p) => {
        const words = part.text.split(" ");
        const content = words.map((word, i) => {
          return (
            <Fragment key={`${p}-${i}`}>
              <span data-sword="" data-mark-word={part.mark ? "" : undefined}>
                {word}
              </span>
              {i < words.length - 1 ? " " : null}
            </Fragment>
          );
        });
        const inner = part.strong ? <strong>{content}</strong> : content;
        return (
          <Fragment key={p}>
            {part.mark ? (
              <span className={styles.marked}>
                {inner}
                <svg className={styles.squiggle} viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    data-squiggle=""
                    pathLength={1}
                    d="M2 7 Q 8 1, 14 7 T 26 7 T 38 7 T 50 7 T 62 7 T 74 7 T 86 7 T 98 7"
                  />
                </svg>
              </span>
            ) : (
              inner
            )}
            {p < PARTS.length - 1 ? " " : null}
          </Fragment>
        );
      })}
    </p>
  );
}
