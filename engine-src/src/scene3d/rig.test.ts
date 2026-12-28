import { describe, expect, it } from 'vitest';
import { createRig, parseModel } from '../scene3d';
/** A bar of two bones (the upper one turns), plus a loose triangle whose own node slides. */
function file(change: (json: any) => void = () => {}) {
  const data: number[][] = [
    [0, 0, 0, 0.2, 0, 0, 0, 1, 0, 0.2, 1, 0, 0, 2, 0, 0.2, 2, 0], // positions, 6
    [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    [1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0],
    [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, 0, 1],
    [0, 1], [0, 0, 0, 1, 0, 0, Math.SQRT1_2, Math.SQRT1_2], [5, 0, 0, 5, 3, 0],
  ];
  const chunks: Buffer[] = [], views: object[] = [];
  let at = 0;
  const add = (b: Buffer) => { b = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); chunks.push(b); at += b.length; };
  data.forEach(v => add(Buffer.from(new Float32Array(v).buffer)));
  add(Buffer.from(new Uint8Array([0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0])));
  add(Buffer.from(new Uint16Array([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]).buffer));
  const f = (bufferView: number, count: number, type: string, componentType = 5126) => ({ bufferView, count, type, componentType });
  const json = {
    asset: { version: '2.0' }, scenes: [{ nodes: [0, 1, 3] }],
    // The skinned mesh sits on a moved node, which glTF tells readers to ignore.
    nodes: [{ mesh: 0, skin: 0, translation: [9, 9, 9] }, { children: [2] }, { translation: [0, 1, 0] }, { mesh: 1, translation: [5, 0, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 7, WEIGHTS_0: 2 }, indices: 8, material: 0 }] }, { primitives: [{ attributes: { POSITION: 0 }, indices: 8, material: 1 }] }],
    materials: [{ name: 'skin' }, { name: 'steel' }], skins: [{ joints: [1, 2], inverseBindMatrices: 3 }],
    animations: [{ name: 'bend', channels: [{ sampler: 0, target: { node: 2, path: 'rotation' } }], samplers: [{ input: 4, output: 5 }] },
      { name: 'slide', channels: [{ sampler: 0, target: { node: 3, path: 'translation' } }], samplers: [{ input: 4, output: 6 }] }],
    accessors: [f(0, 6, 'VEC3'), f(1, 6, 'VEC3'), f(2, 6, 'VEC4'), f(3, 2, 'MAT4'), f(4, 2, 'SCALAR'), f(5, 2, 'VEC4'), f(6, 2, 'VEC3'), f(7, 6, 'VEC4', 5121), f(8, 12, 'SCALAR', 5123)],
    bufferViews: views, buffers: [{ byteLength: at, uri: 'data:application/octet-stream;base64,' + Buffer.concat(chunks).toString('base64') }],
  };
  change(json);
  return parseModel(JSON.stringify(json));
}
describe('glTF rig', () => {
  const place = (model: ReturnType<typeof file>, rig: ReturnType<typeof createRig>, v: number) => {
    const out = [0, 0, 0], p = [...model.positions.slice(v * 3, v * 3 + 3), 1];
    for (let k = 0; k < 4; k++) { const m = rig.skin.palette[rig.skin.joints[v * 4 + k]], w = rig.skin.weights[v * 4 + k]; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[r] += w * m[c * 4 + r] * p[c]; }
    return out.map(x => Math.round(x * 1e4) / 1e4 + 0);
  };
  it('turns bones about their joint and ignores the node of a skinned mesh', () => {
    const model = file(), rig = createRig(model);
    expect(rig.clips).toEqual([{ name: 'bend', duration: 1 }, { name: 'slide', duration: 1 }]);
    rig.pose({ clip: 'bend', time: 0 });
    expect(place(model, rig, 4)).toEqual([0, 2, 0]);
    rig.pose({ clip: 'bend', time: 1, loop: false });
    expect(place(model, rig, 0)).toEqual([0, 0, 0]);
    expect(place(model, rig, 4)).toEqual([-1, 1, 0]);
    rig.pose({ clip: 'bend', time: 0.5 });
    expect(place(model, rig, 4)).toEqual([-0.7071, 1.7071, 0]);
    const once = place(model, rig, 4);
    rig.pose({ clip: 'bend', time: 7.5 }); // loops, and depends on nothing but time
    expect(place(model, rig, 4)).toEqual(once);
  });
  it('moves an unskinned mesh with its node', () => {
    const model = file(), rig = createRig(model);
    rig.pose({ clip: 'slide', time: 0.5 });
    expect(place(model, rig, 6)).toEqual([5, 1.5, 0]);
    expect(place(model, rig, 4)).toEqual([0, 2, 0]);
  });
  it('blends clips', () => {
    const model = file(), rig = createRig(model);
    rig.pose({ clip: 'bend', time: 0 }, { clip: 'bend', time: 1, loop: false, weight: 0.5 });
    expect(place(model, rig, 4)).toEqual([-0.7071, 1.7071, 0]);
    expect(() => rig.pose({ clip: 'swim' })).toThrow();
  });
  it('steps, and reads cubic splines', () => {
    let model = file(j => { j.animations[1].samplers[0].interpolation = 'STEP'; });
    let rig = createRig(model);
    rig.pose({ clip: 'slide', time: 0.9 });
    expect(place(model, rig, 6)).toEqual([5, 0, 0]);
    model = file(j => {
      const values = new Float32Array([0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 5, 3, 0, 0, 0, 0]);
      j.buffers.push({ byteLength: 72, uri: 'data:;base64,' + Buffer.from(values.buffer).toString('base64') });
      j.bufferViews.push({ buffer: 1, byteOffset: 0, byteLength: 72 });
      j.accessors.push({ bufferView: j.bufferViews.length - 1, count: 6, type: 'VEC3', componentType: 5126 });
      j.animations[1].samplers[0] = { input: 4, output: j.accessors.length - 1, interpolation: 'CUBICSPLINE' };
    });
    rig = createRig(model);
    rig.pose({ clip: 'slide', time: 0.25 });
    expect(place(model, rig, 6)[1]).toBeCloseTo(3 * (3 / 16 - 2 / 64), 4);
  });
  it('draws a file with a damaged skin or clip still', () => {
    expect(file(j => { j.skins[0].joints = [1, 99]; }).rig).toBeUndefined();
    expect(file(j => { j.animations[0].samplers[0].output = 99; }).rig!.clips.map(c => c.name)).toEqual(['slide']);
    const still = file(j => { delete j.animations; delete j.nodes[0].skin; });
    expect(still.rig).toBeUndefined();
    expect(() => createRig(still)).toThrow();
  });
});
