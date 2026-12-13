"use client";

import { useRef, type ReactNode } from "react";
import { MOTION_QUERIES, ScrollTrigger, gsap, useGSAP } from "@/lib/gsap";

/**
 * Scroll entrances for everything inside it, played once as each part comes into view:
 * - `data-reveal="words"`: the words of a SplitWords heading rise out of their masks;
 * - `data-reveal="up"`: a block rises and sharpens (`data-delay` in seconds);
 * - `data-reveal="items"`: each `data-item` child rises as it enters, in batches, with gaps
 *   that shrink along the batch so the group reads as one wave.
 * Reduced motion: nothing moves and nothing is hidden. Content never waits on scrolling
 * to be readable once it is in view.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
          const kind = el.dataset.reveal;
          const delay = Number(el.dataset.delay ?? 0);
          const scrollTrigger = { trigger: el, start: "top 88%", once: true };
          if (kind === "words") {
            gsap.fromTo(
              el.querySelectorAll("[data-word]"),
              { yPercent: 112, rotate: 4, opacity: 0 },
              {
                yPercent: 0,
                rotate: 0,
                opacity: 1,
                duration: 1.1,
                delay,
                ease: "expo.out",
                stagger: { amount: 0.36, ease: "power2.out" },
                scrollTrigger,
              },
            );
          } else if (kind === "up") {
            gsap.fromTo(
              el,
              { y: 30, opacity: 0, filter: "blur(6px)" },
              {
                y: 0,
                opacity: 1,
                filter: "blur(0px)",
                duration: 1,
                delay,
                ease: "expo.out",
                clearProps: "filter,transform",
                scrollTrigger,
              },
            );
          } else if (kind === "items") {
            const items = el.querySelectorAll<HTMLElement>("[data-item]");
            gsap.set(items, { y: 40, opacity: 0 });
            ScrollTrigger.batch(items, {
              start: "top 92%",
              once: true,
              onEnter: (batch) =>
                gsap.to(batch, {
                  y: 0,
                  opacity: 1,
                  duration: 1,
                  ease: "expo.out",
                  stagger: { amount: Math.min(0.42, batch.length * 0.07), ease: "power2.out" },
                  overwrite: true,
                  // Hand transforms back to CSS so hover lifts and presses keep working.
                  clearProps: "transform",
                }),
            });
          }
        });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
