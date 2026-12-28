import type { Model3D, ModelTexture } from '../models/types';
import { withNormals } from '../models/normals';
import type { Mat4 } from './math';
import { vertex } from './shaders';
type GL = WebGL2RenderingContext;
export interface Skin3D {
  /** Four joint indices and weights per vertex. Palette contains joint world * inverse bind in local space. */
  joints: Uint16Array;
  weights: Float32Array;
  palette: readonly Mat4[];
  /** How far the vertices are from the resting shape. */
  shape?: Shape3D;
}
/** Morph targets already added up, three numbers a vertex. Give a new `version` after each change. */
export interface Shape3D {
  positions: Float32Array;
  normals: Float32Array;
  version: number;
}
/** Bones are read from a texture, so the limit is ours, not the count of shader uniforms. */
export const MAX_BONES = 256;
export function checkSkin(s: Skin3D, n: number) {
  if (!s.palette.length || s.palette.length > MAX_BONES || s.joints.length !== 4 * n || s.weights.length !== 4 * n)
    throw new RangeError('Invalid skin size');
  if (s.shape && (s.shape.positions.length !== 3 * n || s.shape.normals.length !== 3 * n)) throw new RangeError('Invalid shape size');
  for (let i = 0; i < 4 * n; i += 4) {
    let sum = 0;
    for (let j = i; j < i + 4; j++) {
      if (s.joints[j] >= s.palette.length || s.weights[j] < 0) throw new RangeError('Invalid skin influence');
      sum += s.weights[j];
    }
    if (!(Math.abs(sum - 1) < 0.001)) throw new RangeError('Skin weights must sum to 1');
  }
}
/** Resources are owned by one dedicated WebGL context. */
export class Pool {
  private cleanup: (() => void)[] = [];
  constructor(readonly gl: GL) {}
  release() {
    for (const f of this.cleanup.splice(0).reverse()) f();
  }
  keep<T>(resource: T | null, dispose: (r: T) => void): T {
    if (!resource) throw Error('WebGL resource allocation failed');
    this.cleanup.push(() => dispose(resource));
    return resource;
  }
  program(fragment: string, vertexSource = vertex) {
    const g = this.gl,
      p = this.keep(g.createProgram(), (v) => g.deleteProgram(v));
    for (const [type, src] of [
      [g.VERTEX_SHADER, vertexSource],
      [g.FRAGMENT_SHADER, fragment],
    ] as const) {
      const sh = g.createShader(type);
      if (!sh) throw Error('Shader allocation failed');
      g.shaderSource(sh, src);
      g.compileShader(sh);
      g.attachShader(p, sh);
      g.deleteShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(sh) || 'Shader compilation failed');
    }
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p) || 'Shader link failed');
    const locations = new Map<string, WebGLUniformLocation | null>();
    return {
      use: () => g.useProgram(p),
      u: (name: string) => {
        if (!locations.has(name)) locations.set(name, g.getUniformLocation(p, name));
        return locations.get(name)!;
      },
    };
  }
  texture() {
    return this.keep(this.gl.createTexture(), (x) => this.gl.deleteTexture(x));
  }
  /** Bone palette: four texels a matrix, one row a bone, on texture unit 4. */
  matrices(rows: number) {
    const g = this.gl,
      tex = this.texture();
    g.activeTexture(g.TEXTURE4);
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, 4, rows);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    g.activeTexture(g.TEXTURE0);
    return {
      upload(data: Float32Array, used: number) {
        g.activeTexture(g.TEXTURE4);
        g.bindTexture(g.TEXTURE_2D, tex);
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 4, used, g.RGBA, g.FLOAT, data);
        g.activeTexture(g.TEXTURE0);
      },
    };
  }
  depthTarget(size: number, cube: boolean) {
    const g = this.gl,
      target = cube ? g.TEXTURE_CUBE_MAP : g.TEXTURE_2D;
    if (
      !Number.isInteger(size) ||
      size < 1 ||
      size > g.getParameter(cube ? g.MAX_CUBE_MAP_TEXTURE_SIZE : g.MAX_TEXTURE_SIZE)
    )
      throw new RangeError('Unsupported shadow resolution');
    const tex = this.texture();
    g.bindTexture(target, tex);
    g.texStorage2D(target, 1, g.DEPTH_COMPONENT24, size, size);
    g.texParameteri(target, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
    g.texParameteri(target, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
    for (const key of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(target, key, g.LINEAR);
    for (const key of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
      g.texParameteri(target, key, g.CLAMP_TO_EDGE);
    const fbos = Array.from({ length: cube ? 6 : 1 }, (_, i) => {
      const f = this.keep(g.createFramebuffer(), (r) => g.deleteFramebuffer(r));
      g.bindFramebuffer(g.FRAMEBUFFER, f);
      g.framebufferTexture2D(
        g.FRAMEBUFFER,
        g.DEPTH_ATTACHMENT,
        cube ? g.TEXTURE_CUBE_MAP_POSITIVE_X + i : target,
        tex,
        0,
      );
      g.drawBuffers([g.NONE]);
      g.readBuffer(g.NONE);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
        throw Error('Incomplete depth target');
      return f;
    });
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.bindTexture(target, null);
    return { size, tex, fbos };
  }
  atlas(font: string) {
    const g = this.gl,
      el = typeof document === 'undefined' ? new OffscreenCanvas(512, 192) : document.createElement('canvas');
    el.width = 512;
    el.height = 192;
    const c = el.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!c) throw Error('No 2D context for glyph atlas');
    c.fillStyle = 'black';
    c.fillRect(0, 0, 512, 192);
    c.fillStyle = 'white';
    c.font = 'bold 30px ' + font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 95; i++)
      c.fillText(String.fromCharCode(i + 32), 16 + 32 * (i % 16), 16 + 32 * Math.floor(i / 16), 29);
    const tex = this.texture();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(
      g.TEXTURE_2D,
      0,
      g.RGBA,
      512,
      192,
      0,
      g.RGBA,
      g.UNSIGNED_BYTE,
      c.getImageData(0, 0, 512, 192).data,
    );
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    return tex;
  }
  /** `data`: the numbers are not colors. */
  image(map: ModelTexture | null, data = false) {
    const g = this.gl,
      tex = this.texture(),
      img = map?.image;
    if (map && !img) throw Error('Decode material textures with prepareModel before upload');
    g.bindTexture(g.TEXTURE_2D, tex);
    if (img) {
      if (
        img.width > g.getParameter(g.MAX_TEXTURE_SIZE) ||
        img.height > g.getParameter(g.MAX_TEXTURE_SIZE) ||
        img.data.length !== img.width * img.height * 4
      )
        throw Error('Invalid albedo image');
      g.texImage2D(
        g.TEXTURE_2D,
        0,
        data ? g.RGBA8 : g.SRGB8_ALPHA8,
        img.width,
        img.height,
        0,
        g.RGBA,
        g.UNSIGNED_BYTE,
        img.data,
      );
    } else
      g.texImage2D(
        g.TEXTURE_2D,
        0,
        g.RGBA,
        1,
        1,
        0,
        g.RGBA,
        g.UNSIGNED_BYTE,
        new Uint8Array([255, 255, 255, 255]),
      );
    const wrap =
      map?.wrap === 'clamp' ? g.CLAMP_TO_EDGE : map?.wrap === 'mirror' ? g.MIRRORED_REPEAT : g.REPEAT;
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, wrap);
    g.generateMipmap(g.TEXTURE_2D);
    return tex;
  }
  mesh(input: Model3D, skin?: Skin3D) {
    const g = this.gl,
      n = input.positions.length / 3;
    if (
      !Number.isInteger(n) ||
      n < 3 ||
      !input.indices.length ||
      input.indices.length % 3 ||
      input.indices.some((i) => i >= n)
    )
      throw Error('Scene3D requires an indexed triangle mesh');
    if (skin) {
      checkSkin(skin, n);
      if (!input.normals) throw Error('Compute normals before assigning skin weights');
    }
    const m = input.normals ? input : withNormals(input);
    const count = m.positions.length / 3;
    if (
      !m.normals ||
      m.normals.length !== 3 * count ||
      (m.colors && m.colors.length !== 3 * count) ||
      (m.uvs && m.uvs.length !== 2 * count)
    )
      throw Error('Invalid mesh attributes');
    const vao = this.keep(g.createVertexArray(), (a) => g.deleteVertexArray(a));
    g.bindVertexArray(vao);
    const buffer = () => this.keep(g.createBuffer(), (b) => g.deleteBuffer(b));
    function attribute(index: number, width: number, values: Float32Array) {
      g.bindBuffer(g.ARRAY_BUFFER, buffer());
      g.bufferData(g.ARRAY_BUFFER, values, g.STATIC_DRAW);
      g.enableVertexAttribArray(index);
      g.vertexAttribPointer(index, width, g.FLOAT, false, 0, 0);
    }
    attribute(0, 3, m.positions);
    attribute(1, 3, m.normals);
    attribute(2, 3, m.colors ?? new Float32Array(count * 3).fill(1));
    attribute(3, 2, m.uvs ?? new Float32Array(count * 2));
    if (skin) {
      attribute(8, 4, new Float32Array(skin.joints));
      attribute(9, 4, skin.weights);
    }
    // Without a shape both attributes stay off and read as zero.
    const shifts = skin?.shape ? [10, 11].map((index) => {
      const b = buffer();
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.enableVertexAttribArray(index);
      g.vertexAttribPointer(index, 3, g.FLOAT, false, 0, 0);
      return b;
    }) : [];
    let version = -1;
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, buffer());
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.indices, g.STATIC_DRAW);
    const instances = buffer();
    g.bindBuffer(g.ARRAY_BUFFER, instances);
    for (let j = 0; j < 4; j++) {
      g.enableVertexAttribArray(4 + j);
      g.vertexAttribPointer(4 + j, 4, g.FLOAT, false, 64, j * 16);
      g.vertexAttribDivisor(4 + j, 1);
    }
    g.bindVertexArray(null);
    const maps = new Map<ModelTexture | null, WebGLTexture>(), numbers: typeof maps = new Map();
    const load = (map: ModelTexture | null, data = false) => {
      const known = data ? numbers : maps;
      if (!known.has(map)) known.set(map, this.image(map, data));
      return known.get(map)!;
    };
    const runs = m.groups.map((group) => {
      const mat = m.materials[group.material];
      if (
        !mat ||
        group.start < 0 ||
        group.start % 3 ||
        group.count <= 0 ||
        group.count % 3 ||
        group.start + group.count > m.indices.length
      )
        throw Error('Invalid triangle group');
      const extra = [mat.relief && load(mat.relief.texture, true), mat.gloss && load(mat.gloss.texture, true), mat.glow && load(mat.glow.texture)];
      return { ...group, mat, tex: load(mat.texture), extra };
    });
    if (!runs.length) throw Error('Mesh has no triangle groups');
    let capacity = 0;
    return {
      vao,
      runs,
      reshape: (shape: Shape3D) => {
        if (shape.version === version) return;
        version = shape.version;
        [shape.positions, shape.normals].forEach((data, i) => {
          g.bindBuffer(g.ARRAY_BUFFER, shifts[i]);
          g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
        });
      },
      upload: (data: Float32Array, used: number) => {
        g.bindVertexArray(vao);
        g.bindBuffer(g.ARRAY_BUFFER, instances);
        if (capacity < used) {
          capacity = Math.max(used, capacity * 2);
          g.bufferData(g.ARRAY_BUFFER, capacity * 4, g.DYNAMIC_DRAW);
        }
        g.bufferSubData(g.ARRAY_BUFFER, 0, data, 0, used);
      },
    };
  }
}
