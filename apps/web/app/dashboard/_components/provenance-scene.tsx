"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Theme } from "@/lib/theme";
import { EDGES, NODES, PLATE, VIEW, nodePosition } from "./provenance-model";

/** GSAP writes `progress` from the chapter; the scene only reads it each frame. */
export interface DrawProgress {
  progress: number;
}

interface SceneProps {
  /** The paths drawing in when the chapter scrolls into view (0 to 1). */
  draw: React.RefObject<DrawProgress>;
  /** The selected relationship being traced (0 to 1), restarted on every selection. */
  trace: React.RefObject<DrawProgress>;
  highlight: { nodes: Set<string>; edges: Set<number> } | null;
  theme: Theme;
  /** Hands the chapter a way to request a frame (frameloop is "demand"); null on unmount. */
  onFrameRequest: (request: (() => void) | null) => void;
}

/** Colours come from the CSS tokens, never literals (design.md 2.0, 3.1). */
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
    input: token("--map-input"),
    assumption: token("--map-assumption"),
    engine: token("--map-engine"),
    output: token("--map-output"),
    path: token("--map-path"),
    cyan: token("--neon-cyan"),
  };
  probe.remove();
  return colours;
}

/**
 * design.md 2.0, 8.3: machined plates, a smoked-graphite engine and fine data paths,
 * orthographic and at most 4 degrees of tilt. Cyan appears only while a path is being drawn
 * or traced, and stops when that is done. Renders on demand: no idle frames, no idle motion.
 */
export default function ProvenanceScene(props: SceneProps) {
  const dark = props.theme === "dark";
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
      {/* Dark: low fill and a grazing key light that rims the plates' top edges. */}
      <ambientLight intensity={dark ? 0.9 : 2.4} />
      <directionalLight position={[-4, 8, 6]} intensity={dark ? 2.1 : 1.1} />
      <directionalLight position={[6, -2, 6]} intensity={dark ? 0.35 : 0.25} />
      <group rotation={[-VIEW.tilt, 0, 0]}>
        <Structure {...props} />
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

function Structure({ draw, trace, highlight, onFrameRequest }: SceneProps) {
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);
  const tokens = useMemo(() => readTokens(), []);
  const tubes = useRef<(THREE.Mesh | null)[]>([]);
  const pathMaterials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  // Let GSAP ask for a frame whenever it moves a progress value.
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

  useFrame(() => {
    const drawn = draw.current.progress;
    const traced = trace.current.progress;
    const drawing = drawn < 1;
    EDGES.forEach((edge, index) => {
      const mesh = tubes.current[index];
      const material = pathMaterials.current[index];
      if (!mesh || !material) return;

      // Scroll draw-in, in workflow order: inputs, then assumptions, then estimates.
      const fromColumn = NODES.find((node) => node.id === edge.from)!.column;
      const start = fromColumn === "input" ? 0 : fromColumn === "assumption" ? 0.25 : 0.5;
      let local = Math.min(1, Math.max(0, (drawn - start) / 0.5));

      const traced_ = highlight?.edges.has(index) ?? false;
      if (highlight && traced_ && !drawing) local = traced;

      const geometry = mesh.geometry as THREE.BufferGeometry;
      const total = geometry.index ? geometry.index.count : 0;
      geometry.setDrawRange(0, Math.floor((total * local) / 3) * 3);

      // Cyan only while a path is drawing or being traced; neutral once it is done (3.2).
      if (highlight) {
        material.color.copy(traced_ ? tokens.cyan : tokens.path);
        material.opacity = traced_ ? 0.95 : 0.12;
      } else {
        material.color.copy(drawing ? tokens.cyan : tokens.path);
        material.opacity = drawing ? 0.9 : 0.75;
      }
    });
  });

  return (
    <>
      {NODES.map((node, index) => {
        const lit = !highlight || highlight.nodes.has(node.id);
        const engine = node.column === "engine";
        const colour =
          node.column === "engine"
            ? tokens.engine
            : node.column === "output"
              ? tokens.output
              : node.column === "assumption"
                ? tokens.assumption
                : tokens.input;
        return (
          <mesh key={node.id} geometry={plates[index]} position={nodePosition(node)}>
            {/* Smoked graphite for the engine, matte ceramic planes for everything else. */}
            <meshStandardMaterial
              color={colour}
              roughness={engine ? 0.32 : 0.8}
              metalness={engine ? 0.55 : 0.05}
              transparent
              opacity={lit ? 1 : 0.35}
            />
          </mesh>
        );
      })}
      {EDGES.map((edge, index) => (
        <mesh
          key={`${edge.from}-${edge.to}`}
          ref={(mesh) => {
            tubes.current[index] = mesh;
          }}
          geometry={geometries[index]}
        >
          <meshBasicMaterial
            ref={(material) => {
              pathMaterials.current[index] = material;
            }}
            color={tokens.path}
            transparent
            opacity={0.75}
          />
        </mesh>
      ))}
    </>
  );
}
