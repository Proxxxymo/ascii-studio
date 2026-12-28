import createDraco from '../vendor/draco_wasm_wrapper.cjs';
import dracoWasm from '../vendor/draco_decoder.wasm';
import createBasis from '../vendor/basis_transcoder.cjs';
import basisWasm from '../vendor/basis_transcoder.wasm';
import type { DracoDecode, Ktx2Decode, ModelDecoders } from './models/types';

/* Draco meshes and KTX2 textures. Kept apart from scene3d: the two libraries weigh a megabyte. They need no network. */

/** Starts a library on its first use. After a failure it starts anew, because damaged data may leave it broken. */
function lazy<A, R>(start: () => Promise<(data: Uint8Array, more: A) => R>) {
  let ready: ReturnType<typeof start> | null = null;
  return () => (ready ??= start().then(run => (data: Uint8Array, more: A) => { try { return run(data, more); } catch (e) { ready = null; throw e; } }));
}

const draco = lazy(async () => {
  const lib = await createDraco({ wasmBinary: dracoWasm });
  const types: Record<number, number> = { 5120: lib.DT_INT8, 5121: lib.DT_UINT8, 5122: lib.DT_INT16, 5123: lib.DT_UINT16, 5125: lib.DT_UINT32, 5126: lib.DT_FLOAT32 };
  const arrays = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
  const decode: DracoDecode = (data, wanted) => {
    const fail = () => Error('Сетка Draco повреждена'), decoder = new lib.Decoder(), mesh = new lib.Mesh();
    const copy = <T extends { length: number }>(count: number, type: { new (b: ArrayBuffer, at: number, n: number): T & { slice(): T }; BYTES_PER_ELEMENT: number }, fill: (bytes: number, at: number) => void): T => {
      const bytes = count * type.BYTES_PER_ELEMENT, at = lib._malloc(bytes);
      try { fill(bytes, at); return new type(lib.HEAPU8.buffer, at, count).slice(); } finally { lib._free(at); }
    };
    try {
      const status = decoder.DecodeArrayToMesh(new Int8Array(data), data.length, mesh);
      if (!status.ok() || !mesh.ptr) throw fail();
      const points = mesh.num_points();
      const indices = copy(mesh.num_faces() * 3, Uint32Array, (bytes, at) => decoder.GetTrianglesUInt32Array(mesh, bytes, at));
      return { indices, attributes: wanted.map(({ id, componentType, width }) => {
        const attribute = decoder.GetAttributeByUniqueId(mesh, id), type = arrays[componentType as keyof typeof arrays];
        if (!attribute?.ptr || !type || attribute.num_components() !== width) throw fail();
        return copy<ArrayLike<number>>(points * width, type as any, (bytes, at) => { if (!decoder.GetAttributeDataArrayForAllPoints(mesh, attribute, types[componentType], bytes, at)) throw fail(); });
      }) };
    } finally { lib.destroy(mesh); lib.destroy(decoder); }
  };
  return decode;
});

const RGBA32 = 13, LARGEST = 4096;
const ktx2 = lazy(async () => {
  const lib = await createBasis({ wasmBinary: basisWasm });
  lib.initializeBasis();
  const decode: Ktx2Decode = data => {
    const file = new lib.KTX2File(new Uint8Array(data));
    try {
      if (!file.isValid()) throw Error('Текстура KTX2 повреждена или сжата не по Basis Universal');
      // Glyphs do not show more than this, and a smaller copy is usually in the file.
      let level = 0;
      while (level + 1 < file.getLevels() && Math.max(file.getWidth(), file.getHeight()) >> level > LARGEST) level++;
      const { origWidth: width, origHeight: height } = file.getImageLevelInfo(level, 0, 0), out = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, RGBA32));
      if (out.length !== width * height * 4 || !file.startTranscoding() || !file.transcodeImage(out, level, 0, 0, RGBA32, 0, -1, -1)) throw Error('Текстура KTX2 повреждена');
      return { width, height, data: out };
    } finally { file.close(); file.delete(); }
  };
  return decode as (data: Uint8Array, more: void) => ReturnType<Ktx2Decode>;
});

/** Pass to `loadModel` and `prepareModel` to open models packed with Draco or with KTX2 textures. */
export const decoders: ModelDecoders = { draco, ktx2 };
