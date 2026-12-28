import { finish, material } from './mesh';
import type { Model3D } from './types';

export const MODEL_SHAPES = ['cube', 'torus', 'knot', 'sphere', 'icosahedron'] as const;
export type ModelShape = (typeof MODEL_SHAPES)[number];
type Vec = [number, number, number];

/** Ready models. The first two and the sphere fit into two units, one cube side is two units. */
export function shapeModel(shape: ModelShape): Model3D {
  const { sin, cos, PI } = Math;
  switch (shape) {
    case 'cube': return cube();
    case 'icosahedron': return icosahedron();
    case 'sphere': return surface(64, 32, (u, v) => { const n: Vec = [-cos(2 * PI * u) * sin(PI * v), cos(PI * v), sin(2 * PI * u) * sin(PI * v)]; return [n, n]; });
    case 'torus': return tube(96, 48, 0.45, a => [cos(a), 0, sin(a)], a => [-sin(a), 0, cos(a)], a => [cos(a), 0, sin(a)]);
    // A (2, 3) torus knot. Its path and both derivatives are written out, so the tube never twists.
    case 'knot': return tube(256, 32, 0.3,
      a => { const r = 1 + 0.5 * cos(3 * a); return [r * cos(2 * a), 0.5 * sin(3 * a), r * sin(2 * a)]; },
      a => { const r = 1 + 0.5 * cos(3 * a), d = -1.5 * sin(3 * a); return [d * cos(2 * a) - 2 * r * sin(2 * a), 1.5 * cos(3 * a), d * sin(2 * a) + 2 * r * cos(2 * a)]; },
      a => { const r = 1 + 0.5 * cos(3 * a), d = -1.5 * sin(3 * a), e = -4.5 * cos(3 * a); return [(e - 4 * r) * cos(2 * a) - 4 * d * sin(2 * a), -4.5 * sin(3 * a), (e - 4 * r) * sin(2 * a) + 4 * d * cos(2 * a)]; });
    default: throw Error('Неизвестная фигура ' + shape);
  }
}

const unit = (v: number[]): Vec => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A round tube along a closed path. `bend` points to where its round starts. */
function tube(along: number, around: number, radius: number, path: (a: number) => Vec, speed: (a: number) => Vec, bend: (a: number) => Vec): Model3D {
  return surface(along, around, (u, v) => {
    const a = u * 2 * Math.PI, t = unit(speed(a)), side = unit(cross(t, bend(a))), out = cross(side, t), c = Math.cos(v * 2 * Math.PI), s = Math.sin(v * 2 * Math.PI);
    const n: Vec = [out[0] * c + side[0] * s, out[1] * c + side[1] * s, out[2] * c + side[2] * s], p = path(a);
    return [[p[0] + n[0] * radius, p[1] + n[1] * radius, p[2] + n[2] * radius], n];
  });
}
/** A grid bent into a surface. The seam has its own vertices, so the texture closes. */
function surface(columns: number, rows: number, at: (u: number, v: number) => [Vec, Vec]): Model3D {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const [p, n] = at(i / columns, j / rows);
    positions.push(...p); normals.push(...n); uvs.push(i / columns, j / rows);
    if (i < columns && j < rows) { const a = j * (columns + 1) + i, b = a + columns + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return build(positions, normals, outward(positions, normals, indices), uvs);
}
/** Turns every triangle so that it faces the way of its normals. */
function outward(p: number[], n: number[], indices: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3), edge = (x: number, y: number) => [0, 1, 2].map(k => p[y * 3 + k] - p[x * 3 + k]) as Vec, f = cross(edge(a, b), edge(a, c));
    if (Math.hypot(...f) < 1e-9) continue; // the tip of a sphere
    out.push(a, ...([0, 1, 2].reduce((s, k) => s + f[k] * (n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k]), 0) < 0 ? [c, b] : [b, c]));
  }
  return out;
}
function cube(): Model3D {
  // For each side: where it looks, and where right and up of its picture point.
  const sides: [Vec, Vec, Vec][] = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  sides.forEach(([n, right, up], i) => {
    for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
      for (let k = 0; k < 3; k++) positions.push(n[k] + right[k] * (2 * u - 1) + up[k] * (1 - 2 * v));
      normals.push(...n); uvs.push(u, v);
    }
    indices.push(...[0, 1, 2, 0, 2, 3].map(k => k + i * 4));
  });
  return build(positions, normals, indices, uvs);
}
function icosahedron(): Model3D {
  const g = (1 + Math.sqrt(5)) / 2, points: Vec[] = [];
  for (const a of [-1, 1]) for (const b of [-g, g]) points.push([0, a, b], [a, b, 0], [b, 0, a]);
  // Every three points two units apart make a side.
  const near = (a: Vec, b: Vec) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2) < 1e-6, positions: number[] = [], normals: number[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    const [a, b, c] = [points[i], points[j], points[k]];
    if (!near(a, b) || !near(b, c) || !near(a, c)) continue;
    const n = unit([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]);
    positions.push(...a, ...b, ...c); normals.push(...n, ...n, ...n);
  }
  return build(positions, normals, outward(positions, normals, normals.flatMap((_, i) => (i % 3 ? [] : [i / 3]))));
}
const build = (positions: number[], normals: number[], indices: number[], uvs?: number[]) => finish({
  positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: uvs && new Float32Array(uvs), indices: new Uint32Array(indices), slots: new Uint8Array(indices.length / 3), materials: [material('default', 0.8)],
}, 'shape');
