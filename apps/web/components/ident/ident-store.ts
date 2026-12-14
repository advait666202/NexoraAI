"use client";

import { useSyncExternalStore } from "react";

/**
 * State of the launch introduction (design-spec 9.5), held in memory only: nothing is written
 * to browser storage, because the spec asks for an approved mechanism before "seen" is kept.
 * So it plays once per page load, on the home page only; moving between pages does not
 * replay it, and a full reload of the home page does.
 */
export type IdentReason = "launch" | "replay";

type IdentState = {
  open: boolean;
  reason: IdentReason;
  /** Counts openings, so each one starts a fresh player from time zero. */
  run: number;
  /** On by default (Zedan, 2026-12-14); turning it off lasts for the rest of the tab. */
  sound: boolean;
};

const CLOSED: IdentState = { open: false, reason: "launch", run: 0, sound: true };

let state: IdentState = CLOSED;
let launchChecked = false;
const listeners = new Set<() => void>();

function update(next: Partial<IdentState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useIdent() {
  return useSyncExternalStore(subscribe, () => state, () => CLOSED);
}

/** Runs once per page load. Opens the introduction when the app was launched on the home page. */
export function launchIntroduction(pathname: string) {
  if (launchChecked) return;
  launchChecked = true;
  if (pathname === "/") update({ open: true, reason: "launch", run: state.run + 1 });
}

export function replayIntroduction() {
  launchChecked = true;
  update({ open: true, reason: "replay", run: state.run + 1 });
}

export function closeIntroduction() {
  update({ open: false });
}

export function setIntroductionSound(sound: boolean) {
  update({ sound });
}
