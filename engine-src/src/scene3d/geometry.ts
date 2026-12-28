import { withNormals } from '../models/normals';
import type { Model3D } from '../models/types';

export interface MeshInput {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  normals?: ArrayLike<number>;
  /** Keep original indices and vertex count for attached skin or morph arrays.
   * If normals are missing, share area-weighted normals at each original vertex. */
  preserveVertices?: boolean;
  uvs?: ArrayLike<number>;
  colors?: ArrayLike<number>;
}
export function mesh3D(data: MeshInput): Model3D {
  const positions = new Float32Array(data.positions),
    n = positions.length / 3;
  if (!Number.isInteger(n) || n < 3 || !data.indices.length || data.indices.length % 3)
    throw new RangeError('Expected indexed triangles');
  const indices = new Uint32Array(data.indices);
  for (let i = 0; i < indices.length; i++)
    if (indices[i] !== data.indices[i] || indices[i] >= n) throw new RangeError('Vertex index out of bounds');
  const bounds = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < positions.length; i++) {
    const k = i % 3;
    bounds[k] = Math.min(bounds[k], positions[i]);
    bounds[k + 3] = Math.max(bounds[k + 3], positions[i]);
  }
  const normals = data.normals ? new Float32Array(data.normals) : null,
    colors = data.colors ? new Float32Array(data.colors) : null,
    uvs = data.uvs ? new Float32Array(data.uvs) : null;
  if (
    !positions.every(Number.isFinite) ||
    [normals, colors, uvs].some(
      (a) => a && (a.length !== n * (a === uvs ? 2 : 3) || !a.every(Number.isFinite)),
    )
  )
    throw new RangeError('Invalid vertex attributes');
  const model: Model3D = {
    positions,
    normals,
    colors,
    uvs,
    indices,
    bounds,
    up: 'y',
    format: 'shape',
    groups: [{ start: 0, count: indices.length, material: 0 }],
    materials: [
      { name: 'default', color: [1, 1, 1, 1], emissive: [0, 0, 0], texture: null, doubleSided: true },
    ],
  };
  if (!normals && data.preserveVertices) {
    const smooth = new Float32Array(positions.length);
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
      const ux=positions[b]-positions[a], uy=positions[b+1]-positions[a+1], uz=positions[b+2]-positions[a+2];
      const vx=positions[c]-positions[a], vy=positions[c+1]-positions[a+1], vz=positions[c+2]-positions[a+2];
      const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
      for(let j=0;j<3;j++){
        const k=indices[i+j]*3;
        smooth[k]+=x;smooth[k+1]+=y;smooth[k+2]+=z;
      }
    }
    for(let i=0;i<smooth.length;i+=3){
      const len=Math.hypot(smooth[i],smooth[i+1],smooth[i+2]);
      if(len>1e-12){
        smooth[i]/=len;smooth[i+1]/=len;smooth[i+2]/=len;
      }else smooth[i+1]=1;
    }
    return {...model,normals:smooth};
  }
  return normals ? model : withNormals(model);
}
/** A centred XZ mesh. UVs follow the grid. Central differences give continuous normals. */
export function heightField(
  columns: number,
  rows: number,
  width: number,
  depth: number,
  height: (x: number, z: number) => number = () => 0,
) {
  if (
    !Number.isInteger(columns) ||
    !Number.isInteger(rows) ||
    columns < 1 ||
    rows < 1 ||
    (columns + 1) * (rows + 1) > 2000000 ||
    !(width > 0 && depth > 0)
  )
    throw new RangeError('Invalid height field');
  const stride = columns + 1,
    n = stride * (rows + 1),
    positions = new Float32Array(3 * n),
    uvs = new Float32Array(2 * n),
    normals = new Float32Array(3 * n),
    indices = new Uint32Array(6 * columns * rows);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const id = j * stride + i,
        u = i / columns,
        v = j / rows,
        x = (u - 0.5) * width,
        z = (v - 0.5) * depth;
      positions.set([x, height(x, z), z], id * 3);
      uvs.set([u, v], id * 2);
      if (i < columns && j < rows)
        indices.set([id, id + stride, id + 1, id + 1, id + stride, id + stride + 1], 6 * (j * columns + i));
    }
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const id = j * stride + i,
        l = i ? 1 : 0,
        r = i < columns ? 1 : 0,
        t = j ? 1 : 0,
        b = j < rows ? 1 : 0;
      const x = ((positions[(id - l) * 3 + 1] - positions[(id + r) * 3 + 1]) * columns) / ((l + r) * width);
      const z =
        ((positions[(id - t * stride) * 3 + 1] - positions[(id + b * stride) * 3 + 1]) * rows) /
        ((b + t) * depth);
      const d = Math.hypot(x, 1, z);
      normals.set([x / d, 1 / d, z / d], 3 * id);
    }
  return mesh3D({ positions, indices, normals, uvs });
}
