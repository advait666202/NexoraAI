"use client";

/**
 * One place that registers GSAP plugins, so every component gets the same setup.
 * Client-only: GSAP never runs during server rendering (gsap-react skill).
 */
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger, CustomEase);

/** design.md 8.2 easing tokens, exactly as specified. */
CustomEase.create("nexora-standard", "0.2, 0, 0, 1");
CustomEase.create("nexora-emphasis", "0.22, 1, 0.36, 1");
CustomEase.create("nexora-chapter", "0.16, 1, 0.3, 1");

/** design.md 8.2 durations, in seconds. */
export const MOTION = {
  instant: 0.1,
  fast: 0.16,
  standard: 0.24,
  emphasis: 0.36,
  chapter: 0.52,
} as const;

/** gsap.matchMedia conditions: reduced-motion users get the final state at once (8.5). */
export const MOTION_QUERIES = {
  full: "(prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

export { gsap, ScrollTrigger, useGSAP };
