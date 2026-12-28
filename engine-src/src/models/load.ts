import { Files } from './files';
import { gltfNeeds, isGlb, parseGltf } from './gltf';
import { mtlFiles, objFiles, parseObj } from './obj';
import { parsePly, plyFiles } from './ply';
import { parseStl } from './stl';
import type { DracoDecode, Model3D, ModelDecoders, ModelFormat } from './types';

export { withNormals } from './normals';

type Data = Uint8Array | ArrayBuffer;
const toBytes = (data: Data) => (data instanceof Uint8Array ? data : new Uint8Array(data));

export interface ParseOptions {
  /** Name of the file. Helps to tell formats apart. */
  name?: string;
  format?: ModelFormat;
  /** Files next to the model, by path: materials, images, buffers. */
  files?: Record<string, Uint8Array | string>;
  /** For glTF packed with Draco. `loadModel` takes `decoders` and starts it when needed. */
  draco?: DracoDecode;
}
/** Reads GLB, glTF, OBJ, STL or PLY that is already in memory. */
export function parseModel(data: Data | string, options: ParseOptions = {}): Model3D {
  return parse(typeof data === 'string' ? new TextEncoder().encode(data) : toBytes(data), options, new Files(options.files));
}
export interface LoadOptions {
  name?: string;
  format?: ModelFormat;
  /** Gives a file that the model mentions, by its path. By default it is fetched next to the model. */
  read?: (path: string) => Promise<Data> | Data;
  /** Libraries for packed models. */
  decoders?: ModelDecoders;
}
/** Loads a model from an address, a file or memory, with everything it mentions. */
export async function loadModel(source: string | URL | Blob | Data, options: LoadOptions = {}): Promise<Model3D> {
  const url = typeof source === 'string' || source instanceof URL ? new URL(source, globalThis.location?.href) : null;
  const bytes = url ? await download(url) : source instanceof Blob ? new Uint8Array(await source.arrayBuffer()) : toBytes(source as Data);
  const name = options.name ?? url?.pathname ?? (source as File).name, format = options.format ?? detect(bytes, name), files = new Files();
  const read = options.read ?? (url ? (path: string) => download(new URL(/^[a-z][\w+.-]*:/i.test(path) ? path : path.split(/[\\/]/).map(encodeURIComponent).join('/'), url)) : null);
  const failed = new Set<string>();
  const fetchAll = (paths: string[]) => Promise.all([...new Set(paths)].map(async path => {
    try { if (!read) throw 0; const data = toBytes(await read(path)); files.add(path, data); return data; } catch { failed.add(path); return null; }
  }));
  if (format === 'obj') for (const mtl of await fetchAll(objFiles(bytes))) if (mtl) await fetchAll(mtlFiles(mtl));
  if (format === 'ply') await fetchAll(plyFiles(bytes));
  let draco: DracoDecode | undefined;
  if (format === 'glb' || format === 'gltf') {
    const needs = gltfNeeds(bytes);
    [draco] = await Promise.all([needs.draco ? options.decoders?.draco?.() : undefined, fetchAll(needs.files)]);
  }
  const model = parse(bytes, { name, format, draco }, files);
  return failed.size ? { ...model, missing: [...failed] } : model;
}
async function download(url: URL): Promise<Uint8Array> {
  const answer = await fetch(url);
  if (!answer.ok) throw Error(`Не удалось загрузить ${url}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}
function detect(bytes: Uint8Array, name = ''): ModelFormat {
  const start = new TextDecoder().decode(bytes.subarray(0, 512)).replace(/^\ufeff/, '').trimStart(), ending = /\.(\w+)$/.exec(name)?.[1].toLowerCase();
  if (isGlb(bytes)) return 'glb';
  if (/^ply\s/.test(start)) return 'ply';
  if (start[0] === '{') return 'gltf';
  if (ending === 'obj' || ending === 'stl') return ending;
  if (/^solid\s/.test(start) || (bytes.length >= 84 && new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true) * 50 + 84 === bytes.length)) return 'stl';
  if (/^(v|vn|vt|f|o|g|mtllib|usemtl)\s/m.test(start)) return 'obj';
  throw Error('Это не 3D-модель. Подойдут GLB, glTF, OBJ, STL и PLY');
}
function parse(bytes: Uint8Array, { name, format = detect(bytes, name), draco }: ParseOptions, files: Files): Model3D {
  const model = format === 'obj' ? parseObj(bytes, files) : format === 'stl' ? parseStl(bytes) : format === 'ply' ? parsePly(bytes, files) : parseGltf(bytes, files, draco);
  return files.missing.size ? { ...model, missing: [...files.missing] } : model;
}
