"use client";

import { useSyncExternalStore } from "react";
import { MOTION_QUERIES } from "./gsap";

/**
 * Site-wide motion state. One pause control stops every looping animation at once
 * (WCAG 2.2.2: moving content that runs past five seconds can be paused). Held in memory
 * only: nothing is written to browser storage.
 */
let paused = false;
const listeners = new Set<() => void>();

function subscribePaused(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setMotionPaused(value: boolean) {
  paused = value;
  listeners.forEach((listener) => listener());
}

export function isMotionPaused() {
  return paused;
}

export function useMotionPaused() {
  return useSyncExternalStore(subscribePaused, () => paused, () => false);
}

function subscribeReduced(listener: () => void) {
  const query = window.matchMedia(MOTION_QUERIES.reduced);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** True when the person asked the system for reduced motion. False on the server. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(MOTION_QUERIES.reduced).matches,
    () => false,
  );
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(MOTION_QUERIES.reduced).matches;
}
