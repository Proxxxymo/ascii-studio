import {opticalAtlas} from './inks.js';
// Context-local WebGL resources, shared by Studio and the embeddable field.
function asciiDevice(g) {
const tex2=g.TEXTURE_2D,programs=[],textures=[],targets=[];
function program(src) {
  // The driver builds all programs at once when nobody asks for a result yet, so check on first use.
  const p = g.createProgram(), shaders = []; programs.push(p);
  for (const [kind, code] of [
    [
      g.VERTEX_SHADER,
      '#version 300 es\nout vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}',
    ],
    [g.FRAGMENT_SHADER, src],
  ]) {
    const shader = g.createShader(kind);
    g.shaderSource(shader, code);
    g.compileShader(shader);
    g.attachShader(p, shader);
    shaders.push(shader);
  }
  g.linkProgram(p);
  let ready = false;
  const check = () => {
    if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost())
      throw Error(shaders.map((s) => g.getShaderInfoLog(s)).join('') || g.getProgramInfoLog(p));
    for (const s of shaders) g.deleteShader(s);
    ready = true;
  };
  const loc = new Map();
  return (values, w, h, fbo = null) => {
    if (!ready) check();
    g.useProgram(p);
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.viewport(0, 0, w, h);
    for (const [k, v] of Object.entries(values)) {
      if (!loc.has(k)) loc.set(k, g.getUniformLocation(p, k));
      let l = loc.get(k);
      if (l===null) continue;
      if (typeof v === 'number') g.uniform1f(l, v);
      else if (Array.isArray(v)) g[v.length === 3 ? 'uniform3f' : 'uniform2f'](l, ...v);
      else {
        // Several textures share a unit, so the last one bound there may belong to another pass.
        v.bind?.();
        g.uniform1i(l, v.unit);
      }
    }
    g.activeTexture(g.TEXTURE0);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
}
function texture(unit, filter = g.LINEAR) {
  const tex = g.createTexture(),
    fbo = g.createFramebuffer();
  textures.push(tex); targets.push(fbo);
  let W, H;
  const bind = () => {
    g.activeTexture(g.TEXTURE0 + unit);
    g.bindTexture(tex2, tex);
  };
  bind();
  for (let key of [g.TEXTURE_MAG_FILTER, g.TEXTURE_MIN_FILTER]) g.texParameteri(tex2, key, filter);
  for (let key of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(tex2, key, g.CLAMP_TO_EDGE);
  g.bindFramebuffer(g.FRAMEBUFFER, fbo);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, tex2, tex, 0);
  return {
    unit,tex,bind,
    fbo,
    upload(img) {
      bind();
      g.texImage2D(tex2, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    },
    resize(w, h) {
      if (w === W && h === H) return;
      W = w;
      H = h;
      bind();
      g.texImage2D(tex2, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    },
  };
}

function dispose(){
  programs.forEach(x=>g.deleteProgram(x));textures.forEach(x=>g.deleteTexture(x));targets.forEach(x=>g.deleteFramebuffer(x));
  programs.length=textures.length=targets.length=0;
}
return {g,program,texture,dispose}
}
const glyphSets = {
  classic: " .,:;-'" + String.fromCharCode(96) + '_~^/!|+irltcvsxzuaon()?25ZAEkXyh4Kp%8&OBWM#HRN@$<>[]{}=*\\',
  type: ' .:-+=!1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ#@',
  signs: ' .:,-~+/\\|^<>[](){}`!*=#$%&@',
  binary: ' 01',
  // Even steps of ink with calm shapes: the ramp for type on black.
  ink: ' .:,-+!|/icrtvxuszae235AKXh%8HBNMW#@',
  custom: ' .:-=+*#%@',
};
const make=(width,height)=>typeof document==='undefined'?new OffscreenCanvas(width,height):Object.assign(document.createElement('canvas'),{width,height});
function glyphAtlas(g,letters,descriptors){ const tex2=g.TEXTURE_2D;let glyphs;
let lastFont = '';
const built = new Map();
function font(style,force) {
  const set = style.set === 'custom' ? style.symbols : glyphSets[style.set];
  const key = [style.font, set, style.weight, +!!style.tall, style.levels || 1].join(':');
  if (!force&&key === lastFont) return glyphs;
  let ready = built.get(key);
  if (!ready) {
    // Comparison alternates two styles on every frame, so keep the last few atlases.
    if (built.size > 3) built.delete(built.keys().next().value);
    built.set(key, (ready = rasterize(style, set)));
  }
  glyphs = ready.glyphs;
  letters.bind();
  g.texImage2D(tex2,0,g.RGBA,384,384,0,g.RGBA,g.UNSIGNED_BYTE,ready.masks);
  g.activeTexture(g.TEXTURE4);
  g.texImage2D(tex2, 0, g.RGBA, 5, 96, 0, g.RGBA, g.UNSIGNED_BYTE, ready.data);
  lastFont = key;return glyphs;
}
return font;
}
/** Draws one sign into a 32 by 48 tile. The vector export calls it with a scaled context. */
function drawGlyph(ctx, style, ch) {
  const face = (size) => (style.weight > 40 ? 'bold ' : '') + size + 'px "' + style.font + '",monospace';
  ctx.font = face(45);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ctx.strokeStyle = 'white';
  ctx.lineWidth = (style.weight <= 40 ? style.weight / 32 : (style.weight - 40) / 20) + (style.grow || 0);
  // Text leading leaves a third of every row black. In the tall layout capitals
  // fill the tile and letters with a tail move up instead of being cut.
  let y = 24;
  if (style.tall) {
    ctx.textBaseline = 'alphabetic';
    const cap = ctx.measureText('H').actualBoundingBoxAscent || 29;
    ctx.font = face(Math.round(45 * Math.min(1.5, 38 / cap)));
    y = 43 - (/[a-zA-Z0-9,;]/.test(ch) ? Math.max(0, 43 + ctx.measureText(ch).actualBoundingBoxDescent - 47) : 0);
  }
  ctx.fillText(ch, 16, y, 30);
  if (ctx.lineWidth > 0.1) ctx.strokeText(ch, 16, y, 30);
}
function rasterize(style, set) {
  const atlas = make(384, 384),
    ctx = atlas.getContext('2d', { willReadFrequently: true });
  const levels = style.levels || 1;
  const symbols = [...new Set(' ' + set)].slice(0, Math.floor(95 / levels) + 1);
  // One alphabet in several weights: words need the same letter for light and dark places.
  const inks = symbols.flatMap((ch) => levels < 2 || ch === ' ' ? [{ ch, weight: style.weight }]
    : [style.weight * 0.2, style.weight, Math.min(100, style.weight + 42)].slice(3 - levels).map((weight) => ({ ch, weight })));
  const glyphs = inks
    .map(({ ch, weight }) => {
      ctx.clearRect(0, 0, 32, 48);
      drawGlyph(ctx, { ...style, weight }, ch);
      const image = ctx.getImageData(0, 0, 32, 48),
        bins = new Float32Array(16);
      for (let y = 0; y < 48; y++)
        for (let x = 0; x < 32; x++)
          bins[(3 - Math.floor(y / 12)) * 4 + Math.floor(x / 8)] +=
            image.data[4 * (y * 32 + x) + 3] / (96 * 255);
      const cov = bins.reduce((a, b) => a + b) / 16;
      return { ch, weight, image, bins, cov };
    })
    .sort((a, b) => a.cov - b.cov);
  ctx.clearRect(0, 0, 384, 384);
  const data = new Uint8Array(96 * 5 * 4),
    max = Math.max(0.01, glyphs.at(-1).cov);
  glyphs.forEach(({ image, bins, cov }, i) => {

    for (let j = 0; j < 16; j++) data[i * 20 + j] = Math.round(255 * bins[j]);
    data[i * 20 + 16] = Math.round((255 * cov) / max);
  });
  return {glyphs, masks: opticalAtlas(glyphs), data};
}

export {asciiDevice,glyphAtlas,glyphSets,drawGlyph,make};
