export type Vec3 = readonly [number, number, number];
export type Mat4 = Float32Array;
export interface Transform3D {
  position?: Vec3;
  /** Local Euler angles in radians, applied X, Y, Z. */
  rotation?: Vec3;
  scale?: Vec3 | number;
  /** Overrides position, rotation and scale. Column major. */
  matrix?: Mat4;
}
export interface Camera3D {
  eye: Vec3;
  target: Vec3;
  up?: Vec3;
  near?: number;
  far?: number;
  /** Vertical FOV in radians. Set orthoHeight for an orthographic camera. */
  fov?: number;
  orthoHeight?: number;
}
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function unit(a: Vec3): Vec3 {
  const d = Math.hypot(...a);
  if (!(d > 1e-10 && Number.isFinite(d))) throw new RangeError('Degenerate direction');
  return [a[0] / d, a[1] / d, a[2] / d];
}
export function multiply4(a: Mat4, b: Mat4, out: Mat4 = new Float32Array(16)) {
  for (let c = 0; c < 16; c += 4)
    for (let i = 0; i < 4; i++)
      out[c + i] = a[i] * b[c] + a[4 + i] * b[c + 1] + a[8 + i] * b[c + 2] + a[12 + i] * b[c + 3];
  return out;
}
export function transform3D(p: Transform3D = {}): Mat4 {
  if (p.matrix) {
    const m = p.matrix;
    if (
      m.length !== 16 ||
      !m.every(Number.isFinite) ||
      m[3] ||
      m[7] ||
      m[11] ||
      m[15] !== 1 ||
      !dot([m[0], m[1], m[2]], cross([m[4], m[5], m[6]], [m[8], m[9], m[10]]))
    )
      throw new RangeError('Expected invertible affine matrix');
    return m;
  }
  const [x, y, z] = p.position ?? [0, 0, 0],
    [rx, ry, rz] = p.rotation ?? [0, 0, 0];
  const [a, b, c] = typeof p.scale === 'number' ? [p.scale, p.scale, p.scale] : (p.scale ?? [1, 1, 1]);
  if (!a || !b || !c || ![x, y, z, rx, ry, rz, a, b, c].every(Number.isFinite))
    throw new RangeError('Invalid transform');
  const X = Math.cos(rx),
    Y = Math.cos(ry),
    Z = Math.cos(rz),
    i = Math.sin(rx),
    j = Math.sin(ry),
    k = Math.sin(rz);
  return new Float32Array([
    a * Y * Z,
    a * Y * k,
    -a * j,
    0,
    b * (i * j * Z - X * k),
    b * (i * j * k + X * Z),
    b * i * Y,
    0,
    c * (X * j * Z + i * k),
    c * (X * j * k - i * Z),
    c * X * Y,
    0,
    x,
    y,
    z,
    1,
  ]);
}
export function viewProjection(camera: Camera3D, aspect: number) {
  const { eye: e, target: t, near: n = 0.05, far: f = 200, fov = Math.PI / 3, orthoHeight: h } = camera;
  if (
    !(
      aspect > 0 &&
      n > 0 &&
      f > n &&
      Number.isFinite(f) &&
      Number.isFinite(aspect) &&
      (h !== undefined ? h > 0 && Number.isFinite(h) : fov > 0 && fov < Math.PI)
    )
  )
    throw new RangeError('Invalid camera frustum');
  const back = unit([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
  let ax = cross(camera.up ?? [0, 1, 0], back);
  if (Math.hypot(...ax) < 1e-6) ax = cross(Math.abs(back[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], back);
  const x = unit(ax),
    y = cross(back, x);
  const view = new Float32Array([
    x[0],
    y[0],
    back[0],
    0,
    x[1],
    y[1],
    back[1],
    0,
    x[2],
    y[2],
    back[2],
    0,
    -dot(x, e),
    -dot(y, e),
    -dot(back, e),
    1,
  ]);
  const k = h ? 2 / h : 1 / Math.tan(fov / 2);
  const proj = new Float32Array([
    k / aspect,
    0,
    0,
    0,
    0,
    k,
    0,
    0,
    0,
    0,
    (h ? 2 : f + n) / (n - f),
    h ? 0 : -1,
    0,
    0,
    (h ? f + n : 2 * f * n) / (n - f),
    h ? 1 : 0,
  ]);
  return multiply4(proj, view);
}
/** Reject an object only when its whole local bounding box lies beyond one clip plane. */
export function visibleBox(vp: Mat4, world: Mat4, b: ArrayLike<number>, padding = 0, scratch?: Mat4) {
  const m = multiply4(vp, world, scratch);
  for (let row = 0; row < 3; row++)
    for (let s = -1; s <= 1; s += 2) {
      let max = m[15] + s * m[12 + row];
      for (let j = 0; j < 3; j++) {
        const v = m[j * 4 + 3] + s * m[j * 4 + row];
        max += v * (v < 0 ? b[j] - padding : b[3 + j] + padding);
      }
      if (max < 0) return false;
    }
  return true;
}
