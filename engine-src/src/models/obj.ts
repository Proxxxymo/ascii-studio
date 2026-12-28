import type { Files } from './files';
import { floats, integers } from './grow';
import { finish, linear, material, triangulate } from './mesh';
import { TextReader } from './text';
import type { Material3D, Model3D } from './types';

/** Reads Wavefront OBJ: polygons, vertex colors, texture coordinates, normals, and materials from its MTL files. */
export function parseObj(bytes: Uint8Array, files: Files): Model3D {
  const text = new TextReader(bytes);
  const v = floats(), vt = floats(), vn = floats(), positions = floats(), uvs = floats(), normals = floats(), colors = floats();
  const indices = integers(), slots = integers(), rgb: number[] = [];
  const library = new Map<string, Material3D>(), slotOf = new Map<string, number>(), materials: Material3D[] = [];
  // Corners with the same numbers become one vertex. Each position keeps a chain of the vertices made from it.
  // `last` holds the newest vertex of a position plus one, `made` its numbers and the vertex before it.
  let last = new Uint32Array(4096);
  const made = integers();
  let slot = -1, hasUv = false, noNormal = false;
  const use = (name: string) => {
    if (!slotOf.has(name)) { slotOf.set(name, materials.length); materials.push(library.get(name) ?? material(name, 0.8)); }
    slot = slotOf.get(name)!;
  };
  const vertex = (p: number, t: number, n: number) => {
    if (p >= last.length) { const more = new Uint32Array(Math.max(p + 1, last.length * 2, v.length / 3)); more.set(last); last = more; }
    // Texture and normal numbers are kept plus one, so that zero means none.
    for (let i = last[p]; i > 0; i = made.data[i * 3 - 1]) if (made.data[i * 3 - 3] === t + 1 && made.data[i * 3 - 2] === n + 1) return i - 1;
    const m = made.add(3), i = m / 3, o = positions.add(3), u = uvs.add(2);
    made.data[m] = t + 1; made.data[m + 1] = n + 1; made.data[m + 2] = last[p];
    last[p] = i + 1;
    for (let k = 0; k < 3; k++) positions.data[o + k] = v.data[p * 3 + k];
    if (rgb.length) { const c = colors.add(i * 3 + 3 - colors.length); colors.data.fill(1, c, i * 3); for (let k = 0; k < 3; k++) colors.data[i * 3 + k] = rgb[p * 3 + k] ?? 1; }
    if (t >= 0) { hasUv = true; uvs.data[u] = vt.data[t * 2]; uvs.data[u + 1] = 1 - vt.data[t * 2 + 1]; }
    if (n < 0) noNormal = true;
    else if (!noNormal) { const q = normals.add(3); for (let k = 0; k < 3; k++) normals.data[q + k] = vn.data[n * 3 + k]; }
    return i;
  };
  // Numbers start at one, negative ones count back from the last line read.
  const number = (count: number) => {
    const i = text.integer(), at = i < 0 ? count + i : i - 1;
    if (!(at >= 0 && at < count)) throw Error(`Грань в файле OBJ ссылается на строку ${i}, а их всего ${count}`);
    return at;
  };
  const row = (out: typeof v, size: number) => { const at = out.add(size); for (let k = 0; k < size; k++) out.data[at + k] = text.more() ? text.number() : 0; };
  const points: number[] = [], corners: number[] = []; // of one face, used again for the next
  const triangle = (a: number, b: number, c: number) => {
    const at = indices.add(3);
    indices.data[at] = corners[a]; indices.data[at + 1] = corners[b]; indices.data[at + 2] = corners[c];
    slots.push(slot);
  };
  const face = () => {
    points.length = corners.length = 0;
    while (text.more()) {
      if (text.bytes[text.at] === 35) break; // a comment
      const p = number(v.length / 3);
      let t = -1, n = -1;
      if (text.bytes[text.at] === 47) {
        text.at++;
        if (text.bytes[text.at] !== 47 && text.bytes[text.at] > 32) t = number(vt.length / 2);
        if (text.bytes[text.at] === 47) { text.at++; if (text.bytes[text.at] > 32) n = number(vn.length / 3); }
      }
      points.push(p); corners.push(vertex(p, t, n));
    }
    if (points.length < 3) return;
    if (slot < 0) { use('default'); if (rgb.length) materials[slot].color = [1, 1, 1, 1]; }
    if (points.length === 3) triangle(0, 1, 2); else triangulate(points, v.data, triangle);
  };
  do {
    if (!text.more()) continue;
    // These lines make up nearly the whole file, so they are recognised without making a string.
    const c = text.bytes[text.at], d = text.bytes[text.at + 1];
    if (c === 118 && !(d > 32)) {
      text.at++;
      const at = v.length;
      row(v, 3);
      if (!text.more()) continue;
      const extra: number[] = [];
      while (text.more() && extra.length < 4) { const x = text.number(); if (Number.isNaN(x)) break; extra.push(x); }
      if (extra.length >= 3) for (let k = 0; k < 3; k++) rgb[at + k] = linear(extra[extra.length - 3 + k]);
    } else if (text.is('vt')) { text.at += 2; row(vt, 2); }
    else if (text.is('vn')) { text.at += 2; row(vn, 3); }
    else if (text.is('f')) { text.at++; face(); }
    else if (text.is('usemtl')) { text.at += 6; text.more(); use(text.rest()); }
    else if (text.is('mtllib')) {
      text.at += 6; text.more();
      const name = text.rest(), whole = files.get(name);
      for (const file of whole ? [name] : name.split(/\s+/)) {
        const found = files.get(file);
        if (found) for (const m of parseMtl(found, files)) library.set(m.name, m);
      }
    }
  } while (text.nextLine());
  if (!indices.length && v.length) { for (let p = 0; p < v.length / 3; p++) vertex(p, -1, -1); }
  return finish({
    positions: positions.done(), uvs: hasUv ? uvs.done() : null, colors: rgb.length ? colors.done() : null,
    normals: noNormal ? null : normals.done(), indices: indices.done(), slots: slots.done(), materials: materials.length ? materials : [material('default', 0.8)],
  }, 'obj');
}

const lines = (bytes: Uint8Array) => new TextDecoder().decode(bytes).split(/\r\n|\n|\r/).map(line => {
  const [, key = '', value = ''] = /^\s*(\S+)\s*(.*?)\s*$/.exec(line) ?? [];
  return { key: key.toLowerCase(), value };
});
/** Drops options such as `-s 1 1 1` before the name of an image. The name itself may have spaces. */
function image(value: string): { path: string; clamp: boolean } {
  let clamp = false, rest = value;
  for (let m; (m = /^-(\w+)\s+/.exec(rest)); ) {
    rest = rest.slice(m[0].length);
    if (m[1] === 'clamp') clamp = /^on/i.test(rest);
    const values = { o: 3, s: 3, t: 3, mm: 2 }[m[1]] ?? 1;
    for (let i = 0; i < values && (values === 1 || /^[-+.\d]+\s/.test(rest)); i++) rest = rest.replace(/^\S+\s+/, '');
  }
  return { path: rest, clamp };
}
function parseMtl(bytes: Uint8Array, files: Files): Material3D[] {
  const out: Material3D[] = [];
  let colored = false;
  for (const { key, value } of lines(bytes)) {
    if (key === 'newmtl') { out.push(material(value, 0.8)); colored = false; continue; }
    const m = out[out.length - 1];
    if (!m) continue;
    const n = value.split(/\s+/).map(Number), color = () => [n[0], n[1] ?? n[0], n[2] ?? n[0]].map(c => linear(Number.isFinite(c) ? c : 0)) as [number, number, number];
    if (key === 'kd') { m.color = [...color(), m.color[3]]; colored = true; }
    else if (key === 'ke') m.emissive = color();
    else if (key === 'd' && Number.isFinite(n[n.length - 1])) m.color[3] = n[n.length - 1];
    else if (key === 'tr' && Number.isFinite(n[0])) m.color[3] = 1 - n[0];
    else if (key === 'map_kd') {
      const { path, clamp } = image(value);
      m.texture = files.texture(path, clamp ? 'clamp' : 'repeat');
      if (m.texture && !colored) m.color = [1, 1, 1, m.color[3]];
    }
  }
  return out;
}
export const objFiles = (bytes: Uint8Array): string[] => {
  const text = new TextReader(bytes), out: string[] = [];
  do { if (text.more() && text.is('mtllib')) { text.at += 6; text.more(); out.push(text.rest()); } } while (text.nextLine());
  return out;
};
export const mtlFiles = (bytes: Uint8Array): string[] => lines(bytes).filter(l => l.key === 'map_kd').map(l => image(l.value).path);
