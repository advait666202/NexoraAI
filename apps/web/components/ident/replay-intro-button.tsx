"use client";

import { replayIntroduction } from "./ident-store";

/** Opens the launch introduction again, from the start (design-spec 9.5). */
export function ReplayIntroButton({ className, onBeforeReplay }: { className?: string; onBeforeReplay?: () => void }) {
  return (
    <button
      type="button"
      className={className}
      aria-haspopup="dialog"
      onClick={() => {
        onBeforeReplay?.();
        replayIntroduction();
      }}
    >
      Replay introduction
    </button>
  );
}
