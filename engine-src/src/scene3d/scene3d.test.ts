import { describe, it, expect } from 'vitest';
import {
  resolveNodes,
  shapeModel,
  mesh3D,
  transform3D,
  heightField,
  visibleBox,
  viewProjection,
} from '../scene3d';
import { checkSkin } from './resources';
describe('scene3d', () => {
  const model = shapeModel('cube');
  it('composes instances and inherits hidden state independent of input order', () => {
    const child = { id: 'arm', model, parent: 'torso', instances: [{ position: [1, 0, 0] as const }] };
    const parent = { id: 'torso', position: [3, 0, 0] as const, scale: 2 };
    expect(resolveNodes([child, parent])[0].matrices[0][12]).toBe(5);
    expect(resolveNodes([child, { ...parent, hidden: true }])).toHaveLength(0);
    expect(() => resolveNodes([child])).toThrow();
    expect(() => resolveNodes([child, { ...parent, parent: 'arm' }])).toThrow();
  });
  it('rejects invalid meshes and singular transforms', () => {
    expect(() => mesh3D({ positions: [0, 0, 0, 1, 1, 1, 2, 2, 2], indices: [0, 1, 3] })).toThrow();
    expect(() => transform3D({ scale: 0 })).toThrow();
  });
  it('computes indexed terrain normals', () => {
    const m = heightField(5, 3, 10, 5, (x, z) => x + z);
    expect(m.indices.length).toBe(90);
    expect(m.normals![1]).toBeCloseTo(1 / Math.sqrt(3));
  });
  it('culls behind camera, preserves partial intersections', () => {
    for (const orthoHeight of [undefined, 6]) {
      const vp = viewProjection({ eye: [0, 0, 5], target: [0, 0, 0], orthoHeight }, 1);
      expect(visibleBox(vp, transform3D({ position: [3, 0, 0] }), model.bounds)).toBe(true);
      expect(visibleBox(vp, transform3D({ position: [0, 0, 8] }), model.bounds)).toBe(false);
    }
  });
  it('validates skin weights', () => {
    expect(() =>
      checkSkin({ palette: [transform3D()], weights: new Float32Array(4), joints: new Uint16Array(4) }, 1),
    ).toThrow();
  });
});
