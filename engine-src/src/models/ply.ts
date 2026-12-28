import type { Files } from './files';
import { integers, type Integers } from './grow';
import { finish, linear, material, triangulate } from './mesh';
import { TextReader } from './text';
import type { Model3D } from './types';

type Get = (view: DataView, at: number, little: boolean) => number;
interface Kind { size: number; get: Get; whole: boolean }
const kind = (size: number, whole: boolean, get: Get): Kind => ({ size, whole, get });
const I8 = kind(1, true, (v, at) => v.getInt8(at)), U8 = kind(1, true, (v, at) => v.getUint8(at)), I16 = kind(2, true, (v, at, l) => v.getInt16(at, l)), U16 = kind(2, true, (v, at, l) => v.getUint16(at, l));
const I32 = kind(4, true, (v, at, l) => v.getInt32(at, l)), U32 = kind(4, true, (v, at, l) => v.getUint32(at, l)), F32 = kind(4, false, (v, at, l) => v.getFloat32(at, l)), F64 = kind(8, false, (v, at, l) => v.getFloat64(at, l));
const KINDS: Record<string, Kind> = { char: I8, uchar: U8, short: I16, ushort: U16, int: I32, uint: U32, float: F32, double: F64, int8: I8, uint8: U8, int16: I16, uint16: U16, int32: I32, uint32: U32, float32: F32, float64: F64 };
interface Property { name: string; type: Kind; length: Kind | null }
interface Header { format: string; elements: { name: string; count: number; properties: Property[] }[]; textures: string[]; end: number }

function readHeader(bytes: Uint8Array): Header {
  const text = new TextReader(bytes), header: Header = { format: '', elements: [], textures: [], end: 0 };
  do {
    if (!text.more()) continue;
    const word = text.word(), rest = text.rest(), p = rest.split(/\s+/);
    if (word === 'format') header.format = p[0];
    else if (word === 'comment' && /^texturefile\s/i.test(rest)) header.textures.push(rest.replace(/^\S+\s+/, ''));
    else if (word === 'element') header.elements.push({ name: p[0], count: Number(p[1]), properties: [] });
    else if (word === 'property') {
      const list = p[0] === 'list', property = { name: p[list ? 3 : 1], type: KINDS[p[list ? 2 : 0]], length: list ? KINDS[p[1]] : null };
      if (!property.type || (list && !property.length)) throw Error(`Неизвестный тип данных в файле PLY: ${rest}`);
      header.elements[header.elements.length - 1]?.properties.push(property);
    } else if (word === 'end_header') { text.nextLine(); header.end = text.at; return header; }
  } while (text.nextLine());
  throw Error('Файл PLY поврежден или обрезан');
}
export const plyFiles = (bytes: Uint8Array): string[] => readHeader(bytes).textures;

export function parsePly(bytes: Uint8Array, files: Files): Model3D {
  const { format, elements, textures, end } = readHeader(bytes);
  if (!['ascii', 'binary_little_endian', 'binary_big_endian'].includes(format)) throw Error(`Неизвестный вид файла PLY: ${format}`);
  const text = new TextReader(bytes), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), little = format !== 'binary_big_endian';
  let at = (text.at = end);
  const next = format === 'ascii'
    ? () => { if (!text.skip()) throw Error('Файл PLY поврежден или обрезан'); return text.number(); }
    : (type: Kind) => { const from = at; at += type.size; if (at > bytes.length) throw Error('Файл PLY поврежден или обрезан'); return type.get(view, from, little); };

  const vertex: Record<string, Float64Array> = {}, types: Record<string, Kind> = {};
  // Faces lie one after another: the number of corners, then the corners. A face may come before the vertices it uses.
  const faces = integers(), corner = new Map<number, number[]>();
  let count = 0;
  for (const { name, count: n, properties } of elements) {
    if (!(n >= 0 && n <= bytes.length)) throw Error('Файл PLY поврежден или обрезан');
    const columns = name === 'vertex' ? properties.map(p => (p.length ? null : new Float64Array(n))) : [];
    if (name === 'vertex') {
      count = n;
      properties.forEach((p, i) => { if (columns[i]) { vertex[p.name.toLowerCase()] = columns[i]!; types[p.name.toLowerCase()] = p.type; } });
    }
    const isCorners = properties.map(p => !!p.length && (p.name === 'vertex_indices' || p.name === 'vertex_index') && (name === 'face' || name === 'tristrips'));
    for (let i = 0; i < n; i++) {
      let start = -1, uv: number[] | null = null;
      for (let j = 0; j < properties.length; j++) {
        const { length, type, name: what } = properties[j];
        if (!length) { const x = next(type), to = columns[j]; if (to) to[i] = x; continue; }
        const many = next(length);
        if (!(many >= 0 && many <= bytes.length)) throw Error('Файл PLY поврежден или обрезан');
        if (isCorners[j] && name === 'face') {
          start = faces.add(many + 1);
          faces.data[start] = many;
          for (let k = 1; k <= many; k++) faces.data[start + k] = next(type);
          continue;
        }
        const list: number[] = [];
        for (let k = 0; k < many; k++) list.push(next(type));
        if (isCorners[j]) strips(list, faces); else if (what === 'texcoord') uv = list;
      }
      if (start >= 0 && uv && uv.length === faces.data[start] * 2) corner.set(start, uv);
    }
  }
  const column = (...names: string[]) => names.find(n => vertex[n]);
  const gather = (names: (string | undefined)[], map: (x: number, name: string) => number = x => x) => {
    if (names.some(n => !n)) return null;
    const out = new Float32Array(count * names.length);
    names.forEach((n, k) => { const from = vertex[n!]; for (let i = 0; i < count; i++) out[i * names.length + k] = map(from[i], n!); });
    return out;
  };
  let positions = gather(['x', 'y', 'z'].map(n => column(n)));
  if (!positions) throw Error('В файле PLY нет координат вершин');
  let normals = gather(['nx', 'ny', 'nz'].map(n => column(n)));
  let colors = gather(['red', 'green', 'blue'].map(n => column(n, 'diffuse_' + n, n[0])), (x, n) => linear(types[n].whole ? x / (2 ** (types[n].size * 8) - 1) : x));
  let uvs = gather([column('s', 'u', 'texture_u'), column('t', 'v', 'texture_v')]);
  if (uvs) for (let i = 1; i < uvs.length; i += 2) uvs[i] = 1 - uvs[i];

  const indices = integers(), source: number[] = [], own: number[] = [], split = corner.size > 0, from = positions, all = faces.data;
  for (let at = 0; at < faces.length; at += all[at] + 1) {
    const many = all[at], first = at + 1, uv = split ? corner.get(at) : null;
    if (many < 3) continue;
    for (let k = 0; k < many; k++) if (all[first + k] >= count) throw Error(`Грань в файле PLY ссылается на вершину ${all[first + k] | 0}, а их всего ${count}`);
    // Texture coordinates of a corner, not of a vertex: every corner needs a vertex of its own.
    const made = source.length;
    if (split) for (let k = 0; k < many; k++) { own.push(uv ? uv[k * 2] : 0, uv ? 1 - uv[k * 2 + 1] : 0); source.push(all[first + k]); }
    const add = (a: number, b: number, c: number) => {
      const to = indices.add(3), out = indices.data;
      if (split) { out[to] = made + a; out[to + 1] = made + b; out[to + 2] = made + c; } else { out[to] = all[first + a]; out[to + 1] = all[first + b]; out[to + 2] = all[first + c]; }
    };
    if (many === 3) add(0, 1, 2); else triangulate(all.subarray(first, first + many), from, add);
  }
  if (split) {
    const copy = (from: Float32Array | null) => from && Float32Array.from({ length: source.length * 3 }, (_, i) => from[source[(i / 3) | 0] * 3 + (i % 3)]);
    positions = copy(positions)!; normals = copy(normals); colors = copy(colors); uvs = new Float32Array(own);
  }
  const look = material('default');
  if (textures.length && uvs) look.texture = files.texture(textures[0]);
  return finish({ positions, normals, colors, uvs, indices: indices.done(), slots: new Uint8Array(indices.length / 3), materials: [look] }, 'ply');
}
/** Each number after the second one adds a triangle, turned over every other time. -1 starts a new strip. */
function strips(list: number[], faces: Integers): void {
  for (let i = 0, from = 0; i < list.length; i++) {
    if (list[i] < 0) { from = i + 1; continue; }
    if (i - from < 2) continue;
    const at = faces.add(4), turned = (i - from) % 2;
    faces.data[at] = 3; faces.data[at + 1] = list[turned ? i - 1 : i - 2]; faces.data[at + 2] = list[turned ? i - 2 : i - 1]; faces.data[at + 3] = list[i];
  }
}
