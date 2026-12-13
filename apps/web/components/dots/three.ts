/**
 * A tiny 3D toolkit for the dot scenes: rotate, project with perspective, and paint shaded
 * solids into the halftone sampler. Lit faces paint more tone (bigger dots), faces turned
 * away paint less, so a solid reads as an object once it becomes dots.
 */

export type V3 = [number, number, number];

export interface Mesh {
  verts: V3[];
  faces: number[][];
}

/** Camera at the origin looking down +z; cx, cy is the screen centre in grid units. */
export interface Camera {
  cx: number;
  cy: number;
  focal: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a: V3): V3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Direction toward the light: upper left, slightly in front. */
const LIGHT = normalize([-0.55, -0.8, -0.65]);

export function rotate([x, y, z]: V3, ax: number, ay: number, az = 0): V3 {
  let c = Math.cos(ax);
  let s = Math.sin(ax);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ay);
  s = Math.sin(ay);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(az);
  s = Math.sin(az);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}

/** Screen position and scale of a world point. */
export function project(v: V3, cam: Camera): [number, number, number] {
  const k = cam.focal / Math.max(0.05, v[2]);
  return [cam.cx + v[0] * k, cam.cy + v[1] * k, k];
}

export const CUBE: Mesh = {
  verts: [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ],
  faces: [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [3, 2, 6, 7],
    [0, 3, 7, 4],
    [1, 2, 6, 5],
  ],
};

/** A flat slab: an evidence record. */
export const SLAB: Mesh = { verts: CUBE.verts.map(([x, y, z]) => [x * 1.3, y * 0.22, z]), faces: CUBE.faces };

export const OCTAHEDRON: Mesh = {
  verts: [
    [0, -1.25, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, 1.25, 0],
  ],
  faces: [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [0, 4, 1],
    [5, 2, 1],
    [5, 3, 2],
    [5, 4, 3],
    [5, 1, 4],
  ],
};

export interface SolidOptions {
  center: V3;
  size: number;
  rot: [number, number, number];
  cam: Camera;
  /** Overall strength, 0 to 1 (fades a solid in and out). */
  strength?: number;
  /** Tone of a face turned fully away from the light. */
  floor?: number;
}

/**
 * Paints the visible faces of a convex solid. Each face first clears what is behind it, so
 * nearer solids hide farther ones (draw far to near).
 */
export function drawSolid(ctx: CanvasRenderingContext2D, mesh: Mesh, options: SolidOptions) {
  const { center, size, rot, cam, strength = 1, floor = 0.22 } = options;
  if (strength <= 0.01) return;
  const world = mesh.verts.map((v) => {
    const r = rotate([v[0] * size, v[1] * size, v[2] * size], rot[0], rot[1], rot[2]);
    return [r[0] + center[0], r[1] + center[1], r[2] + center[2]] as V3;
  });
  const faces = mesh.faces
    .map((face) => {
      const pts = face.map((i) => world[i]);
      const c = pts.reduce<V3>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
      const centroid: V3 = [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length];
      let n = normalize(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      if (dot(n, sub(centroid, center)) < 0) n = [-n[0], -n[1], -n[2]];
      const toCamera = normalize([-centroid[0], -centroid[1], -centroid[2]]);
      return { pts, depth: centroid[2], facing: dot(n, toCamera), light: Math.max(0, dot(n, LIGHT)) };
    })
    .filter((face) => face.facing > 0)
    .sort((a, b) => b.depth - a.depth);

  for (const face of faces) {
    ctx.beginPath();
    face.pts.forEach((p, i) => {
      const [x, y] = project(p, cam);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(0,0,0,${strength * (floor + (1 - floor) * face.light)})`;
    ctx.fill();
  }
}
