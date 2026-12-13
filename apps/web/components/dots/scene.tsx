"use client";

import { DotField, type DotIntro } from "./dot-field";
import { agentNetwork, decisionTerrain, heroField } from "./shapes";

const SCENES = { agentNetwork, decisionTerrain, heroField };

/**
 * A named dot scene for server components, which cannot pass drawing functions to the
 * client. Same behaviour as DotField.
 */
export function Scene({
  name,
  cell,
  intro,
  introDuration,
  interactive,
}: {
  name: keyof typeof SCENES;
  cell?: number;
  intro?: DotIntro;
  introDuration?: number;
  interactive?: boolean;
}) {
  return (
    <DotField
      shape={SCENES[name]}
      shapeKey={name}
      cell={cell}
      intro={intro}
      introDuration={introDuration}
      interactive={interactive}
    />
  );
}
