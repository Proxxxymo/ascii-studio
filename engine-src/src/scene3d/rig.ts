import type { Model3D, ModelRig } from '../models/types';
import type { Shape3D, Skin3D } from './resources';

/** One count for all rigs, since they may share buffers. */
let versions = 0;

export interface ClipState {
  /** Name or index of a clip. Omit to hold the pose the file was saved in. */
  clip?: string | number;
  /** Seconds. Any order: a pose depends only on its time, so scrubbing and export match playback. */
  time?: number;
  /** Default true. False holds the last frame. */
  loop?: boolean;
}
export interface Rig3D {
  readonly clips: readonly { name: string; duration: number }[];
  /** Assign to `node.skin` of the node that draws the model. */
  readonly skin: Skin3D;
  /** Writes the palette in place. With `to`, blends the two clips by `weight`, 0 to 1. */
  pose(from: ClipState, to?: ClipState & { weight: number }): void;
}
const slerp = (out: Float64Array, at: number, a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, t: number) => {
  let cos = 0, x = 0;
  for (let k = 0; k < 4; k++) cos += a[i + k] * b[j + k];
  const sign = cos < 0 ? -1 : 1, angle = Math.acos(Math.min(1, cos * sign));
  const s = Math.sin(angle), p = s > 1e-4 ? Math.sin((1 - t) * angle) / s : 1 - t, q = (s > 1e-4 ? Math.sin(t * angle) / s : t) * sign;
  const v = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) { v[k] = p * a[i + k] + q * b[j + k]; x += v[k] * v[k]; }
  x = Math.sqrt(x) || 1;
  for (let k = 0; k < 4; k++) out[at + k] = v[k] / x;
};
/** Plays the clips of a loaded glTF or GLB: bones on the GPU, shapes of the face and body here. One rig per character; the model itself is shared. */
export function createRig(model: Model3D): Rig3D {
  const rig = model.rig as ModelRig;
  if (!rig) throw Error('The model has no skeleton or animation');
  const n = rig.parents.length, a = rig.rest.slice(), b = rig.rest.slice(), world = new Float64Array(n * 16);
  const palette = rig.bones.map(() => new Float32Array(16));
  const find = (clip: string | number) => {
    const found = typeof clip === 'number' ? rig.clips[clip] : rig.clips.find(c => c.name === clip);
    if (!found) throw Error('Unknown clip ' + clip);
    return found;
  };
  const sample = (out: Float64Array, { clip, time = 0, loop = true }: ClipState) => {
    out.set(rig.rest);
    if (clip === undefined) return;
    const { duration, channels } = find(clip);
    const t = duration > 0 ? (loop ? ((time % duration) + duration) % duration : Math.max(0, Math.min(duration, time))) : 0;
    for (const { at, size, turn, times, values, mode } of channels) {
      const stride = mode === 'CUBICSPLINE' ? size * 3 : size, shift = mode === 'CUBICSPLINE' ? size : 0;
      let lo = 0, hi = times.length - 1;
      if (t <= times[0]) hi = 0; else if (t >= times[hi]) lo = hi;
      else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
      const i = lo * stride + shift, j = hi * stride + shift;
      if (lo === hi || hi === 0 || mode === 'STEP') { const from = hi === 0 ? shift : i; for (let k = 0; k < size; k++) out[at + k] = values[from + k]; continue; }
      const span = times[hi] - times[lo], u = (t - times[lo]) / span;
      if (mode === 'CUBICSPLINE') {
        const u2 = u * u, u3 = u2 * u; let length = 0;
        for (let k = 0; k < size; k++) {
          const v = (2 * u3 - 3 * u2 + 1) * values[i + k] + (u3 - 2 * u2 + u) * span * values[i + size + k] + (3 * u2 - 2 * u3) * values[j + k] + (u3 - u2) * span * values[j - size + k];
          out[at + k] = v; length += v * v;
        }
        if (turn) { length = Math.sqrt(length) || 1; for (let k = 0; k < 4; k++) out[at + k] /= length; }
      } else if (turn) slerp(out, at, values, i, values, j, u);
      else for (let k = 0; k < size; k++) out[at + k] = values[i + k] * (1 - u) + values[j + k] * u;
    }
  };
  const corners = rig.joints.length * 0.75, shape: Shape3D | undefined = rig.shapes.length ? { positions: new Float32Array(corners), normals: new Float32Array(corners), version: 0 } : undefined;
  const shown = new Float64Array(a.length - n * 10).fill(NaN);
  /** Adds up the shapes with their weights. The resting ones are in the model, so only the difference counts. */
  const reshape = (to: Shape3D) => {
    if (shown.every((w, i) => w === a[n * 10 + i])) return;
    shown.set(a.subarray(n * 10));
    to.positions.fill(0); to.normals.fill(0);
    for (const { weight, vertices, positions, normals } of rig.shapes) {
      const w = a[weight] - rig.rest[weight];
      if (w) for (let i = 0, from = 0; i < vertices.length; i++) for (let k = 0, o = vertices[i] * 3; k < 3; k++, o++, from++) { to.positions[o] += positions[from] * w; if (normals) to.normals[o] += normals[from] * w; }
    }
    to.version = ++versions;
  };
  const local = new Float64Array(16);
  const pose: Rig3D['pose'] = (from, to) => {
    sample(a, from);
    if (to && to.weight > 0) {
      sample(b, to);
      const w = Math.min(1, to.weight);
      for (let i = 0; i < n * 10; i += 10) {
        slerp(a, i + 3, a, i + 3, b, i + 3, w);
        for (const k of [0, 1, 2, 7, 8, 9]) a[i + k] += (b[i + k] - a[i + k]) * w;
      }
      for (let i = n * 10; i < a.length; i++) a[i] += (b[i] - a[i]) * w;
    }
    // Parents come first in rig.order.
    for (const i of rig.order) {
      const o = i * 10, fixed = rig.matrices[i];
      if (fixed) local.set(fixed);
      else {
        const x = a[o + 3], y = a[o + 4], z = a[o + 5], w = a[o + 6], sx = a[o + 7], sy = a[o + 8], sz = a[o + 9];
        local.set([(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
          2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
          2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, a[o], a[o + 1], a[o + 2], 1]);
      }
      const parent = rig.parents[i];
      if (parent < 0) world.set(local, i * 16); else product(world, parent * 16, local, 0, world, i * 16);
    }
    rig.bones.forEach(({ node, inverse }, i) => product(world, node * 16, inverse, 0, palette[i], 0));
    if (shape) reshape(shape);
  };
  pose(rig.clips.length ? { clip: 0 } : {});
  return { clips: rig.clips.map(({ name, duration }) => ({ name, duration })), skin: { joints: rig.joints, weights: rig.weights, palette, ...(shape ? { shape } : {}) }, pose };
}
function product(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float64Array | Float32Array, o: number) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    out[o + c * 4 + r] = a[i + r] * b[j + c * 4] + a[i + 4 + r] * b[j + c * 4 + 1] + a[i + 8 + r] * b[j + c * 4 + 2] + a[i + 12 + r] * b[j + c * 4 + 3];
}
