import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { createRig, loadModel, MODEL_SHAPES, parseModel, shapeModel, withNormals, type Model3D, type ModelDecoders } from '../scene3d';

const text = (s: string) => new TextEncoder().encode(s);
const round = (a: ArrayLike<number>) => Array.from(a, x => Math.round(x * 1e4) / 1e4 + 0);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
/** Area of all triangles: tells whether a polygon was cut without holes and overlaps. */
const area = (m: Model3D) => {
  let sum = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => m.positions.subarray(m.indices[i + k] * 3, m.indices[i + k] * 3 + 3));
    sum += (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }
  return sum / 2;
};
const uri = (a: ArrayBufferView) => 'data:application/octet-stream;base64,' + Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
/** A glTF from plain arrays: each one becomes a buffer, a view and an accessor. */
function gltf(data: { a: Float32Array | Uint8Array | Uint16Array; type: string; extra?: object }[], json: object): string {
  const width: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  return JSON.stringify({
    asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: data.map(d => ({ byteLength: d.a.byteLength, uri: uri(d.a) })), bufferViews: data.map((d, buffer) => ({ buffer, byteLength: d.a.byteLength })),
    accessors: data.map((d, bufferView) => ({ bufferView, type: d.type, count: d.a.length / width[d.type], componentType: d.a instanceof Float32Array ? 5126 : d.a instanceof Uint8Array ? 5121 : 5123, ...d.extra })),
    ...json,
  });
}
/** The decoders as they ship: bundled together with their libraries. */
const packed = async () => {
  const { outputFiles } = await build({ entryPoints: ['src/decoders.ts'], bundle: true, write: false, format: 'cjs', platform: 'node', target: 'es2020', loader: { '.wasm': 'binary' } });
  const module = { exports: {} as any };
  new Function('module', 'exports', 'require', '__dirname', '__filename', outputFiles[0].text)(module, module.exports, createRequire(import.meta.url), '.', 'decoders.js');
  return module.exports.decoders as ModelDecoders;
};
const triangle = { a: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), type: 'VEC3' };

describe('OBJ', () => {
  const square = 'v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\n';
  it('reads polygons, negative numbers, exponents and Windows line ends', () => {
    const m = parseModel((square.replace('1 1 0', '1.0e0 1E+0 -0.0') + 'vt 0 0\nvn 0 0 1\nf -4/1/-1 -3//1 \\\n -2//1 4//1 # end\n').replace(/\n/g, '\r\n'), { name: 'a.obj' });
    expect(area(m)).toBeCloseTo(1);
    expect(round(m.normals!.subarray(0, 3))).toEqual([0, 0, 1]);
    expect(round(m.uvs!.subarray(0, 2))).toEqual([0, 1]);
  });
  it('cuts a concave polygon without holes', () => {
    expect(area(parseModel('v 0 0 0\nv 2 0 0\nv 2 2 0\nv 1 .5 0\nv 0 2 0\nf 1 2 3 4 5\n', { name: 'a.obj' }))).toBeCloseTo(2.5);
    expect(area(parseModel('v 0 0 0\nv 2 0 0\nv 2 2 0\nv 1 .5 0\nv 0 2 0\nf 5 4 3 2 1\n', { name: 'a.obj' }))).toBeCloseTo(-2.5);
  });
  it('groups triangles by material and finds images with spaces and options', () => {
    const files = { 'my file.mtl': 'newmtl a b\nKd .5 1 0\nTr .25\nmap_Kd -s 2 2 2 -clamp on dir\\my tex.png\nnewmtl c\nKe 1 0 0\n', 'dir/my tex.png': png };
    const m = parseModel('mtllib my file.mtl\n' + square + 'usemtl a b\nf 1 2 3\nusemtl c\nf 1 3 4\nusemtl a b\nf 1 2 4\n', { name: 'a.obj', files });
    expect(m.groups).toEqual([{ start: 0, count: 6, material: 0 }, { start: 6, count: 3, material: 1 }]);
    expect(round(m.materials[0].color)).toEqual([0.214, 1, 0, 0.75]);
    expect(m.materials[0].texture).toMatchObject({ mimeType: 'image/png', wrap: 'clamp' });
    expect(m.materials[1].emissive).toEqual([1, 0, 0]);
    expect(m.missing).toBeUndefined();
  });
  it('rejects a face without its vertex', () => { expect(() => parseModel(square + 'f 1 2 9\n', { name: 'a.obj' })).toThrow(/9/); });
  it('opens without its materials and names them', async () => {
    const m = await loadModel(new Blob(['mtllib a.mtl\n' + square + 'usemtl x\nf 1 2 3\n']), { name: 'a.obj', read: () => { throw Error('no'); } });
    expect(m.indices.length).toBe(3);
    expect(m.missing).toEqual(['a.mtl']);
  });
});

describe('STL', () => {
  const binary = (head: string) => { const b = Buffer.alloc(134); b.write(head); b.writeUInt32LE(1, 80); triangle.a.forEach((x, i) => b.writeFloatLE(x, 96 + i * 4)); return new Uint8Array(b); };
  it('tells binary files from text ones', () => {
    const word = 'solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid x';
    for (const m of [parseModel(binary('solid but binary')), parseModel(binary('x')), parseModel(word)]) { expect(area(m)).toBeCloseTo(0.5); expect(m.up).toBe('z'); }
  });
  it('rejects a cut file', () => { expect(() => parseModel(binary('x').subarray(0, 120), { name: 'a.stl' })).toThrow(); });
});

describe('PLY', () => {
  const head = (format: string, more = '') => `ply\nformat ${format} 1.0\ncomment TextureFile t.png\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\nelement face 2\nproperty list uchar int vertex_indices\n${more}end_header\n`;
  it('reads both byte orders and refuses a cut file', () => {
    for (const big of [false, true]) {
      const b = Buffer.alloc(74);
      [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0].forEach((x, i) => (big ? b.writeFloatBE(x, i * 4) : b.writeFloatLE(x, i * 4)));
      [[0, 1, 2], [0, 2, 3]].forEach((f, i) => { b[48 + i * 13] = 3; f.forEach((x, k) => (big ? b.writeInt32BE(x, 49 + i * 13 + k * 4) : b.writeInt32LE(x, 49 + i * 13 + k * 4))); });
      const file = Buffer.concat([Buffer.from(head(`binary_${big ? 'big' : 'little'}_endian`)), b]);
      expect(area(parseModel(new Uint8Array(file)))).toBeCloseTo(1);
      expect(() => parseModel(new Uint8Array(file.subarray(0, file.length - 9)))).toThrow();
    }
  });
  it('gives each corner its own texture coordinates', () => {
    const m = parseModel(head('ascii', 'property list uchar float texcoord\n') + '0 0 0\n1 0 0\n1 1 0\n0 1 0\n3 0 1 2 6 0 0 1 0 1 1\n3 0 2 3 6 .5 .5 1 1 0 1\n', { files: { 't.png': png } });
    expect(round(m.uvs!)).toEqual([0, 1, 1, 1, 1, 0, 0.5, 0.5, 1, 0, 0, 0]);
    expect(m.materials[0].texture).not.toBeNull();
  });
  it('turns byte colors into linear light', () => {
    const m = parseModel('ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face 1\nproperty list uchar int vertex_index\nend_header\n0 0 0 128 0 0\n1 0 0 255 255 255\n0 1 0 0 0 0\n3 0 1 2\n');
    expect(round(m.colors!)).toEqual([0.2159, 0, 0, 1, 1, 1, 0, 0, 0]);
  });
});

describe('glTF', () => {
  it('places nodes, turns mirrored triangles back and reads materials', () => {
    const m = parseModel(gltf([triangle, { a: new Float32Array([0, 0, 1, 0, 0, 1]), type: 'VEC2' }], {
      nodes: [{ children: [1], translation: [1, 2, 3], scale: [-1, 1, 1] }, { mesh: 0, translation: [1, 0, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }],
      images: [{ uri: uri(png) }], samplers: [{ wrapS: 33648 }], textures: [{ source: 0, sampler: 0 }],
      materials: [{ emissiveFactor: [1, 0, 0], extensions: { KHR_materials_emissive_strength: { emissiveStrength: 3 } }, pbrMetallicRoughness: { baseColorFactor: [0.1, 0.2, 0.3, 0.4], baseColorTexture: { index: 0, extensions: { KHR_texture_transform: { offset: [0.5, 0], scale: [2, 3] } } } } }],
    }));
    expect(round(m.positions)).toEqual([0, 2, 3, -1, 2, 3, 0, 3, 3]);
    expect(area(m)).toBeCloseTo(0.5);
    expect(round(m.uvs!)).toEqual([0.5, 0, 2.5, 0, 0.5, 3]);
    expect(m.materials[0]).toMatchObject({ color: [0.1, 0.2, 0.3, 1], emissive: [3, 0, 0], texture: { mimeType: 'image/png', wrap: 'mirror' } });
  });
  it('reads strips, normalized numbers and sparse changes', () => {
    const m = parseModel(gltf([{ a: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), type: 'VEC3', extra: { sparse: { count: 1, indices: { bufferView: 2, componentType: 5121 }, values: { bufferView: 3 } } } },
      { a: new Uint8Array([255, 0, 51, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), type: 'VEC4', extra: { normalized: true } }, { a: new Uint8Array([3]), type: 'SCALAR' }, { a: new Float32Array([2, 2, 0]), type: 'VEC3' }],
    { meshes: [{ primitives: [{ mode: 5, attributes: { POSITION: 0, COLOR_0: 1 } }] }] }));
    expect(round(m.positions.subarray(9))).toEqual([2, 2, 0]);
    expect(area(m)).toBeCloseTo(2);
    expect(round(m.colors!.subarray(0, 3))).toEqual([1, 0, 0.2]);
  });
  it('unpacks meshopt', () => {
    // Positions as raw differences, byte by byte; indices as differences from the last one.
    const flat = new Uint8Array(triangle.a.buffer), points = [0xa0], last = new Array(12).fill(0);
    for (let k = 0; k < 12; k++) {
      points.push(3);
      for (let i = 0; i < 16; i++) { const v = flat[Math.min(i, 2) * 12 + k], d = ((v - last[k]) << 24) >> 24; points.push(((d << 1) ^ (d >> 31)) & 255); last[k] = v; }
    }
    const a = new Uint8Array([...points, ...new Array(32).fill(0)]), b = new Uint8Array([0xd1, 0, 4, 4, 0, 0, 0, 0]);
    const view = (buffer: number, from: Uint8Array, byteStride: number, mode: string) => ({ buffer: 2, byteLength: 3 * byteStride, extensions: { EXT_meshopt_compression: { buffer, byteLength: from.length, byteStride, count: 3, mode } } });
    const file = (points: Uint8Array) => JSON.stringify({ asset: { version: '2.0' }, extensionsRequired: ['EXT_meshopt_compression'], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
      buffers: [{ byteLength: points.length, uri: uri(points) }, { byteLength: b.length, uri: uri(b) }, { byteLength: 42 }], bufferViews: [view(0, points, 12, 'ATTRIBUTES'), view(1, b, 2, 'INDICES')],
      accessors: [{ bufferView: 0, type: 'VEC3', count: 3, componentType: 5126 }, { bufferView: 1, type: 'SCALAR', count: 3, componentType: 5123 }] });
    const m = parseModel(file(a));
    expect(round(m.positions)).toEqual(round(triangle.a));
    expect([...m.indices]).toEqual([0, 1, 2]);
    expect(() => parseModel(file(a.slice(0, 90)))).toThrow();
  });
  it('plays shapes in the place of their node', () => {
    const s = Math.SQRT1_2, normal = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    // Weights 0.5 at rest, then 0 and 1; a quarter turn about z, stretched twice along x.
    const m = parseModel(gltf([triangle, { a: normal, type: 'VEC3' }, { a: new Float32Array([0, 0, 0, 0, 0, 2, 0, 0, 0]), type: 'VEC3' }, { a: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 0]), type: 'VEC3' },
      { a: new Float32Array([0, 1]), type: 'SCALAR' }, { a: new Float32Array([0, 1]), type: 'SCALAR' }], {
      nodes: [{ mesh: 0, translation: [5, 0, 0], rotation: [0, 0, s, s], scale: [2, 1, 1] }], meshes: [{ weights: [0.5], primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, targets: [{ POSITION: 2, NORMAL: 3 }] }] }],
      animations: [{ name: 'smile', channels: [{ sampler: 0, target: { node: 0, path: 'weights' } }], samplers: [{ input: 4, output: 5 }] }] }));
    const rig = createRig(m), { shape, palette } = rig.skin;
    expect(round(m.positions)).toEqual([5, 0, 0, 5, 2, 1, 4, 0, 0]);
    const now = () => round(m.positions.map((x, i) => x + shape!.positions[i]));
    rig.pose({ clip: 'smile', time: 0 });
    expect(now()).toEqual([5, 0, 0, 5, 2, 0, 4, 0, 0]);
    expect(round(palette[0])).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    rig.pose({ clip: 'smile', time: 1, loop: false });
    expect(now()).toEqual([5, 0, 0, 5, 2, 2, 4, 0, 0]);
    const n = m.normals!.subarray(3, 6).map((x, i) => x + shape!.normals[3 + i]), l = Math.hypot(...n);
    expect(round(n.map(x => x / l))).toEqual([0, 0.4472, 0.8944]); // (1, 0, 1) on a surface stretched twice and turned
    const { version } = shape!;
    rig.pose({ clip: 'smile', time: 1, loop: false });
    expect(shape!.version).toBe(version); // the same pose is not sent to the GPU again
    rig.pose({ clip: 'smile', time: 0 }, { clip: 'smile', time: 1, loop: false, weight: 0.5 });
    expect(now()).toEqual(round(m.positions));
  });
  it('works out normals of a shape when the file has none', () => {
    const m = parseModel(gltf([triangle, { a: new Float32Array([0, 0, 0, 0, 0, 1, 0, 0, 0]), type: 'VEC3' }, { a: new Float32Array([0, 1]), type: 'SCALAR' }, { a: new Float32Array([0, 1]), type: 'SCALAR' }], {
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, targets: [{ POSITION: 1 }] }] }], animations: [{ channels: [{ sampler: 0, target: { node: 0, path: 'weights' } }], samplers: [{ input: 2, output: 3 }] }] }));
    const rig = createRig(m);
    rig.pose({ clip: 0, time: 1, loop: false });
    expect(round(m.normals!.map((x, i) => x + rig.skin.shape!.normals[i]))).toEqual([-0.7071, 0, 0.7071, -0.7071, 0, 0.7071, -0.7071, 0, 0.7071]);
  });
  it('shows the shape a model rests in', () => {
    const m = parseModel(gltf([triangle, { a: new Float32Array([0, 0, 0, 0, 0, 0, 0, 2, 0]), type: 'VEC3' }], { meshes: [{ weights: [0.5], primitives: [{ attributes: { POSITION: 0 }, targets: [{ POSITION: 1 }] }] }] }));
    expect(round(m.positions)).toEqual([0, 0, 0, 1, 0, 0, 0, 2, 0]);
  });
  it('fails clearly on damaged, looped, compressed and incomplete files', async () => {
    expect(() => parseModel(text('glTFxxxx'))).toThrow();
    expect(() => parseModel('{"a":')).toThrow();
    expect(() => parseModel(gltf([triangle], { nodes: [{ mesh: 0, children: [1] }, { children: [0] }] }))).toThrow();
    expect(() => parseModel(gltf([triangle], { bufferViews: [{ buffer: 0, byteLength: 99 }] }))).toThrow();
    expect(() => parseModel(gltf([triangle], { accessors: [{ type: 'VEC3', count: 3, componentType: 5126 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, extensions: { KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: 0 } } } }] }] }))).toThrow(/сжат/);
    await expect(loadModel(new Blob([gltf([triangle], { buffers: [{ byteLength: 36, uri: 'a%20b.bin' }] })]), { name: 'a.gltf', read: () => { throw Error('no'); } })).rejects.toThrow(/a b\.bin/);
    expect(() => parseModel('hello')).toThrow(/GLB/);
  });
  it('plays a skeleton whose bind pose is far from its resting pose', () => {
    // The mesh is modelled a hundred times larger and lies on its side; the bones put it right.
    const s = 0.01, bind = [0, s, 0, 0, -s, 0, 0, 0, 0, 0, s, 0, 0.5, 0, 0, 1], half = Math.SQRT1_2;
    const inverse = new Float32Array([...bind, 0, s, 0, 0, -s, 0, 0, 0, 0, 0, s, 0, 0.5, -1, 0, 1]);
    const data = [{ a: new Float32Array([0, 0, 0, 100, 0, 0, 100, 50, 0]), type: 'VEC3' }, { a: new Uint8Array([0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]), type: 'VEC4' }, { a: new Float32Array([1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0]), type: 'VEC4' },
      { a: inverse, type: 'MAT4' }, { a: new Float32Array([0, 1]), type: 'SCALAR' }, { a: new Float32Array([0, 0, 0, 1, 0, 0, half, half]), type: 'VEC4' }];
    const json = { scenes: [{ nodes: [0, 1] }], nodes: [{ mesh: 0, skin: 0, scale: [7, 7, 7] }, { children: [2], translation: [0, 3, 0] }, { translation: [0, 1, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 } }] }], skins: [{ joints: [1, 2], inverseBindMatrices: 3 }],
      animations: [{ channels: [{ sampler: 0, target: { node: 2, path: 'rotation' } }], samplers: [{ input: 4, output: 5 }] }] };
    const m = parseModel(gltf(data, json)), rig = createRig(m);
    expect(m.normals!.length).toBe(m.positions.length); // the renderer needs them before the weights
    expect(m.rig!.weights.length / 4).toBe(m.positions.length / 3);
    const at = (v: number) => { const o = [0, 0, 0]; for (let k = 0; k < 4; k++) for (let r = 0; r < 3; r++) { const p = rig.skin.palette[m.rig!.joints[v * 4 + k]]; o[r] += m.rig!.weights[v * 4 + k] * (p[r] * m.positions[v * 3] + p[4 + r] * m.positions[v * 3 + 1] + p[8 + r] * m.positions[v * 3 + 2] + p[12 + r]); } return round(o); };
    rig.pose({ clip: 0, time: 0 });
    const still = [[0.5, 3, 0], [0.5, 4, 0], [0, 4, 0]];
    expect([at(0), at(1), at(2)]).toEqual(still);
    expect(round(m.positions)).toEqual(still.flat());
    rig.pose({ clip: 0, time: 1, loop: false }); // the second bone turns by a right angle about (0, 4)
    expect(at(2)).toEqual([0, 4, 0]);
    expect(at(1)).toEqual([0.25, 4.25, 0]);
    // Without a clip the same pose goes straight into the vertices.
    const plain = parseModel(gltf(data, { ...json, animations: undefined }));
    expect(plain.rig).toBeUndefined();
    expect(round(plain.positions)).toEqual(still.flat());
  });
});

describe('shapes and normals', () => {
  it('builds closed shapes that face outwards', () => {
    for (const shape of MODEL_SHAPES) {
      const m = shapeModel(shape);
      let volume = 0;
      for (let i = 0; i < m.indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => m.positions.subarray(m.indices[i + k] * 3, m.indices[i + k] * 3 + 3));
        volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
        for (let k = 0; k < 3; k++) { const n = m.normals!.subarray(m.indices[i + k] * 3); expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1, 4); }
      }
      expect(volume, shape).toBeGreaterThan(1);
    }
  });
  it('keeps the edges of a cube sharp and a sphere smooth', () => {
    expect(withNormals({ ...shapeModel('cube'), normals: null }).positions.length / 3).toBe(24);
    const ball = shapeModel('sphere'), again = withNormals({ ...ball, normals: null });
    for (let i = 0; i < again.positions.length; i += 3) expect(again.positions[i] * again.normals![i] + again.positions[i + 1] * again.normals![i + 1] + again.positions[i + 2] * again.normals![i + 2]).toBeGreaterThan(0.995);
  });
});

describe('packed glTF', () => {
  const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'));
  // Made for this test: a bent grid of 3 by 3 points; a square of 8 by 8, red on the left and blue on the right.
  const grid = bytes('RFJBQ08CAgEBAAAACQgBCAIAA3/aB/8BEf8CiEAC/wAAAAAAAQAJAwAAAgEDCQIAAQIBAQEADAORIx0HH1UVBASOPYT//////w+A/wPg/wAACAAAAAAA/wcAAAAAAAAAAAAAAAAAAAAAAEALAQEBAAsDrSofVRUDKmJM////PwAA/A8AAAAAAP8DAAAAAAAAAAAAAAAAgD8K');
  const picture = [
    'q0tUWCAyMLsNChoKAAAAAAEAAAAIAAAACAAAAAAAAAAAAAAAAQAAAAEAAAABAAAAaAAAACwAAACUAAAAJAAAALgAAAAAAAAAjAAAAAAAAABEAQAAAAAAAAIAAAAAAAAAAAAAAAAAAAAsAAAAAAAAAAIAKACjAQIAAwMAAAgAAAAAAAAAAAA/AAAAAAAAAAAA/////x8AAABLVFh3cml0ZXIAQmFzaXMgVW5pdmVyc2FsIDIuNTAAAAIAAgAvAAAACQAAACwAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAcwJQAAAAAAAAyQ6ABTAkAAAAAAEEHjBYMgBkAAAAAAACkGABTAAQAAAAAyBBWAayqqqr6////B2DARAAAAAAAAJJKAJgAEAAAAABAHAEmBAgAAACAIHJKAcAEAAAAAAAAAggAxAA=',
    'q0tUWCAyMLsNChoKAAAAAAEAAAAIAAAACAAAAAAAAAAAAAAAAQAAAAEAAAACAAAAaAAAACwAAACUAAAAJAAAAAAAAAAAAAAAAAAAAAAAAAC4AAAAAAAAACQAAAAAAAAAQAAAAAAAAAAsAAAAAAAAAAIAKACmAQIAAwMAABAAAAAAAAAAAAB/AAAAAAAAAAAA/////x8AAABLVFh3cml0ZXIAQmFzaXMgVW5pdmVyc2FsIDIuNTAAACi1L/0gQN0AAIDXHIXiP+JlAJeCh/u/MMsDAwBDYTDz8RdwAQ==',
  ].map(bytes);
  it('unpacks Draco', async () => {
    const decoders = await packed(), empty = (count: number, type: string, componentType = 5126) => ({ count, type, componentType });
    const file = (data: Uint8Array) => new Blob([JSON.stringify({ asset: { version: '2.0' }, nodes: [{ mesh: 0 }], extensionsRequired: ['KHR_draco_mesh_compression'],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, extensions: { KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: 0, TEXCOORD_0: 1 } } } }] }],
      accessors: [empty(9, 'VEC3'), empty(9, 'VEC2'), empty(24, 'SCALAR', 5123)], bufferViews: [{ buffer: 0, byteLength: data.length }], buffers: [{ byteLength: data.length, uri: uri(data) }] })]);
    const m = await loadModel(file(grid), { decoders });
    expect([m.positions.length / 3, m.indices.length / 3]).toEqual([9, 8]);
    m.bounds.forEach((x, i) => expect(x).toBeCloseTo([0, 0, 0, 2, 2, 1][i], 2)); // positions are kept to 11 bits
    expect(area(m)).toBeCloseTo(4, 2);
    m.uvs!.forEach((x, i) => { if (i % 2 === 0) expect(x).toBeCloseTo(m.positions[(i / 2) * 3] / 2, 2); });
    await expect(loadModel(file(grid.slice(0, 60)), { decoders })).rejects.toThrow(/Draco/);
    expect((await loadModel(file(grid), { decoders })).indices.length).toBe(24); // works again after a damaged file
    await expect(loadModel(file(grid))).rejects.toThrow(/Draco/);
  });
  it('unpacks KTX2 textures of both kinds', async () => {
    const decode = await (await packed()).ktx2!();
    for (const file of picture) {
      const { width, height, data } = decode(file);
      expect([width, height, data.length]).toEqual([8, 8, 256]);
      const [r, , b, a] = data, [r2, , b2] = data.subarray(28);
      expect([r > 180, b < 80, r2 < 80, b2 > 180, a]).toEqual([true, true, true, true, 255]);
    }
    expect(() => decode(picture[0].slice(0, 90))).toThrow(/KTX2/);
  });
  it('reads relief, gloss and glow, and leaves out a map with other coordinates', async () => {
    const uri = 'data:image/png;base64,iVBORw0KGgo=', read = async (texCoord: number) => (await loadModel(new Blob([gltf([triangle, { a: new Float32Array(6), type: 'VEC2' }], {
      meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }], images: [{ uri }], textures: [{ source: 0 }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 0 }, roughnessFactor: 0.5 }, normalTexture: { index: 0, scale: 0.7, texCoord }, emissiveTexture: { index: 0 }, emissiveFactor: [1, 0.5, 0] }] })]))).materials[0];
    const m = await read(0);
    expect(m).toMatchObject({ relief: { scale: 0.7 }, gloss: { roughness: 0.5, metal: 1 }, glow: { color: [1, 0.5, 0] }, emissive: [0, 0, 0] });
    expect((await read(1)).relief).toBeUndefined();
  });
  it('takes PNG when KTX2 lies beside it and names only the files it needs', async () => {
    const json = gltf([triangle, { a: new Float32Array(6), type: 'VEC2' }], { meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1 } }], images: [{ uri: 'a.ktx2' }, { uri: 'a.png' }, { uri: 'bumps.ktx2' }],
      textures: [{ source: 1, extensions: { KHR_texture_basisu: { source: 0 } } }, { extensions: { KHR_texture_basisu: { source: 2 } } }] });
    expect((await loadModel(new Blob([json]))).missing).toEqual(['a.png', 'bumps.ktx2']);
  });
});
