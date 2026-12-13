"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { EDGES, NODES, PLATE, VIEW, nodePosition } from "./provenance-model";

/** The chapter's GSAP tween writes `progress`; the scene only reads it each frame. */
export interface DrawProgress {
  progress: number;
}

interface SceneProps {
  draw: React.RefObject<DrawProgress>;
  highlight: { nodes: Set<string>; edges: Set<number> } | null;
  /** Hands the chapter a way to request a frame (frameloop is "demand"); null on unmount. */
  onFrameRequest: (request: (() => void) | null) => void;
}

/** Colours come from the CSS tokens, never literals (design.md 3.1). */
function readTokens() {
  // Resolve each token through a probe element so the browser returns a concrete colour.
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const token = (name: string) => {
    probe.style.color = `var(${name})`;
    return new THREE.Color(getComputedStyle(probe).color);
  };
  const colours = {
    surface: token("--surface"),
    raised: token("--surface-raised"),
    subtle: token("--surface-subtle"),
    ink: token("--ink-primary"),
    inkSecondary: token("--ink-secondary"),
    rule: token("--rule-strong"),
    accent: token("--accent"),
    accentSoft: token("--accent-soft"),
  };
  probe.remove();
  return colours;
}

/**
 * design.md 9.3 language on a data screen: machined plates, graphite blocks and fine paths
 * on a warm field, orthographic, no idle motion. The scene renders on demand only.
 */
export default function ProvenanceScene({ draw, highlight, onFrameRequest }: SceneProps) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ position: [0, 0, 20], near: 0.1, far: 100 }}
      aria-hidden="true"
    >
      <FitCamera />
      <ambientLight intensity={2.4} />
      <directionalLight position={[-4, 6, 10]} intensity={1.1} />
      <directionalLight position={[6, -2, 6]} intensity={0.25} />
      <group rotation={[-VIEW.tilt, 0, 0]}>
        <Structure draw={draw} highlight={highlight} onFrameRequest={onFrameRequest} />
      </group>
    </Canvas>
  );
}

/** Orthographic zoom so the 12-unit view spans the canvas width exactly. */
function FitCamera() {
  useFrame(({ camera, size }) => {
    const zoom = size.width / VIEW.width;
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

function Structure({ draw, highlight, onFrameRequest }: SceneProps) {
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);
  const tokens = useMemo(() => readTokens(), []);
  const tubes = useRef<(THREE.Mesh | null)[]>([]);

  // Let GSAP ask for a frame whenever it moves the draw progress.
  useEffect(() => {
    onFrameRequest(invalidate);
    invalidate();
    return () => onFrameRequest(null);
  }, [invalidate, onFrameRequest]);

  useEffect(() => invalidate(), [highlight, size.width, invalidate]);

  const geometries = useMemo(() => {
    return EDGES.map((edge) => {
      const from = NODES.find((node) => node.id === edge.from)!;
      const to = NODES.find((node) => node.id === edge.to)!;
      const [x1, y1] = nodePosition(from);
      const [x2, y2] = nodePosition(to);
      const start = new THREE.Vector3(x1 + PLATE[from.column].w / 2, y1, 0.05);
      const end = new THREE.Vector3(x2 - PLATE[to.column].w / 2, y2, 0.05);
      // Depth carries meaning: paths between neighbouring columns lift toward the viewer;
      // inputs going straight to the engine pass behind the assumption plates they skip.
      const skipsColumn = Math.abs(x2 - x1) > 3.5;
      const lift = skipsColumn ? -0.9 : 0.35 + Math.abs(x2 - x1) * 0.12;
      const control = new THREE.Vector3((start.x + end.x) / 2, (start.y + end.y) / 2, lift);
      const curve = new THREE.QuadraticBezierCurve3(start, control, end);
      return new THREE.TubeGeometry(curve, 48, 0.018, 6, false);
    });
  }, []);

  const plates = useMemo(
    () => NODES.map((node) => new THREE.BoxGeometry(PLATE[node.column].w, PLATE[node.column].h, PLATE[node.column].d)),
    [],
  );

  useEffect(
    () => () => {
      geometries.forEach((geometry) => geometry.dispose());
      plates.forEach((geometry) => geometry.dispose());
    },
    [geometries, plates],
  );

  // Paths draw in workflow order: inputs, then assumptions, then estimates.
  useFrame(() => {
    const p = draw.current.progress;
    EDGES.forEach((edge, index) => {
      const mesh = tubes.current[index];
      if (!mesh) return;
      const fromColumn = NODES.find((node) => node.id === edge.from)!.column;
      const start = fromColumn === "input" ? 0 : fromColumn === "assumption" ? 0.25 : 0.5;
      const local = Math.min(1, Math.max(0, (p - start) / 0.5));
      const geometry = mesh.geometry as THREE.BufferGeometry;
      const total = geometry.index ? geometry.index.count : 0;
      geometry.setDrawRange(0, Math.floor((total * local) / 3) * 3);
    });
  });

  return (
    <>
      {NODES.map((node, index) => {
        const lit = !highlight || highlight.nodes.has(node.id);
        const colour =
          node.column === "engine"
            ? tokens.ink
            : node.column === "output"
              ? tokens.accentSoft
              : node.column === "assumption"
                ? tokens.raised
                : tokens.surface;
        return (
          <mesh key={node.id} geometry={plates[index]} position={nodePosition(node)}>
            <meshStandardMaterial
              color={colour}
              roughness={node.column === "engine" ? 0.45 : 0.85}
              metalness={node.column === "engine" ? 0.25 : 0}
              transparent
              opacity={lit ? 1 : 0.35}
            />
          </mesh>
        );
      })}
      {EDGES.map((edge, index) => {
        const lit = highlight ? highlight.edges.has(index) : true;
        return (
          <mesh
            key={`${edge.from}-${edge.to}`}
            ref={(mesh) => {
              tubes.current[index] = mesh;
            }}
            geometry={geometries[index]}
          >
            <meshBasicMaterial
              color={highlight && lit ? tokens.accent : tokens.inkSecondary}
              transparent
              opacity={lit ? 0.9 : 0.15}
            />
          </mesh>
        );
      })}
    </>
  );
}
