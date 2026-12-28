import type { Material3D, Model3D, ModelRig } from './types';

export const material = (name: string, gray = 1): Material3D =>
  ({ name, color: [gray, gray, gray, 1], emissive: [0, 0, 0], texture: null, doubleSided: false });
/** sRGB to linear light. */
export const linear = (c: number) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92);

export interface MeshParts {
  positions: Float32Array;
  normals?: Float32Array | null;
  colors?: Float32Array | null;
  uvs?: Float32Array | null;
  indices: Uint32Array;
  /** Material of each triangle. */
  slots: ArrayLike<number>;
  materials: Material3D[];
  rig?: ModelRig;
}
/** Checks the data, sorts the triangles by material and measures the model. */
export function finish(parts: MeshParts, format: Model3D['format'], up: 'y' | 'z' = 'y'): Model3D {
  const { positions, indices, slots } = parts, vertices = positions.length / 3;
  if (!vertices) throw Error('В файле нет вершин');
  const bounds = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let i = 0, k = 0; i < positions.length; i++, k = k === 2 ? 0 : k + 1) {
    const p = positions[i];
    if (!Number.isFinite(p)) throw Error('В координатах модели есть не числа');
    if (p < bounds[k]) bounds[k] = p;
    if (p > bounds[k + 3]) bounds[k + 3] = p;
  }
  for (let i = 0; i < indices.length; i++) if (indices[i] >= vertices) throw Error(`Треугольник ссылается на вершину ${indices[i]}, а их всего ${vertices}`);
  const sizes = new Uint32Array(parts.materials.length);
  for (let t = 0; t < slots.length; t++) sizes[slots[t]] += 3;
  const groups: Model3D['groups'] = [], at = new Uint32Array(sizes.length), used: Material3D[] = [];
  let start = 0;
  sizes.forEach((count, i) => {
    at[i] = start;
    if (count) { groups.push({ start, count, material: used.length }); used.push(parts.materials[i]); }
    start += count;
  });
  let sorted = indices;
  if (groups.length > 1) {
    sorted = new Uint32Array(indices.length);
    for (let t = 0; t < slots.length; t++) for (let k = 0; k < 3; k++) sorted[at[slots[t]]++] = indices[t * 3 + k];
  }
  return {
    positions, normals: parts.normals ?? null, colors: parts.colors ?? null, uvs: parts.uvs ?? null, indices: sorted, groups,
    materials: used.length ? used : parts.materials.slice(0, 1), bounds, up, format, ...(parts.rig ? { rig: parts.rig } : {}),
  };
}

/** Gives equal positions one number. `first` holds a vertex for each number. */
export function weld(positions: Float32Array): { ids: Uint32Array; first: Uint32Array } {
  const n = positions.length / 3, mask = (1 << Math.ceil(Math.log2(n * 2 + 2))) - 1;
  const table = new Int32Array(mask + 1).fill(-1), ids = new Uint32Array(n), first = new Uint32Array(n);
  let count = 0;
  const same = positions.slice(), bits = new Int32Array(same.buffer);
  for (let i = 0; i < same.length; i++) same[i] += 0; // joins -0 and 0
  for (let i = 0; i < n; i++) {
    const x = bits[i * 3], y = bits[i * 3 + 1], z = bits[i * 3 + 2];
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    for (h = (h ^ (h >>> 13)) & mask; ; h = (h + 1) & mask) {
      const id = table[h];
      if (id < 0) { first[count] = i; table[h] = ids[i] = count++; break; }
      const v = first[id] * 3;
      if (bits[v] === x && bits[v + 1] === y && bits[v + 2] === z) { ids[i] = id; break; }
    }
  }
  return { ids, first: first.slice(0, count) };
}
/** Copies `size` numbers of each listed vertex. */
export function pick<T extends Float32Array | Uint16Array>(from: T, size: number, list: ArrayLike<number>): T {
  const out = new (from.constructor as new (n: number) => T)(list.length * size);
  for (let i = 0, o = 0; i < list.length; i++) for (let k = 0, v = list[i] * size; k < size; k++) out[o++] = from[v++];
  return out;
}

/** Cuts a polygon, also a concave one, into triangles. Corners are vertex numbers. */
export function triangulate(corners: ArrayLike<number>, positions: ArrayLike<number>, add: (a: number, b: number, c: number) => void): void {
  const n = corners.length;
  if (n === 3) return add(0, 1, 2);
  // The normal of the whole outline (Newell) says which plane to look at it in.
  const normal = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = corners[i] * 3, b = corners[(i + 1) % n] * 3;
    for (let k = 0; k < 3; k++) {
      const u = (k + 1) % 3, v = (k + 2) % 3;
      normal[k] += (positions[a + u] - positions[b + u]) * (positions[a + v] + positions[b + v]);
    }
  }
  const size = normal.map(Math.abs), axis = size.indexOf(Math.max(...size)), side = Math.sign(normal[axis]);
  const x = (i: number) => positions[corners[i] * 3 + ((axis + 1) % 3)], y = (i: number) => positions[corners[i] * 3 + ((axis + 2) % 3)];
  const turn = (a: number, b: number, c: number) => ((x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a))) * side;
  const left = Array.from({ length: n }, (_, i) => i);
  let convex = true;
  for (let i = 0; i < n && convex; i++) convex = turn(i, (i + 1) % n, (i + 2) % n) >= 0;
  if (!convex && n < 3000) {
    let misses = 0;
    for (let i = 0; left.length > 3 && misses <= left.length; ) {
      const m = left.length, a = left[i % m], b = left[(i + 1) % m], c = left[(i + 2) % m];
      const ear = turn(a, b, c) > 0 && left.every(p => p === a || p === b || p === c || turn(a, b, p) < 0 || turn(b, c, p) < 0 || turn(c, a, p) < 0);
      if (ear) { add(a, b, c); left.splice((i + 1) % m, 1); misses = 0; i %= left.length; } else { i++; misses++; }
    }
  }
  for (let i = 1; i + 1 < left.length; i++) add(left[0], left[i], left[i + 1]);
}
