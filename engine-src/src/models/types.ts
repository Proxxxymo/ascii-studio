/** Triangles ready for the GPU, whatever file they came from. Attributes run parallel to `positions`. */
export interface Model3D {
  /** x, y, z of every vertex. For a file with a skeleton this is its resting pose. */
  positions: Float32Array;
  /** Unit normals, or null when the file has none: see `withNormals`. */
  normals: Float32Array | null;
  /** Linear RGB, 0 to 1. */
  colors: Float32Array | null;
  /** u to the right, v down, as in glTF. */
  uvs: Float32Array | null;
  indices: Uint32Array;
  /** Runs of `indices` that share a material. */
  groups: { start: number; count: number; material: number }[];
  materials: Material3D[];
  /** Lowest x, y, z, then highest x, y, z. */
  bounds: Float32Array;
  /** The axis that points up in the file. */
  up: 'y' | 'z';
  format: ModelFormat | 'shape';
  /** Set when a glTF file has clips that move the model. Play them with `createRig`. */
  rig?: ModelRig;
  /** Files the model mentions that could not be read. It is drawn without them. */
  missing?: string[];
}
export type ModelFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply';
export interface Material3D {
  name: string;
  /** Linear RGB and opacity. */
  color: [number, number, number, number];
  /** Linear RGB, may exceed 1. */
  emissive: [number, number, number];
  texture: ModelTexture | null;
  doubleSided: boolean;
  /** Relief: a tangent-space normal map with green pointing up, and its strength. */
  relief?: { texture: ModelTexture; scale: number };
  /** Roughness in green, metal in blue, each multiplied by its number. */
  gloss?: { texture: ModelTexture; roughness: number; metal: number };
  /** Own light, multiplied by a linear RGB. */
  glow?: { texture: ModelTexture; color: [number, number, number] };
}
export interface ModelTexture {
  /** The PNG, JPEG, WebP or KTX2 file as it is. `prepareModel` turns it into `image`. */
  bytes: Uint8Array;
  mimeType: string;
  image: { width: number; height: number; data: Uint8Array } | null;
  wrap: 'repeat' | 'clamp' | 'mirror';
}
/**
 * Skeleton, shapes and clips. The state of a pose is one row of numbers: ten for each node (translation 3, rotation 4, scale 3),
 * then the weights of shapes.
 */
export interface ModelRig {
  /** Parent of each node, -1 for a root. */
  parents: Int32Array;
  /** Nodes sorted so that a parent always precedes its children. */
  order: Uint32Array;
  /** The state the file was saved in. */
  rest: Float64Array;
  /** Nodes placed by a fixed matrix instead of the ten numbers. */
  matrices: (Float64Array | null)[];
  bones: { node: number; inverse: Float64Array }[];
  /** Four bones and four weights per vertex. */
  joints: Uint16Array;
  weights: Float32Array;
  /** Morph targets: a smile, a blink. The resting ones are already in `positions`. */
  shapes: RigShape[];
  clips: { name: string; duration: number; channels: RigChannel[] }[];
}
/** What one shape changes, for the vertices that it moves. */
export interface RigShape {
  /** Place of its weight in the state. */
  weight: number;
  vertices: Uint32Array;
  positions: Float32Array;
  normals: Float32Array | null;
}
export interface RigChannel {
  node: number;
  /** The numbers of the state it drives. */
  at: number;
  size: number;
  /** A rotation: blended along an arc. */
  turn: boolean;
  times: Float32Array;
  values: Float32Array;
  mode: 'LINEAR' | 'STEP' | 'CUBICSPLINE';
}

/** Unpacks a Draco mesh. An attribute comes in numbers of its glTF component type, not normalized. */
export type DracoDecode = (data: Uint8Array, wanted: { id: number; componentType: number; width: number }[]) => { indices: Uint32Array; attributes: ArrayLike<number>[] };
export type Ktx2Decode = (data: Uint8Array) => { width: number; height: number; data: Uint8Array };
/** Outside libraries for packed models: `decoders` from `ascii-studio-engine/decoders`, or your own. Started only when a file needs them. */
export interface ModelDecoders {
  draco?: () => Promise<DracoDecode>;
  ktx2?: () => Promise<Ktx2Decode>;
}
