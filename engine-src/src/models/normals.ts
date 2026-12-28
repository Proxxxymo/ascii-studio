import { pick, weld } from './mesh';
import type { Model3D, RigShape } from './types';

/**
 * Adds normals to a model that has none. Faces that meet at less than `crease` degrees are shaded as one smooth surface,
 * sharper edges stay sharp: their vertices are split. A model with normals comes back as it is.
 */
export function withNormals(model: Model3D, crease = 40): Model3D {
  if (model.normals) return model;
  const { positions: p, indices } = model, corners = indices.length, limit = Math.cos((crease * Math.PI) / 180);
  const { ids, first } = weld(p);
  const face = new Float32Array(corners), angle = new Float32Array(corners);
  for (let t = 0; t < corners; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    let ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let wx = p[c] - p[b], wy = p[c + 1] - p[b + 1], wz = p[c + 2] - p[b + 2];
    const u = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, v = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, w = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
    ux /= u; uy /= u; uz /= u; vx /= v; vy /= v; vz /= v; wx /= w; wy /= w; wz /= w;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-9) continue; // No area, no direction.
    face[t] = x / l; face[t + 1] = y / l; face[t + 2] = z / l;
    const first = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy + uz * vz))), second = Math.acos(Math.max(-1, Math.min(1, -(ux * wx + uy * wy + uz * wz))));
    angle[t] = first; angle[t + 1] = second; angle[t + 2] = Math.PI - first - second;
  }
  // Corners around each point, one after another.
  const start = new Uint32Array(first.length + 1), around = new Uint32Array(corners);
  for (let i = 0; i < corners; i++) start[ids[indices[i]] + 1]++;
  for (let i = 0; i < first.length; i++) start[i + 1] += start[i];
  const fill = start.slice();
  for (let i = 0; i < corners; i++) around[fill[ids[indices[i]]]++] = i;

  const out = new Uint32Array(corners), source = new Uint32Array(corners), normals = new Float32Array(corners * 3), next = new Int32Array(corners);
  let count = 0;
  const made = new Int32Array(p.length / 3).fill(-1);
  for (let i = 0, t = 0; i < corners; i++) {
    if (i === t + 3) t = i;
    const id = ids[indices[i]], many = start[id + 1] - start[id] > 512;
    const fx = face[t], fy = face[t + 1], fz = face[t + 2];
    let x = 0, y = 0, z = 0;
    for (let j = start[id]; j < start[id + 1]; j++) {
      const c = around[j], f = ((c / 3) | 0) * 3;
      // A point shared by hundreds of faces is the middle of a fan: only its own face counts, the rest would cost n * n.
      if (many ? f !== t : fx * face[f] + fy * face[f + 1] + fz * face[f + 2] < limit) continue;
      x += face[f] * angle[c]; y += face[f + 1] * angle[c]; z += face[f + 2] * angle[c];
    }
    let l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-9) { x = fx; y = fy; z = fz; l = Math.sqrt(x * x + y * y + z * z); }
    if (l) { x /= l; y /= l; z /= l; } else y = 1;
    let v = made[indices[i]];
    while (v >= 0 && normals[v * 3] * x + normals[v * 3 + 1] * y + normals[v * 3 + 2] * z < 0.99999) v = next[v];
    if (v < 0) {
      v = count++;
      source[v] = indices[i]; normals[v * 3] = x; normals[v * 3 + 1] = y; normals[v * 3 + 2] = z; next[v] = made[indices[i]]; made[indices[i]] = v;
    }
    out[i] = v;
  }
  const from = source.subarray(0, count), rig = model.rig && { ...model.rig, joints: pick(model.rig.joints, 4, from), weights: pick(model.rig.weights, 4, from), shapes: model.rig.shapes.map(s => split(s, from, p.length / 3)) };
  return {
    ...model, positions: pick(p, 3, from), normals: normals.slice(0, count * 3), indices: out,
    colors: model.colors && pick(model.colors, 3, from), uvs: model.uvs && pick(model.uvs, 2, from), ...(rig ? { rig } : {}),
  };
}
/** Follows vertices that were split: `from` holds the old number of each new one. */
function split(shape: RigShape, from: Uint32Array, before: number): RigShape {
  const place = new Int32Array(before).fill(-1), vertices: number[] = [], source: number[] = [];
  shape.vertices.forEach((v, i) => { place[v] = i; });
  from.forEach((old, v) => { if (place[old] >= 0) { vertices.push(v); source.push(place[old]); } });
  return { ...shape, vertices: Uint32Array.from(vertices), positions: pick(shape.positions, 3, source), normals: shape.normals && pick(shape.normals, 3, source) };
}
/** Files often leave out how a shape turns the normals. Then it follows from the triangles around. */
export function withShapeNormals({ positions, indices }: Model3D, shape: RigShape): RigShape {
  if (shape.normals) return shape;
  const count = positions.length / 3, near = new Uint8Array(count), moved = positions.slice(), before = new Float32Array(count * 3), after = new Float32Array(count * 3);
  shape.vertices.forEach((v, i) => { near[v] = 1; for (let k = 0; k < 3; k++) moved[v * 3 + k] += shape.positions[i * 3 + k]; });
  // 1: moves itself, 2: shares a triangle with one that moves.
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (near[a] === 1 || near[b] === 1 || near[c] === 1) { near[a] ||= 2; near[b] ||= 2; near[c] ||= 2; }
  }
  const add = (p: Float32Array, out: Float32Array, a: number, b: number, c: number) => {
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { out[v] += x; out[v + 1] += y; out[v + 2] += z; }
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (near[a] || near[b] || near[c]) { add(positions, before, a * 3, b * 3, c * 3); add(moved, after, a * 3, b * 3, c * 3); }
  }
  const vertices = Uint32Array.from(near.keys()).filter(v => near[v]), normals = new Float32Array(vertices.length * 3), change = new Float32Array(vertices.length * 3);
  vertices.forEach((v, i) => {
    v *= 3; i *= 3;
    const l = Math.hypot(before[v], before[v + 1], before[v + 2]), m = Math.hypot(after[v], after[v + 1], after[v + 2]);
    for (let k = 0; k < 3; k++) { change[i + k] = moved[v + k] - positions[v + k]; if (l && m) normals[i + k] = after[v + k] / m - before[v + k] / l; }
  });
  return { ...shape, vertices, positions: change, normals };
}
