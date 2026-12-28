import { createSky, type Sky3D } from './scene3d/sky';
export type {Sky3D} from './scene3d/sky';
import { createBloom } from './scene3d/bloom';
import type { Model3D, ModelDecoders, ModelTexture } from './models/types';
import { MAX_BONES, Pool, type Skin3D } from './scene3d/resources';
import { depth, fragment } from './scene3d/shaders';
import {
  multiply4,
  transform3D,
  unit,
  viewProjection,
  visibleBox,
  type Vec3,
  type Mat4,
  type Camera3D,
  type Transform3D,
} from './scene3d/math';
export * from './scene3d/math';
export * from './scene3d/geometry';
export * from './models/load';
export * from './models/shapes';
export type * from './models/types';
export type { Shape3D, Skin3D } from './scene3d/resources';
export { createRig, type Rig3D, type ClipState } from './scene3d/rig';

/** Unpacks the textures. KTX2 needs `decoders`. */
export async function prepareModel(model: Model3D, decoders: ModelDecoders = {}): Promise<Model3D> {
  const maps = new Set(model.materials.flatMap((m) => [m.texture, m.relief?.texture, m.gloss?.texture, m.glow?.texture]));
  const decoded = new Map();
  await Promise.all(
    [...maps].map(async (map) => {
      if (!map?.bytes || map.image) return;
      if (map.mimeType === 'image/ktx2') {
        if (!decoders.ktx2) throw Error('Текстуры сжаты в KTX2, а распаковщик не подключен');
        const decode = await decoders.ktx2();
        decoded.set(map, { ...map, image: decode(map.bytes) });
        return;
      }
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(map.bytes)], { type: map.mimeType ?? '' }),
      );
      try {
        const { width, height } = bitmap,
          c = new OffscreenCanvas(width, height).getContext('2d');
        if (!c) throw Error('Missing image decoder canvas');
        c.drawImage(bitmap, 0, 0);
        decoded.set(map, {
          ...map,
          image: { width, height, data: new Uint8Array(c.getImageData(0, 0, width, height).data) },
        });
      } finally {
        bitmap.close();
      }
    }),
  );
  const ready = <T extends { texture: ModelTexture | null }>(m: T): T => ({ ...m, texture: decoded.get(m.texture) ?? m.texture });
  return {
    ...model,
    materials: model.materials.map((m) => ({
      ...ready(m),
      ...(m.relief && { relief: ready(m.relief) }),
      ...(m.gloss && { gloss: ready(m.gloss) }),
      ...(m.glow && { glow: ready(m.glow) }),
    })),
  };
}
export interface GlyphStyle3D {
  color?: Vec3;
  emissive?: Vec3;
  metal?: number;
  roughness?: number;
  cutoff?: number;
  charset?: string;
  cells?: readonly [number, number];
  mapping?: 'local' | 'uv';
  variation?: number;
  underpaint?: number;
  /** Integrate the glyph atlas at distance without a constant fill or fog between strokes. */
  strictGlyphs?: boolean;
  /** 0 follows illumination, 1 holds the glyph on the surface as the lights move. */
  glyphLock?: number;
  /** Brightness of strokes in strict glyph mode, without lifting the clear background. */
  inkGain?: number;
  /** Open spaces between glyphs, for thin plants and particles. Depth shadows stay solid. */
  inkCutoff?: number;
  /** Stable per-instance variation of color and glyph choice, even during frustum culling. */
  instanceVariation?: number;
  /** Number of the material, 1 to 13, for a picture drawn with `surfaces: true`. */
  surface?: number;
  /** How much of the snow and rain of the frame reaches it, 0 to 1. */
  exposed?: number;
}
export interface Node3D extends Transform3D {
  id: string;
  parent?: string;
  hidden?: boolean;
  model?: Model3D;
  style?: GlyphStyle3D;
  /** Overrides of `style` for parts of a loaded model, by material name or index. */
  materials?: Readonly<Record<string, GlyphStyle3D>>;
  instances?: readonly Transform3D[];
  /** Reuse unchanged instance arrays. Replace the array after editing its members. */
  staticInstances?: boolean;
  skin?: Skin3D;
  wind?: { amount: number; speed?: number; frequency?: number; rootY?: number };
  castShadow?: boolean;
  receiveShadow?: boolean;
}
export interface Frame3D {
  camera: Camera3D;
  nodes: readonly Node3D[];
  time?: number;
  ambient?: Vec3;
  exposure?: number;
  bloom?: number;
  /** Lower values let small bright strokes contribute to the halo. Default 0.22. */
  bloomThreshold?: number;
  fog?: number;
  background?: Vec3;
  /** Snow on surfaces that face up and water on all of them, 0 to 1. */
  weather?: { snow?: number; wet?: number };
  /** Keeps the view of a target open: what stands between it and the eye, above `floor`, dissolves. */
  clearing?: { eye: Vec3; target: Vec3; radius: number; floor: number };
  sky?: Sky3D;
  sun?: { direction?: Vec3; color?: Vec3; target?: Vec3; span?: number; shadow?: boolean; bias?: number };
  points?: readonly {
    position: Vec3;
    color: Vec3;
    range: number;
    shadow?: boolean;
    bias?: number;
    near?: number;
  }[];
}
export interface Options3D {
  shadowSize?: number;
  pointShadowSize?: number;
  font?: string;
  preserveDrawingBuffer?: boolean;
  /** Keep `style.surface` in the alpha channel as 1 - surface / 255, for a later pass that picks signs by material. */
  surfaces?: boolean;
}
const defaultRamp = '.:,-~i!+/*rvxcoak%#MW@';
const zero: Vec3 = [0, 0, 0],
  white: Vec3 = [1, 1, 1];
const faces: [Vec3, Vec3][] = [
  [
    [1, 0, 0],
    [0, -1, 0],
  ],
  [
    [-1, 0, 0],
    [0, -1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [0, -1, 0],
    [0, 0, -1],
  ],
  [
    [0, 0, 1],
    [0, -1, 0],
  ],
  [
    [0, 0, -1],
    [0, -1, 0],
  ],
];
function offset(v: Vec3, d: Vec3, k = 1): Vec3 {
  return [v[0] + k * d[0], v[1] + k * d[1], v[2] + k * d[2]];
}
const zUp = transform3D({ rotation: [-Math.PI / 2, 0, 0] });
type InstanceCache = WeakMap<readonly Transform3D[], { world: Mat4; up: string; matrices: Mat4[] }>;
export function resolveNodes(nodes: readonly Node3D[], cache?: InstanceCache) {
  const ids = new Map(nodes.map((n) => [n.id, n]));
  if (ids.size !== nodes.length) throw Error('Duplicate node id');
  const worlds = new Map<string, Mat4 | null>(),
    busy = new Set<string>();
  function world(id: string): Mat4 | null {
    if (worlds.has(id)) return worlds.get(id)!;
    const node = ids.get(id);
    if (!node || busy.has(id)) throw Error('Unknown or cyclic parent: ' + id);
    busy.add(id);
    const parent = node.parent === undefined ? undefined : world(node.parent);
    const w =
      node.hidden || parent === null
        ? null
        : parent
          ? multiply4(parent, transform3D(node))
          : transform3D(node);
    busy.delete(id);
    worlds.set(id, w);
    return w;
  }
  return nodes.flatMap((node) => {
    const w = world(node.id),
      model = node.model;
    if (!w || !model) return [];
    const key = node.staticInstances ? node.instances : undefined;
    const previous = key && cache?.get(key);
    if (previous && previous.up === model.up && w.every((v, i) => previous.world[i] === v))
      return [{ node, model, matrices: previous.matrices }];
    let matrices = node.instances ? node.instances.map((i) => multiply4(w, transform3D(i))) : [w];
    if (model.up === 'z') matrices = matrices.map((m) => multiply4(m, zUp));
    if (key) cache?.set(key, { world: w.slice(), up: model.up, matrices });
    return [{ node, model, matrices }];
  });
}
function setup(pool: Pool, options: Options3D) {
  return {
    lit: pool.program(fragment),
    shadow: pool.program(depth),
    atlas: pool.atlas(options.font ?? 'monospace'),
    sun: pool.depthTarget(options.shadowSize ?? 1024, false),
    lamp: pool.depthTarget(options.pointShadowSize ?? 512, true),
    bones: pool.matrices(MAX_BONES),
  };
}
type Asset = { pool: Pool; mesh: ReturnType<Pool['mesh']>; skin?: Skin3D; size: number };
export class Scene3D {
  readonly gl: WebGL2RenderingContext;
  private pool: Pool;
  private core: ReturnType<typeof setup>;
  private assets = new Map<Model3D, Asset[]>();
  private instances: InstanceCache = new WeakMap();
  private clip = new Float32Array(16);
  private sky?: ReturnType<typeof createSky>;
  private bloom?: ReturnType<typeof createBloom>;
  private scratch = new Float32Array(16);
  private bones = new Float32Array(MAX_BONES * 16);
  private dead = false;
  private glyphAtlas?: ImageData;
  private lost = (e: Event) => e.preventDefault();
  private restore = () => {
    // Lost resources are already invalid. Deleting them in a restored context is illegal.
    this.assets.clear();
    this.bloom = undefined;
    this.sky=undefined;
    this.pool = new Pool(this.gl);
    this.core = setup(this.pool, this.options);
    if(this.glyphAtlas)this.setGlyphAtlas(this.glyphAtlas);
  };
  constructor(
    readonly canvas: HTMLCanvasElement | OffscreenCanvas,
    private options: Options3D = {},
  ) {
    const g = canvas.getContext('webgl2', {
      alpha: !!options.surfaces,
      premultipliedAlpha: false,
      depth: true,
      antialias: true,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
    }) as WebGL2RenderingContext | null;
    if (!g) throw Error('Scene3D requires WebGL2');
    this.gl = g;
    this.pool = new Pool(g);
    try {
      this.core = setup(this.pool, options);
    } catch (e) {
      this.pool.release();
      throw e;
    }
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.restore);
  }
  /** Supply a red-channel, 16 by 6 atlas of 32 px tiles for ASCII code points 32..126. */
  setGlyphAtlas(bitmap: ImageData) {
    if (bitmap.width !== 512 || bitmap.height !== 192) throw RangeError('Expected a 512 × 192 glyph atlas');
    const g = this.gl;
    if (this.dead || g.isContextLost()) throw Error('Scene3D context unavailable');
    g.activeTexture(g.TEXTURE1);
    this.glyphAtlas = bitmap;
    g.bindTexture(g.TEXTURE_2D, this.core.atlas);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, bitmap.width, bitmap.height, g.RGBA, g.UNSIGNED_BYTE, bitmap.data);
    g.generateMipmap(g.TEXTURE_2D);
    g.activeTexture(g.TEXTURE0);
  }
  invalidate(model?: Model3D) {
    this.instances = new WeakMap();
    for (const [key, list] of this.assets)
      if (!model || key === model) {
        for (const a of list) a.pool.release();
        this.assets.delete(key);
      }
  }
  destroy() {
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    this.invalidate();
    this.pool.release();
    this.glyphAtlas=undefined;
    this.dead = true;
  }
  private asset(model: Model3D, skin?: Skin3D) {
    const list = this.assets.get(model) ?? [];
    const cached = list.find(
      (a) =>
        a.skin?.joints === skin?.joints &&
        a.skin?.weights === skin?.weights &&
        !a.skin?.shape === !skin?.shape &&
        a.size === (skin?.palette.length ?? 0),
    );
    if (cached) return cached.mesh;
    const pool = new Pool(this.gl);
    try {
      const mesh = pool.mesh(model, skin);
      list.push({ pool, mesh, skin, size: skin?.palette.length ?? 0 });
      this.assets.set(model, list);
      return mesh;
    } catch (e) {
      pool.release();
      throw e;
    }
  }
  render(frame: Frame3D) {
    const g = this.gl,
      { sun, lamp, atlas, bones, shadow, lit } = this.core;
    if (this.dead || g.isContextLost()) throw Error('Scene3D context unavailable');
    const w = g.drawingBufferWidth,
      h = g.drawingBufferHeight,
      vp = viewProjection(frame.camera, w / h);
    const s = frame.sun ?? {},
      dir = unit(s.direction ?? [-0.6, 1, 0.4]),
      target = s.target ?? zero,
      span = s.span ?? 20;
    const lightVP = viewProjection(
      { eye: offset(target, dir, span * 1.5), target, orthoHeight: span, near: 0.01, far: span * 3 },
      1,
    );
    const pts = frame.points ?? [],
      p = pts[0],
      near = p?.near ?? 0.04;
    if (
      pts.length > 8 ||
      pts.some((l, i) => !(l.range > 0) || (i > 0 && l.shadow)) ||
      (p?.shadow && !(near > 0 && near < p.range))
    )
      throw new RangeError(
        'Up to 8 points with positive ranges. Only point 0 supports shadows and requires near < range',
      );
    const stats = { visible: 0, drawCalls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 };
    g.activeTexture(g.TEXTURE0);
    const batches = resolveNodes(frame.nodes, this.instances).map(({ node, model, matrices }) => {
      const style = node.style ?? {},
        own = node.materials,
        // One style for each material of the model; the node's style where nothing is set for it.
        styles = model.materials.map((m, i) => {
          const part = own && (own[i] ?? own[m.name]);
          return part ? { ...style, ...part } : style;
        });
      for (const a of new Set(styles)) {
        if (!/^[ -~]{1,32}$/.test(a.charset ?? defaultRamp)) throw Error('Expected 1..32 printable ASCII characters');
        if (a.mapping === 'uv' && !model.uvs) throw Error('Missing UV coordinates');
      }
      const wind = node.wind,
        root = wind?.rootY ?? model.bounds[1];
      const pad = Math.abs(wind?.amount ?? 0) * Math.max(0, model.bounds[4] - root);
      if (matrices.length * 16 > this.scratch.length) this.scratch = new Float32Array(matrices.length * 16);
      return { node, model, matrices, mesh: this.asset(model, node.skin), styles, pad, root };
    });
    const draw = (m: Mat4, isDepth: boolean) => {
      const { use, u } = isDepth ? shadow : lit;
      use();
      g.uniformMatrix4fv(u('vp'), false, m);
      g.uniform1f(u('time'), frame.time ?? 0);
      g.uniform1i(u('albedo'), 0);
      g.uniform1i(u('bones'), 4);
      for (const { node, model, matrices, mesh, styles, pad, root } of batches) {
        if (isDepth && node.castShadow === false) continue;
        let n = 0;
        for(let index=0;index<matrices.length;index++){
          const world=matrices[index];
          if (node.skin || visibleBox(m, world, model.bounds, pad, this.clip)){
            this.scratch.set(world, 16 * n);
            // The fourth row of an affine matrix is always [0,0,0,1].
            // Carry the original instance index without an extra GPU buffer.
            this.scratch[16*n+3]=index;
            n++;
          }
        }
        if (!n) continue;
        mesh.upload(this.scratch, n * 16);
        const wind = node.wind,
          skin = node.skin;
        g.uniform4f(u('wind'), wind?.amount ?? 0, wind?.speed ?? 1, wind?.frequency ?? 1, root);
        g.uniform1i(u('skinned'), +!!skin);
        if (skin) {
          skin.palette.forEach((v, i) => {
            if (v.length !== 16) throw Error('Expected 4x4 bone matrix');
            this.bones.set(v, i * 16);
          });
          bones.upload(this.bones, skin.palette.length);
          if (skin.shape) mesh.reshape(skin.shape);
        }
        if (!isDepth) {
          stats.visible += n;
          g.uniform1i(u('shadeSun'), +(s.shadow !== false && node.receiveShadow !== false));
          g.uniform1i(u('shadePoint'), +(!!p?.shadow && node.receiveShadow !== false));
        }
        const apply = (a: GlyphStyle3D) => {
          g.uniform1f(u('cutoff'), a.cutoff ?? 0.5);
          if (isDepth) return;
          const chars = a.charset ?? defaultRamp;
          g.uniform1i(u('uvGrid'), +(a.mapping === 'uv'));
          g.uniform2f(u('cells'), ...(a.cells ?? ([9, 6] as const)));
          g.uniform1fv(
            u('ramp[0]'),
            Array.from(chars, (c) => c.charCodeAt(0) - 32),
          );
          g.uniform1i(u('count'), chars.length);
          g.uniform1f(u('underpaint'), a.underpaint ?? 0.19);
          g.uniform1i(u('strictGlyphs'), +!!a.strictGlyphs);
          g.uniform1f(u('glyphLock'), Math.max(0, Math.min(1, a.glyphLock ?? 0)));
          g.uniform1f(u('instanceVariation'), Math.max(0,Math.min(1,a.instanceVariation??0)));
          g.uniform1f(u('inkCutoff'),Math.max(0, Math.min(1, a.inkCutoff??0)));
          g.uniform1f(u('inkGain'), Math.max(0, Math.min(4, a.inkGain ?? 1)));
          g.uniform1f(u('variation'), a.variation ?? 0.55);
          g.uniform1f(u('roughness'), a.roughness ?? 0.65);
          g.uniform1f(u('metal'), a.metal ?? 0);
          g.uniform1f(u('surface'), a.surface ?? 0);
          g.uniform1f(u('exposed'), a.exposed ?? 1);
        };
        let active: GlyphStyle3D | undefined;
        for (const run of mesh.runs) {
          const a = styles[run.material];
          if (a !== active) apply((active = a));
          const c = a.color ?? white;
          const { color, emissive } = run.mat;
          g.uniform4f(u('baseColor'), color[0] * c[0], color[1] * c[1], color[2] * c[2], color[3]);
          if (!isDepth) g.uniform3f(u('emission'), ...offset(emissive, a.emissive ?? zero));
          if (!isDepth) {
            const { relief, gloss, glow } = run.mat;
            g.uniform3i(u('maps'), +!!relief, +!!gloss, +!!glow);
            if (relief) g.uniform1f(u('reliefScale'), relief.scale);
            if (gloss) g.uniform2f(u('glossScale'), gloss.roughness, gloss.metal);
            if (glow) g.uniform3f(u('glowScale'), ...glow.color);
            run.extra.forEach((tex, i) => {
              if (!tex) return;
              g.activeTexture(g.TEXTURE5 + i);
              g.bindTexture(g.TEXTURE_2D, tex);
            });
            g.activeTexture(g.TEXTURE0);
          }
          g.bindTexture(g.TEXTURE_2D, run.tex);
          g.drawElementsInstanced(g.TRIANGLES, run.count, g.UNSIGNED_INT, 4 * run.start, n);
          if (isDepth) {
            stats.shadowCalls++;
            stats.shadowTriangles += (run.count * n) / 3;
          } else {
            stats.drawCalls++;
            stats.triangles += (run.count * n) / 3;
          }
        }
      }
    };
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LESS);
    const pass = (map: typeof sun, i: number, m: Mat4) => {
      g.bindFramebuffer(g.FRAMEBUFFER, map.fbos[i]);
      g.viewport(0, 0, map.size, map.size);
      g.clear(g.DEPTH_BUFFER_BIT);
      draw(m, true);
    };
    if (s.shadow !== false) pass(sun, 0, lightVP);
    if (p?.shadow)
      faces.forEach(([d, up], i) =>
        pass(
          lamp,
          i,
          viewProjection(
            { eye: p.position, target: offset(p.position, d), up, fov: Math.PI / 2, near, far: p.range },
            1,
          ),
        ),
      );
    const bg = frame.background ?? ([0.025, 0.035, 0.055] as const);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, w, h);
    g.clearColor(...bg, 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const { use, u } = lit;
    use();
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, atlas);
    g.uniform1i(u('atlas'), 1);
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, sun.tex);
    g.uniform1i(u('sunMap'), 2);
    g.activeTexture(g.TEXTURE3);
    g.bindTexture(g.TEXTURE_CUBE_MAP, lamp.tex);
    g.uniform1i(u('lampMap'), 3);
    g.activeTexture(g.TEXTURE0);
    g.uniform3f(u('eye'), ...frame.camera.eye);
    g.uniform3f(u('fogColor'), ...bg);
    ['reliefMap', 'glossMap', 'glowMap'].forEach((name, i) => g.uniform1i(u(name), 5 + i));
    g.uniform2f(u('weather'), frame.weather?.snow ?? 0, frame.weather?.wet ?? 0);
    const open = frame.clearing;
    g.uniform2f(u('clearing'), open?.radius ?? 0, open?.floor ?? 0);
    if (open) {
      g.uniform3f(u('clearEye'), ...open.eye);
      g.uniform3f(u('clearTarget'), ...open.target);
    }
    g.uniform1f(u('fog'), frame.fog ?? 0);
    g.uniform1f(u('exposure'), frame.exposure ?? 1);
    g.uniform3f(u('ambient'), ...(frame.ambient ?? ([0.12, 0.14, 0.18] as const)));
    g.uniform3f(u('sunDir'), ...dir);
    g.uniform3f(u('sunColor'), ...(s.color ?? white));
    g.uniformMatrix4fv(u('sunVP'), false, lightVP);
    g.uniform1f(u('bias'), s.bias ?? 0.0007);
    g.uniform1f(u('pointNear'), near);
    g.uniform1f(u('pointBias'), p?.bias ?? 0.012);
    g.uniform1i(u('lampCount'), pts.length);
    if (pts.length) {
      g.uniform4fv(
        u('lamps[0]'),
        pts.flatMap((l) => [...l.position, l.range]),
      );
      g.uniform3fv(
        u('energy[0]'),
        pts.flatMap((l) => [...l.color]),
      );
    }
    draw(vp, false);
    g.bindVertexArray(null);
    if(frame.sky){
      this.sky??=createSky(this.pool);
      this.sky(frame.sky,vp,frame.camera.eye,frame.time??0,atlas);
      stats.drawCalls++;
      stats.triangles++;
    }
    if (frame.bloom && frame.bloom > 0) {
      this.bloom ??= createBloom(this.pool);
      this.bloom(frame.bloom,frame.bloomThreshold);
      stats.drawCalls++;
      stats.triangles++;
    }
    return stats;
  }
}
