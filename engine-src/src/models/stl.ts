import { floats } from './grow';
import { finish, material, pick, weld } from './mesh';
import { TextReader } from './text';
import type { Model3D } from './types';

/** STL holds loose triangles. Their own normals are often wrong, so they are not used. */
export function parseStl(bytes: Uint8Array): Model3D {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.length >= 84 ? view.getUint32(80, true) : -1;
  // Some binary files start with "solid" as text ones do. Only the size tells them apart.
  const text = new TextDecoder().decode(bytes.subarray(0, 5)).toLowerCase() === 'solid' && bytes.length !== 84 + count * 50;
  const points = text ? readText(bytes) : readBinary(view, count);
  if (!points.length) throw Error('В файле STL нет треугольников');
  const { ids, first } = weld(points);
  return finish({ positions: pick(points, 3, first), indices: ids, slots: new Uint8Array(ids.length / 3), materials: [material('default', 0.8)] }, 'stl', 'z');
}
function readBinary(view: DataView, count: number): Float32Array {
  if (count < 0 || 84 + count * 50 > view.byteLength) throw Error('Файл STL поврежден или обрезан');
  const out = new Float32Array(count * 9);
  for (let t = 0, o = 0; t < count; t++) for (let k = 0, at = 96 + t * 50; k < 9; k++, at += 4) out[o++] = view.getFloat32(at, true);
  return out;
}
function readText(bytes: Uint8Array): Float32Array {
  const text = new TextReader(bytes), out = floats();
  do {
    if (!text.more() || !text.is('vertex')) continue;
    text.at += 6;
    for (let k = 0; k < 3; k++) { text.more(); out.push(text.number()); }
  } while (text.nextLine());
  if (out.length % 9) throw Error('Файл STL поврежден или обрезан');
  return out.done();
}
