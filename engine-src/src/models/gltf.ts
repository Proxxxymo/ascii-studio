import { picture, type Files } from './files';
import { unpack, type Packed } from './meshopt';
import { finish, linear, material, pick } from './mesh';
import { withNormals, withShapeNormals } from './normals';
import type { DracoDecode, Material3D, Model3D, ModelRig, ModelTexture, RigChannel, RigShape } from './types';

/* Reads glTF 2.0 by the specification: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html */
interface Accessor { bufferView?: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string; sparse?: { count: number; indices: { bufferView: number; byteOffset?: number; componentType: number }; values: { bufferView: number; byteOffset?: number } } }
interface Extensions { extensions?: Record<string, any> }
interface TextureInfo extends Extensions { index: number; texCoord?: number }
interface Node { mesh?: number; skin?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; weights?: number[] }
interface Json {
  scene?: number; scenes?: { nodes?: number[] }[]; nodes?: Node[];
  meshes?: { primitives: ({ attributes: Record<string, number>; indices?: number; material?: number; mode?: number; targets?: Record<string, number>[] } & Extensions)[]; weights?: number[] }[];
  accessors?: Accessor[]; bufferViews?: ({ buffer: number; byteOffset?: number; byteLength: number; byteStride?: number } & Extensions)[]; buffers?: { uri?: string; byteLength: number }[];
  materials?: ({ name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: TextureInfo; metallicRoughnessTexture?: TextureInfo; metallicFactor?: number; roughnessFactor?: number }; normalTexture?: TextureInfo & { scale?: number }; emissiveFactor?: number[]; emissiveTexture?: TextureInfo; doubleSided?: boolean; alphaMode?: string } & Extensions)[];
  textures?: ({ source?: number; sampler?: number } & Extensions)[]; images?: { uri?: string; bufferView?: number }[]; samplers?: { wrapS?: number }[];
  skins?: { joints: number[]; inverseBindMatrices?: number }[];
  animations?: { name?: string; channels: { sampler: number; target: { node?: number; path: string } }[]; samplers: { input: number; output: number; interpolation?: string }[] }[];
  extensionsRequired?: string[];
}
type Matrix = Float64Array;

const DAMAGED = 'Файл glTF поврежден или обрезан';
const need = <T>(value: T | undefined | null): T => { if (value === undefined || value === null) throw Error(DAMAGED); return value; };

function open(bytes: Uint8Array): { json: Json; bin: Uint8Array | null } {
  let text = bytes, bin: Uint8Array | null = null;
  if (isGlb(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 20 || view.getUint32(4, true) !== 2) throw Error(bytes.length < 20 ? DAMAGED : 'Нужен файл GLB версии 2');
    let json: Uint8Array | null = null;
    for (let at = 12; at + 8 <= bytes.length; ) {
      const size = view.getUint32(at, true), kind = view.getUint32(at + 4, true);
      if (at + 8 + size > bytes.length) throw Error(DAMAGED);
      const chunk = bytes.subarray(at + 8, at + 8 + size);
      if (kind === 0x4e4f534a) json ??= chunk; else if (kind === 0x004e4942) bin ??= chunk;
      at += 8 + size;
    }
    text = need(json);
  }
  try { return { json: JSON.parse(new TextDecoder().decode(text)), bin }; } catch { throw Error(DAMAGED); }
}
export const isGlb = (b: Uint8Array) => b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46;

function dataUri(uri: string): Uint8Array | null {
  if (!/^data:/i.test(uri)) return null;
  const comma = uri.indexOf(','), body = decodeURIComponent(uri.slice(comma + 1));
  return Uint8Array.from(/;base64$/i.test(uri.slice(0, comma)) ? atob(body) : body, c => c.charCodeAt(0));
}
const fileName = (uri: string) => { try { return decodeURIComponent(uri); } catch { return uri; } };
/** The picture of a texture. PNG and JPEG come first: KTX2 beside them is a copy that has lost detail. */
const imageOf = (json: Json, index: number) => { const t = json.textures?.[index]; return json.images?.[t?.extensions?.EXT_texture_webp?.source ?? t?.source ?? t?.extensions?.KHR_texture_basisu?.source ?? -1]; };
const colorMap = (m: NonNullable<Json['materials']>[number]): TextureInfo | undefined => m.pbrMetallicRoughness?.baseColorTexture ?? m.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture;
/** The pictures of a material that are drawn. One set of coordinates serves them all, so a map with another set is left out. */
function mapsOf(m: NonNullable<Json['materials']>[number]): TextureInfo[] {
  const all = [colorMap(m), m.normalTexture, m.pbrMetallicRoughness?.metallicRoughnessTexture, m.emissiveTexture].filter(t => !!t), place = (t: TextureInfo) => {
    const move = t.extensions?.KHR_texture_transform;
    return JSON.stringify([move?.texCoord ?? t.texCoord ?? 0, move?.offset ?? [0, 0], move?.scale ?? [1, 1], move?.rotation ?? 0]);
  };
  return all.filter(t => place(t) === place(all[0]));
}
/** Files that a glTF keeps next to itself, of those that are used here, and whether it is packed with Draco. */
export function gltfNeeds(bytes: Uint8Array): { files: string[]; draco: boolean } {
  const { json } = open(bytes), views = json.bufferViews ?? [];
  // A buffer that only stands in for unpacked data is not read.
  const buffers = (json.buffers ?? []).filter((_, i) => views.some(v => (packing(v)?.buffer ?? v.buffer) === i));
  const images = (json.materials ?? []).flatMap(m => mapsOf(m).flatMap(map => imageOf(json, map.index) ?? []));
  return {
    files: [...new Set([...buffers, ...images].flatMap(f => (f.uri && !/^data:/i.test(f.uri) ? [fileName(f.uri)] : [])))],
    draco: !!json.meshes?.some(m => m.primitives.some(p => p.extensions?.[DRACO])),
  };
}
const DRACO = 'KHR_draco_mesh_compression';
const packing = (view: Extensions): Packed | undefined => view.extensions?.KHR_meshopt_compression ?? view.extensions?.EXT_meshopt_compression;

const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NUMBER: Record<number, { size: number; read: (v: DataView, at: number) => number; max: number }> = {
  5120: { size: 1, read: (v, at) => v.getInt8(at), max: 127 }, 5121: { size: 1, read: (v, at) => v.getUint8(at), max: 255 },
  5122: { size: 2, read: (v, at) => v.getInt16(at, true), max: 32767 }, 5123: { size: 2, read: (v, at) => v.getUint16(at, true), max: 65535 },
  5125: { size: 4, read: (v, at) => v.getUint32(at, true), max: 4294967295 }, 5126: { size: 4, read: (v, at) => v.getFloat32(at, true), max: 1 },
};

export function parseGltf(bytes: Uint8Array, files: Files, draco?: DracoDecode): Model3D {
  const { json, bin } = open(bytes);
  const buffers = (json.buffers ?? []).map((b, i) => () => {
    if (b.uri === undefined) return i === 0 ? bin : null;
    const data = dataUri(b.uri) ?? files.get(fileName(b.uri));
    if (!data) throw Error('Добавьте файл ' + fileName(b.uri));
    return data;
  });
  const opened = new Map<number, Uint8Array>();
  const slice = ({ buffer, byteOffset = 0, byteLength }: { buffer: number; byteOffset?: number; byteLength: number }) => {
    const from = opened.get(buffer) ?? need(need(buffers[buffer])());
    opened.set(buffer, from);
    if (byteOffset + byteLength > from.length) throw Error(DAMAGED);
    return from.subarray(byteOffset, byteOffset + byteLength);
  };
  const unpacked = new Map<number, Uint8Array>();
  const piece = (index: number) => {
    const view = need(json.bufferViews?.[index]), packed = packing(view);
    if (!packed) return { bytes: slice(view), stride: view.byteStride ?? 0 };
    if (!unpacked.has(index)) unpacked.set(index, unpack(slice(packed), packed));
    return { bytes: unpacked.get(index)!, stride: view.byteStride ?? (packed.mode === 'ATTRIBUTES' ? packed.byteStride : 0) };
  };
  const numbers = (from: { bufferView: number; byteOffset?: number }, type: number, width: number, count: number) => {
    const { bytes, stride } = piece(from.bufferView), kind = need(NUMBER[type]), step = stride || kind.size * width, at = from.byteOffset ?? 0;
    if (count && at + step * (count - 1) + kind.size * width > bytes.length) throw Error(DAMAGED);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return (i: number, k: number) => kind.read(view, at + i * step + k * kind.size);
  };
  const scaled = (a: Accessor) => { const { max } = need(NUMBER[a.componentType]); return a.normalized ? (x: number) => Math.max(-1, x / max) : (x: number) => x; };
  /** One accessor as plain numbers. Vertex data goes to floats, indices stay whole. */
  function read<T extends Float32Array | Uint32Array>(index: number, type: string | null, Out: new (n: number) => T): T {
    const a = need(json.accessors?.[index]), width = need(WIDTH[a.type]);
    if ((type && a.type !== type) || !(a.count >= 0)) throw Error(DAMAGED);
    const out = new Out(a.count * width), value = scaled(a);
    if (a.bufferView !== undefined) {
      const get = numbers(a as { bufferView: number }, a.componentType, width, a.count);
      for (let i = 0, o = 0; i < a.count; i++) for (let k = 0; k < width; k++) out[o++] = value(get(i, k));
    }
    if (a.sparse) {
      const { count, indices, values } = a.sparse, where = numbers(indices, indices.componentType, 1, count), what = numbers(values, a.componentType, width, count);
      for (let i = 0; i < count; i++) for (let k = 0; k < width; k++) out[where(i, 0) * width + k] = value(what(i, k));
    }
    return out;
  }

  /** Attributes and triangles of a mesh packed with Draco. Without the library, the plain copy is used when there is one. */
  const unpackDraco = (p: { attributes: Record<string, number> } & Extensions) => {
    const packed: { bufferView: number; attributes: Record<string, number> } | undefined = p.extensions?.[DRACO];
    if (!packed) return null;
    if (!draco) {
      if (json.accessors?.[p.attributes.POSITION]?.bufferView !== undefined) return null;
      throw Error('Модель сжата Draco, а распаковщик не подключен');
    }
    const names = Object.keys(packed.attributes).filter(name => p.attributes[name] !== undefined), accessors = names.map(name => need(json.accessors?.[p.attributes[name]]));
    const mesh = draco(piece(packed.bufferView).bytes, accessors.map((a, i) => ({ id: packed.attributes[names[i]], componentType: a.componentType, width: need(WIDTH[a.type]) })));
    const out = new Map(names.map((name, i) => [name, Float32Array.from(mesh.attributes[i], scaled(accessors[i]))]));
    return { get: (name: string) => out.get(name), indices: mesh.indices };
  };

  // Materials.
  const textures = new Map<number, ModelTexture | null>();
  const texture = (index: number): ModelTexture | null => {
    if (!textures.has(index)) {
      const t = json.textures?.[index], image = imageOf(json, index), wrap = json.samplers?.[t?.sampler ?? -1]?.wrapS;
      const mode = wrap === 33071 ? 'clamp' : wrap === 33648 ? 'mirror' : 'repeat';
      const inside = image?.bufferView !== undefined ? piece(image.bufferView).bytes : image?.uri ? dataUri(image.uri) : null;
      textures.set(index, inside ? picture(inside, mode) : image?.uri ? files.texture(fileName(image.uri), mode) : null);
    }
    return textures.get(index)!;
  };
  const looks = (json.materials ?? []).map((m, i) => {
    const old = m.extensions?.KHR_materials_pbrSpecularGlossiness, base = m.pbrMetallicRoughness, out: Material3D = material(m.name ?? 'material ' + i);
    const map = colorMap(m), power = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    out.color = [0, 1, 2, 3].map(k => (base?.baseColorFactor ?? old?.diffuseFactor)?.[k] ?? 1) as Material3D['color'];
    if ((m.alphaMode ?? 'OPAQUE') === 'OPAQUE') out.color[3] = 1;
    const maps = mapsOf(m), used = (t?: TextureInfo) => (t && maps.includes(t) ? texture(t.index) : null);
    const light = m.emissiveFactor?.slice(0, 3).map(c => c * power) as Material3D['emissive'] | undefined;
    // Without its picture the factor alone would make the whole surface shine.
    if (light && !m.emissiveTexture) out.emissive = light;
    const relief = used(m.normalTexture), gloss = used(base?.metallicRoughnessTexture), glow = light?.some(c => c > 0) ? used(m.emissiveTexture) : null;
    if (relief) out.relief = { texture: relief, scale: m.normalTexture!.scale ?? 1 };
    if (gloss) out.gloss = { texture: gloss, roughness: base?.roughnessFactor ?? 1, metal: base?.metallicFactor ?? 1 };
    if (glow) out.glow = { texture: glow, color: light! };
    out.doubleSided = !!m.doubleSided;
    if (map) out.texture = texture(map.index);
    return { out, map: maps[0] as TextureInfo | undefined };
  });
  looks.push({ out: material('default'), map: undefined });

  // Nodes: parents first, then the place of each one in the scene.
  const nodes = json.nodes ?? [], parents = new Int32Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => n.children?.forEach(c => { if (!nodes[c] || parents[c] >= 0) throw Error(DAMAGED); parents[c] = i; }));
  const order: number[] = [];
  nodes.forEach((_, i) => { if (parents[i] < 0) order.push(i); });
  for (let i = 0; i < order.length; i++) order.push(...(nodes[order[i]].children ?? []));
  if (order.length !== nodes.length) throw Error(DAMAGED); // a loop
  // Each mesh in the scene has shape weights of its own, after the numbers of all nodes.
  const targets = nodes.map(n => Math.max(0, ...(json.meshes?.[n.mesh ?? -1]?.primitives ?? []).map(p => p.targets?.length ?? 0)));
  let size = nodes.length * 10;
  const weightsAt = targets.map(count => { const at = size; size += count; return at; });
  const rest = new Float64Array(size), fixed = nodes.map(n => (n.matrix?.length === 16 ? new Float64Array(n.matrix) : null)), world: Matrix[] = [];
  nodes.forEach((n, i) => { rest.set(n.translation ?? [0, 0, 0], i * 10); rest.set(n.rotation ?? [0, 0, 0, 1], i * 10 + 3); rest.set(n.scale ?? [1, 1, 1], i * 10 + 7); rest.set((n.weights ?? json.meshes?.[n.mesh ?? -1]?.weights ?? []).slice(0, targets[i]), weightsAt[i]); });
  for (const i of order) { const local = fixed[i] ?? compose(rest, i * 10); world[i] = parents[i] < 0 ? local : multiply(world[parents[i]], local); }
  const roots = (json.scenes?.[json.scene ?? 0] ?? json.scenes?.[0])?.nodes, shown = new Uint8Array(nodes.length);
  for (const i of order) shown[i] = roots ? Number(roots.includes(i) || (parents[i] >= 0 && shown[parents[i]])) : 1;

  // Clips, and the nodes they move.
  const moved = new Uint8Array(nodes.length), shaped = new Uint8Array(nodes.length);
  const clips = (json.animations ?? []).flatMap((a, i): ModelRig['clips'] => {
    try {
      const channels = a.channels.flatMap(({ sampler, target }): RigChannel[] => {
        const i = target.node, path = target.path;
        if (i === undefined || !['translation', 'rotation', 'scale', 'weights'].includes(path)) return [];
        if (!nodes[i]) throw Error(DAMAGED);
        const width = path === 'weights' ? targets[i] : path === 'rotation' ? 4 : 3, at = path === 'weights' ? weightsAt[i] : i * 10 + (path === 'translation' ? 0 : path === 'rotation' ? 3 : 7);
        if (!width) return [];
        const s = need(a.samplers[sampler]), times = read(s.input, 'SCALAR', Float32Array), values = read(s.output, null, Float32Array), mode = (s.interpolation ?? 'LINEAR') as RigChannel['mode'];
        if (!times.length || values.length !== times.length * width * (mode === 'CUBICSPLINE' ? 3 : 1) || !values.every(Number.isFinite) || times.some((t, k) => !(t >= 0) || (k > 0 && t <= times[k - 1]))) throw Error(DAMAGED);
        return [{ node: i, at, size: width, turn: path === 'rotation', times, values, mode }];
      });
      return [{ name: a.name ?? 'Клип ' + (i + 1), duration: Math.max(0, ...channels.map(c => c.times[c.times.length - 1])), channels }];
    } catch { return []; } // The model is still worth showing without a damaged clip.
  });
  for (const { channels } of clips) for (const { node, at } of channels) (at < nodes.length * 10 ? moved : shaped)[node] = 1;
  for (const i of order) if (parents[i] >= 0 && moved[parents[i]]) moved[i] = 1;

  // Skins. `bind` takes a vertex from the file to the resting pose of the first joint, the bones undo it.
  let playable = true;
  const skins = (json.skins ?? []).map(s => {
    try {
      const inverse = s.inverseBindMatrices === undefined ? null : read(s.inverseBindMatrices, 'MAT4', Float32Array);
      if (!s.joints.length || s.joints.some(j => !nodes[j]) || (inverse && inverse.length < s.joints.length * 16)) return null;
      const inverses = s.joints.map((_, i) => (inverse ? new Float64Array(inverse.subarray(i * 16, i * 16 + 16)) : identity()));
      const first = multiply(world[s.joints[0]], inverses[0]), undo = invert(first);
      return { joints: s.joints, inverses, bind: undo ? first : identity(), undo: undo ?? identity(), start: -1 };
    } catch { return null; }
  });

  const bones: ModelRig['bones'] = [], pieces: Piece[] = [];
  let animated = false;
  for (const i of order) {
    const node = nodes[i], mesh = shown[i] && node.mesh !== undefined ? need(json.meshes?.[node.mesh]) : null;
    if (!mesh) continue;
    for (const p of mesh.primitives) {
      const mode = p.mode ?? 4;
      if (mode < 4 || p.attributes.POSITION === undefined) continue; // points and lines
      const has = (name: string) => p.attributes[name] !== undefined;
      const unpacked = unpackDraco(p);
      const attribute = (name: string, type: string | null) => unpacked?.get(name) ?? read(p.attributes[name], type, Float32Array);
      const positions = attribute('POSITION', 'VEC3'), count = positions.length / 3;
      let normals = has('NORMAL') ? attribute('NORMAL', 'VEC3') : null;
      const shapes: RigShape[] = [];
      (p.targets ?? []).forEach((target, k) => {
        const weight = weightsAt[i] + k, now = rest[weight];
        if (!now && !shaped[i]) return;
        const change = (name: string, to: Float32Array | null) => {
          if (!to || target[name] === undefined) return null;
          const by = read(target[name], 'VEC3', Float32Array);
          if (by.length !== to.length) throw Error(DAMAGED);
          if (now) for (let q = 0; q < to.length; q++) to[q] += by[q] * now; // The shape the model rests in.
          return by;
        };
        const move = change('POSITION', positions), turn = change('NORMAL', normals);
        if (!shaped[i] || !(move || turn)) return;
        const vertices = Uint32Array.from({ length: count }, (_, v) => v).filter(v => [0, 1, 2].some(c => move?.[v * 3 + c] || turn?.[v * 3 + c]));
        shapes.push({ weight, vertices, positions: move ? pick(move, 3, vertices) : new Float32Array(vertices.length * 3), normals: turn && pick(turn, 3, vertices) });
      });
      animated ||= shapes.length > 0;
      const list = unpacked ? unpacked.indices : p.indices === undefined ? Uint32Array.from({ length: count }, (_, k) => k) : read(p.indices, 'SCALAR', Uint32Array);
      const indices = mode === 4 || unpacked ? list.slice(0, list.length - (list.length % 3)) : strip(list, mode === 6);
      const slot = looks[p.material ?? -1] ? p.material! : looks.length - 1, { map } = looks[slot];
      const uvName = 'TEXCOORD_' + (map?.extensions?.KHR_texture_transform?.texCoord ?? map?.texCoord ?? 0);
      const uvs = has(uvName) ? attribute(uvName, 'VEC2') : null;
      if (uvs && map?.extensions?.KHR_texture_transform) transformUv(uvs, map.extensions.KHR_texture_transform);
      const raw = has('COLOR_0') ? attribute('COLOR_0', null) : null, width = raw ? raw.length / count : 0;
      const colors = raw && (width === 3 ? raw : Float32Array.from({ length: count * 3 }, (_, k) => raw[((k / 3) | 0) * width + (k % 3)]));

      const joints = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
      let skin = node.skin === undefined ? null : skins[node.skin];
      if (node.skin !== undefined && !skin) playable = false;
      if (skin && has('JOINTS_0') && has('WEIGHTS_0')) {
        const sets = [0, 1].filter(k => has('JOINTS_' + k) && has('WEIGHTS_' + k)).map(k => [attribute('JOINTS_' + k, 'VEC4'), attribute('WEIGHTS_' + k, 'VEC4')]);
        if (!strongest(sets, skin.joints.length, joints, weights)) { skin = null; playable = false; }
      } else skin = null;

      if (skin && clips.length && playable) {
        animated ||= skin.joints.some(j => moved[j]);
        if (skin.start < 0) { skin.start = bones.length; const { undo } = skin; skin.joints.forEach((j, k) => bones.push({ node: j, inverse: multiply(skin!.inverses[k], undo) })); }
        for (let k = 0; k < joints.length; k++) joints[k] += skin.start;
        placeShapes(shapes, normals, skin.bind);
        place(positions, normals, skin.bind);
        if (determinant(skin.bind) < 0) flip(indices);
      } else if (skin) {
        // Nothing to play: the resting pose goes into the vertices.
        const palette = skin.joints.map((j, k) => multiply(world[j], skin!.inverses[k])), blend = new Float64Array(16);
        place(positions, normals, v => { blend.fill(0); for (let k = 0; k < 4; k++) for (let e = 0; e < 16; e++) blend[e] += palette[joints[v * 4 + k]][e] * weights[v * 4 + k]; return blend; });
        if (determinant(palette[0]) < 0) flip(indices);
      } else {
        const undo = invert(world[i]);
        animated ||= !!moved[i];
        // A node squeezed to nothing cannot be undone, so its vertices stay as they are and the bone does all the work.
        const still = !undo && !!moved[i];
        joints.fill(0); weights.fill(0);
        for (let v = 0; v < count; v++) { joints[v * 4] = bones.length; weights[v * 4] = 1; }
        bones.push({ node: i, inverse: undo ?? identity() });
        if (!still) { placeShapes(shapes, normals, world[i]); place(positions, normals, world[i]); if (determinant(world[i]) < 0) flip(indices); }
      }
      pieces.push({ positions, normals, colors, uvs, indices, slot, joints, weights, shapes });
    }
  }
  if (!pieces.length) throw Error('В файле glTF нет сеток');
  const joined = join(pieces), rig = animated && playable ? { parents, order: Uint32Array.from(order), rest, matrices: fixed, bones, joints: joined.joints, weights: joined.weights, shapes: joined.shapes, clips: clips.filter(c => c.channels.length) } : undefined;
  const model = finish({ ...joined, materials: looks.map(l => l.out), rig }, isGlb(bytes) ? 'glb' : 'gltf');
  // Normals split vertices, and the weights must be split with them, so an animated model gets its normals now.
  // They are flat, as the format asks.
  if (!rig) return model;
  const ready = withNormals(model, 0.1);
  return { ...ready, rig: { ...ready.rig!, shapes: ready.rig!.shapes.map(shape => withShapeNormals(ready, shape)) } };
}

interface Piece { positions: Float32Array; normals: Float32Array | null; colors: Float32Array | null; uvs: Float32Array | null; indices: Uint32Array; slot: number; joints: Uint16Array; weights: Float32Array; shapes: RigShape[] }
/** Puts all pieces into one mesh. When only some have normals, the rest get theirs here. */
function join(pieces: Piece[]) {
  if (pieces.some(p => p.normals)) pieces = pieces.map(p => {
    if (p.normals) return p;
    // `joints` stand in for the vertex number, to carry the other attributes over.
    const n = withNormals({ positions: p.positions, normals: null, colors: p.colors, uvs: p.uvs, indices: p.indices, groups: [], materials: [], bounds: p.positions, up: 'y', format: 'gltf',
      rig: { joints: p.joints, weights: p.weights, shapes: p.shapes } as ModelRig });
    return { ...n, slot: p.slot, joints: n.rig!.joints, weights: n.rig!.weights, shapes: n.rig!.shapes };
  });
  const total = pieces.reduce((n, p) => n + p.positions.length / 3, 0), size = pieces.reduce((n, p) => n + p.indices.length, 0);
  const some = (key: 'normals' | 'colors' | 'uvs', width: number, empty = 0) => (pieces.some(p => p[key]) ? new Float32Array(total * width).fill(empty) : null);
  const out = { positions: new Float32Array(total * 3), normals: some('normals', 3), colors: some('colors', 3, 1), uvs: some('uvs', 2), indices: new Uint32Array(size), slots: new Uint16Array(size / 3), joints: new Uint16Array(total * 4), weights: new Float32Array(total * 4), shapes: [] as RigShape[] };
  let v = 0, i = 0;
  for (const p of pieces) {
    out.positions.set(p.positions, v * 3); out.joints.set(p.joints, v * 4); out.weights.set(p.weights, v * 4);
    if (p.normals) out.normals!.set(p.normals, v * 3);
    if (p.colors) out.colors!.set(p.colors, v * 3);
    if (p.uvs) out.uvs!.set(p.uvs, v * 2);
    out.slots.fill(p.slot, i / 3, (i + p.indices.length) / 3);
    for (const k of p.indices) out.indices[i++] = k + v;
    for (const shape of p.shapes) out.shapes.push({ ...shape, vertices: shape.vertices.map(k => k + v) });
    v += p.positions.length / 3;
  }
  return out;
}
/** Keeps the four strongest bones of up to eight and makes their weights add up to one. */
function strongest(sets: Float32Array[][], bones: number, joints: Uint16Array, weights: Float32Array): boolean {
  for (let v = 0; v < joints.length; v += 4) {
    let all: number[][] = [];
    for (const [j, w] of sets) for (let k = 0; k < 4; k++) if (w[v + k] > 0) { if (!(j[v + k] < bones)) return false; all.push([j[v + k], w[v + k]]); }
    if (all.length > 4) all = all.sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = all.reduce((s, a) => s + a[1], 0);
    if (!sum) weights[v] = 1;
    all.forEach(([j, w], k) => { joints[v + k] = j; weights[v + k] = w / sum; });
  }
  return true;
}
function strip(list: Uint32Array, fan: boolean): Uint32Array {
  const out: number[] = [];
  for (let i = 2; i < list.length; i++) {
    const [a, b, c] = fan ? [list[0], list[i - 1], list[i]] : i % 2 ? [list[i - 1], list[i - 2], list[i]] : [list[i - 2], list[i - 1], list[i]];
    if (a !== b && b !== c && c !== a) out.push(a, b, c);
  }
  return new Uint32Array(out);
}
function flip(indices: Uint32Array): void { for (let i = 0; i < indices.length; i += 3) { const a = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = a; } }
function transformUv(uvs: Float32Array, { offset = [0, 0], rotation = 0, scale = [1, 1] }: { offset?: number[]; rotation?: number; scale?: number[] }): void {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  for (let i = 0; i < uvs.length; i += 2) {
    const u = uvs[i] * scale[0], v = uvs[i + 1] * scale[1];
    uvs[i] = c * u + s * v + offset[0]; uvs[i + 1] = c * v - s * u + offset[1];
  }
}

// Matrices are column-major, as in the file.
const identity = (): Matrix => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Float64Array(16);
  for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c + r] += a[k * 4 + r] * b[c + k];
  return out;
}
function compose(t: Float64Array, at: number): Matrix {
  const [x, y, z, w] = t.subarray(at + 3, at + 7), l = 2 / (x * x + y * y + z * z + w * w || 1), out = identity();
  const turn = [1 - l * (y * y + z * z), l * (x * y + z * w), l * (x * z - y * w), l * (x * y - z * w), 1 - l * (x * x + z * z), l * (y * z + x * w), l * (x * z + y * w), l * (y * z - x * w), 1 - l * (x * x + y * y)];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 4 + r] = turn[c * 3 + r] * t[at + 7 + c];
  for (let r = 0; r < 3; r++) out[12 + r] = t[at + r];
  return out;
}
/** The 3 x 3 cofactors turn normals correctly under any scale. */
const cofactors = (m: Matrix) => [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]];
const determinant = (m: Matrix) => { const c = cofactors(m); return m[0] * c[0] + m[1] * c[1] + m[2] * c[2]; };
/** Null when the matrix flattens space. */
function invert(m: Matrix): Matrix | null {
  const c = cofactors(m), d = determinant(m), out = identity(), size = Math.hypot(m[0], m[1], m[2]) * Math.hypot(m[4], m[5], m[6]) * Math.hypot(m[8], m[9], m[10]);
  if (!(Math.abs(d) > size * 1e-9) || !Number.isFinite(1 / d)) return null;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) out[r * 4 + k] = c[k * 3 + r] / d;
  for (let k = 0; k < 3; k++) out[12 + k] = -(out[k] * m[12] + out[4 + k] * m[13] + out[8 + k] * m[14]);
  return out;
}
/** Moves vertices by one matrix, or by one of its own for each. */
function place(positions: Float32Array, normals: Float32Array | null, matrix: Matrix | ((vertex: number) => Matrix)): void {
  let m = typeof matrix === 'function' ? identity() : matrix, c = cofactors(m), sign = determinant(m) < 0 ? -1 : 1;
  for (let i = 0; i < positions.length; i += 3) {
    if (typeof matrix === 'function') { m = matrix(i / 3); c = cofactors(m); sign = determinant(m) < 0 ? -1 : 1; }
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    for (let k = 0; k < 3; k++) positions[i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
    if (!normals) continue;
    const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2];
    let l = 0;
    for (let k = 0; k < 3; k++) { const n = sign * (c[k] * nx + c[3 + k] * ny + c[6 + k] * nz); normals[i + k] = n; l += n * n; }
    l = Math.sqrt(l) || 1;
    for (let k = 0; k < 3; k++) normals[i + k] /= l;
  }
}
/** Changes of positions turn and stretch with the matrix but do not move. Goes before `place`, which needs the same normals. */
function placeShapes(shapes: RigShape[], normals: Float32Array | null, m: Matrix): void {
  const c = cofactors(m), sign = determinant(m) < 0 ? -1 : 1;
  for (const { vertices, positions, normals: turn } of shapes) for (let i = 0; i < vertices.length; i++) {
    const [x, y, z] = positions.subarray(i * 3, i * 3 + 3);
    for (let k = 0; k < 3; k++) positions[i * 3 + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z;
    if (!turn || !normals) continue;
    const [nx, ny, nz] = normals.subarray(vertices[i] * 3, vertices[i] * 3 + 3), [a, b, d] = turn.subarray(i * 3, i * 3 + 3);
    const l = Math.hypot(...[0, 1, 2].map(k => c[k] * nx + c[3 + k] * ny + c[6 + k] * nz)) || 1;
    for (let k = 0; k < 3; k++) turn[i * 3 + k] = (sign * (c[k] * a + c[3 + k] * b + c[6 + k] * d)) / l;
  }
}
