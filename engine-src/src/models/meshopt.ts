/* Unpacks EXT_meshopt_compression and its successor KHR_meshopt_compression, by the specification:
   https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_meshopt_compression */
export interface Packed { buffer: number; byteOffset?: number; byteLength: number; byteStride: number; count: number; mode: string; filter?: string }

const fail = (): never => { throw Error('Сжатая модель повреждена или записана в новой версии формата'); };

export function unpack(data: Uint8Array, { count, byteStride: stride, mode, filter = 'NONE' }: Packed): Uint8Array {
  if (!(count >= 0 && stride > 0 && count * stride <= 2 ** 31)) fail();
  const out = new Uint8Array(count * stride);
  if (mode === 'ATTRIBUTES') attributes(data, count, stride, out);
  else {
    if (stride !== 2 && stride !== 4) fail();
    const list = mode === 'TRIANGLES' ? triangles(data, count) : mode === 'INDICES' ? sequence(data, count) : fail();
    if (stride === 2) new Uint16Array(out.buffer).set(list); else new Uint32Array(out.buffer).set(list);
  }
  if (filter === 'OCTAHEDRAL') octahedral(stride === 4 ? new Int8Array(out.buffer) : new Int16Array(out.buffer), stride === 4 ? 127 : 32767);
  else if (filter === 'QUATERNION') quaternions(new Int16Array(out.buffer));
  else if (filter === 'EXPONENTIAL') exponents(out);
  else if (filter === 'COLOR') colors(stride === 4 ? out : new Uint16Array(out.buffer), stride === 4 ? 8 : 16);
  else if (filter !== 'NONE') fail();
  return out;
}

/** Bits for a packed number, by the mode of its group. The first four rows are the control modes of version 1, the last one is version 0. */
const WIDTHS = [[0, 1, 2, 4], [1, 2, 4, 8], [], [], [0, 2, 4, 8]];
/** Each byte of an element is a stream of its own: differences from the element before, in groups of sixteen. */
function attributes(data: Uint8Array, count: number, stride: number, out: Uint8Array): void {
  const version = data[0] - 0xa0, channels = stride >> 2, tail = version ? stride + channels : stride, end = data.length - Math.max(tail, version ? 24 : 32);
  if ((version !== 0 && version !== 1) || end < 1 || stride > 256 || stride % 4) fail();
  const block = Math.min(256, Math.floor(8192 / stride) & ~15), last = data.slice(data.length - tail, data.length - tail + stride), modes = version ? data.subarray(data.length - channels) : new Uint8Array(channels);
  let at = 1;
  for (let from = 0; from < count; from += block) {
    const size = Math.min(block, count - from), groups = Math.ceil(size / 16), start = from * stride, control = at;
    if (version) at += channels;
    for (let byte = 0; byte < stride; byte++) {
      const how = version ? (data[control + (byte >> 2)] >> ((byte & 3) * 2)) & 3 : 4, head = at;
      if (how === 2) continue; // `out` is all zeros
      if (how === 3) {
        if (at + size > end) fail();
        for (let i = 0; i < size; i++) out[start + i * stride + byte] = data[at + i];
        at += size;
        continue;
      }
      at += Math.ceil(groups / 4);
      for (let g = 0; g < groups; g++) {
        const width = WIDTHS[how][(data[head + (g >> 2)] >> ((g & 3) * 2)) & 3], full = (1 << width) - 1;
        // Small numbers are packed. The largest one means that the real number follows the group.
        let extra = at + width * 2;
        if (extra > end) fail();
        if (width) for (let i = 0; i < 16; i++) {
          let d = width === 8 ? data[at + i] : (data[at + ((i * width) >> 3)] >> (width === 1 ? i & 7 : 8 - width - ((i * width) & 7))) & full;
          if (width < 8 && d === full) d = data[extra++];
          if (g * 16 + i < size) out[start + (g * 16 + i) * stride + byte] = d;
        }
        at = extra;
        if (at > end) fail();
      }
    }
    for (let c = 0; c < channels; c++) restore(out, start + c * 4, size, stride, last, c * 4, modes[c]);
  }
  if (at !== end) fail();
}
/** Turns differences back into values for four bytes of every element: byte by byte, by two, or all four together. */
function restore(out: Uint8Array, at: number, size: number, stride: number, last: Uint8Array, l: number, mode: number): void {
  if (mode === 0) for (let k = 0; k < 4; k++) {
    let value = last[l + k];
    for (let i = 0, o = at + k; i < size; i++, o += stride) { const d = out[o]; out[o] = value = (value + ((d >> 1) ^ -(d & 1))) & 255; }
    last[l + k] = value;
  } else if (mode === 1) for (let k = 0; k < 4; k += 2) {
    let value = last[l + k] | (last[l + k + 1] << 8);
    for (let i = 0, o = at + k; i < size; i++, o += stride) { const d = out[o] | (out[o + 1] << 8); value = (value + ((d >> 1) ^ -(d & 1))) & 65535; out[o] = value; out[o + 1] = value >> 8; }
    last[l + k] = value; last[l + k + 1] = value >> 8;
  } else if ((mode & 15) === 2) {
    const turn = mode >> 4;
    let value = last[l] | (last[l + 1] << 8) | (last[l + 2] << 16) | (last[l + 3] << 24);
    for (let i = 0, o = at; i < size; i++, o += stride) {
      const d = out[o] | (out[o + 1] << 8) | (out[o + 2] << 16) | (out[o + 3] << 24);
      value ^= (d >>> turn) | (d << ((32 - turn) & 31));
      for (let k = 0; k < 4; k++) out[o + k] = value >> (k * 8);
    }
    for (let k = 0; k < 4; k++) last[l + k] = value >> (k * 8);
  } else fail();
}

/** A reader of numbers of seven bits a byte. */
function deltas(data: Uint8Array, at: number, end: number) {
  const next = () => {
    let value = 0;
    for (let shift = 0; shift < 35; shift += 7) { if (at >= end) fail(); const b = data[at++]; value |= (b & 127) << shift; if (b < 128) break; }
    return value >>> 0;
  };
  return { next, byte: () => (at < end ? data[at++] : fail()), signed: () => { const v = next(); return (v >>> 1) ^ -(v & 1); }, done: () => at === end };
}
/** Triangles that share edges and vertices with the sixteen used last. */
function triangles(data: Uint8Array, count: number): Uint32Array {
  const total = count / 3, end = data.length - 16, out = new Uint32Array(count);
  if (data[0] !== 0xe1 || count % 3 || 1 + total > end) fail();
  const read = deltas(data, 1 + total, end), edges = new Uint32Array(32).fill(0xffffffff), vertices = new Uint32Array(16).fill(0xffffffff);
  let e = 0, v = 0, next = 0, last = 0;
  const vertex = (x: number) => { vertices[v++ & 15] = x; };
  const edge = (a: number, b: number) => { const i = (e++ & 15) * 2; edges[i] = a; edges[i + 1] = b; };
  for (let t = 0; t < total; t++) {
    const code = data[1 + t];
    let a = 0, b = 0, c = 0;
    if (code < 0xf0) {
      const i = ((e - 1 - (code >> 4)) & 15) * 2, how = code & 15;
      a = edges[i]; b = edges[i + 1];
      if (how === 0) vertex((c = next++));
      else if (how < 13) c = vertices[(v - 1 - how) & 15];
      else vertex((c = last = (last + (how === 13 ? -1 : how === 14 ? 1 : read.signed())) >>> 0));
      edge(c, b); edge(a, c);
    } else {
      // 0xfe and 0xff carry their second half in the data, the others in the table at the end.
      const far = code >= 0xfe, half = far ? read.byte() : data[end + (code & 15)], hb = half >> 4, hc = half & 15;
      if (far && half === 0) next = 0;
      const pick = (how: number) => (how === 0 ? next++ : how === 15 && far ? 0 : vertices[(v - how) & 15]);
      const explicit = () => (last = (last + read.signed()) >>> 0);
      a = code === 0xff ? 0 : next++; b = pick(hb); c = pick(hc);
      if (code === 0xff) a = explicit();
      if (far && hb === 15) b = explicit();
      if (far && hc === 15) c = explicit();
      vertex(a);
      if (hb === 0 || (far && hb === 15)) vertex(b);
      if (hc === 0 || (far && hc === 15)) vertex(c);
      edge(b, a); edge(c, b); edge(a, c);
    }
    out[t * 3] = a; out[t * 3 + 1] = b; out[t * 3 + 2] = c;
  }
  if (!read.done()) fail();
  return out;
}
/** Any other indices: differences from one of two running numbers. */
function sequence(data: Uint8Array, count: number): Uint32Array {
  if (data[0] !== 0xd1) fail();
  const read = deltas(data, 1, data.length - 4), last = [0, 0], out = new Uint32Array(count);
  for (let i = 0; i < count; i++) { const n = read.next(), v = n >>> 1; out[i] = last[n & 1] = (last[n & 1] + ((v >>> 1) ^ -(v & 1))) >>> 0; }
  if (!read.done()) fail();
  return out;
}

/** Normals folded into a square. The third number says how long one is. */
function octahedral(a: Int8Array | Int16Array, max: number): void {
  for (let i = 0; i < a.length; i += 4) {
    let x = a[i], y = a[i + 1];
    const z = a[i + 2] - Math.abs(x) - Math.abs(y), fold = Math.max(-z, 0);
    x += x >= 0 ? -fold : fold; y += y >= 0 ? -fold : fold;
    const k = max / Math.sqrt(x * x + y * y + z * z);
    a[i] = nearest(x * k); a[i + 1] = nearest(y * k); a[i + 2] = nearest(z * k);
  }
}
/** Rotations without their largest part, which follows from the rest. */
function quaternions(a: Int16Array): void {
  for (let i = 0; i < a.length; i += 4) {
    const k = Math.SQRT1_2 / (a[i + 3] | 3), largest = a[i + 3] & 3, x = a[i] * k, y = a[i + 1] * k, z = a[i + 2] * k;
    const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
    [w, x, y, z].forEach((q, j) => { a[i + ((largest + j) & 3)] = nearest(q * 32767); });
  }
}
const nearest = (x: number) => Math.trunc(x + (x < 0 ? -0.5 : 0.5));
/** Floats as a whole number of 24 bits and a power of two of 8. */
function exponents(bytes: Uint8Array): void {
  const whole = new Int32Array(bytes.buffer), real = new Float32Array(bytes.buffer);
  for (let i = 0; i < whole.length; i++) { const v = whole[i]; real[i] = ((v << 8) >> 8) * 2 ** (v >> 24); }
}
/** Colours as brightness and two differences. The top bit of the fourth number tells how many bits are in use. */
function colors(a: Uint8Array | Uint16Array, bits: number): void {
  const signed = (x: number) => (x << (32 - bits)) >> (32 - bits);
  for (let i = 0; i < a.length; i += 4) {
    const max = 2 ** (32 - Math.clz32(a[i + 3])) - 1, k = (2 ** bits - 1) / max, y = a[i], co = signed(a[i + 1]), cg = signed(a[i + 2]), alpha = a[i + 3] & (max >> 1);
    [y + co - cg, y + cg, y - co - cg, (alpha << 1) | (alpha & 1)].forEach((x, j) => { a[i + j] = Math.round(x * k); });
  }
}
