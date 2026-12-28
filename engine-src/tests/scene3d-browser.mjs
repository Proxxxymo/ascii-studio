import { chromium } from 'playwright';
import { build } from 'esbuild';
const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true });
try {
  const page = await b.newPage();
  const errors = [];
  page.on('pageerror', (m) => errors.push(String(m)));
  await page.addScriptTag({
    content: (
      await build({
        entryPoints: ['dist/scene3d.js'],
        bundle: true,
        format: 'iife',
        globalName: 'Ascii3D',
        write: false,
      })
    ).outputFiles[0].text,
  });
  console.log(
    await page.evaluate(async () => {
      const { Scene3D, shapeModel, transform3D, heightField, prepareModel } = Ascii3D;
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 320;
      const r = new Scene3D(canvas, { preserveDrawingBuffer: true }),
        g = r.gl;
      const assert = (ok, msg) => {
        if (!ok) throw Error(msg);
      };
      const style = { underpaint: 1 },
        ground = { id: 'floor', model: heightField(3, 3, 14, 14), style, castShadow: false };
      const box = { id: 'box', position: [0, 0.75, 0], model: shapeModel('cube'), scale: 0.75, style };
      const frame = {
        camera: { eye: [0, 10, 0], up: [0, 0, -1], target: [0, 0, 0], orthoHeight: 9 },
        ambient: [0.01, 0.01, 0.01],
        sun: { direction: [1, 1, 0] },
        nodes: [ground, box],
      };
      const read = () => {
        r.render(frame);
        const a = new Uint8Array(400 * 320 * 4);
        g.readPixels(0, 0, 400, 320, g.RGBA, g.UNSIGNED_BYTE, a);
        assert(!g.getError(), 'WebGL error');
        return a;
      };
      const diff = (a, b) => a.reduce((n, x, i) => n + Number(i % 4 === 0 && Math.abs(x - b[i]) > 12), 0);
      function shadow() {
        box.castShadow = true;
        const on = read();
        box.castShadow = false;
        const off = read();
        let n = 0,
          x = 0;
        for (let i = 0; i < on.length; i += 4)
          if (off[i] - on[i] > 30) {
            n++;
            x += (i / 4) % 400;
          }
        assert(n > 500, 'Shadow missing ' + n);
        return [n, Math.round(x / n)];
      }
      const sun = shadow();
      frame.sun.direction = [-1, 1, 0];
      const moved = shadow();
      assert(sun[1] < 170 && moved[1] > 230, 'Sun movement');
      frame.sun = { shadow: false, color: [0, 0, 0] };
      const light = { position: [3, 4, 0], range: 10, color: [10, 10, 10], shadow: true };
      frame.points = [light];
      const point = shadow();
      light.position[0] = -3;
      const movedPoint = shadow();
      assert(point[1] < 170 && movedPoint[1] > 230, 'Cube map movement');
      box.position[0] = 1;
      assert(shadow()[1] > movedPoint[1] + 20, 'Object shadow movement');
      const original = read();
      frame.nodes.reverse();
      assert(diff(original, read()) === 0, 'Depth order');
      box.style = { underpaint: 0.08, cells: [7, 7], charset: '@' };
      const glyph = read();
      box.style.charset = '.';
      assert(diff(glyph, read()) > 100, 'Glyph atlas');
      box.materials = { 0: { charset: '@' } };
      assert(diff(glyph, read()) === 0, 'Style of one material');
      delete box.materials;
      const count = box.model.positions.length / 3,
        weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) weights[i * 4] = 1;
      box.skin = { palette: [transform3D()], weights, joints: new Uint16Array(count * 4) };
      const bind = read();
      box.skin.palette[0] = transform3D({ position: [3, 0, 0] });
      assert(diff(bind, read()) > 500, 'Bone motion');
      const near = read();
      box.skin.palette = Array.from({ length: 200 }, (_, i) => transform3D({ position: [i === 199 ? 3 : -3, 0, 0] }));
      box.skin.joints.fill(199);
      assert(diff(near, read()) === 0, 'Two hundred bones');
      delete box.skin;
      box.wind = { amount: 1, speed: 2 };
      frame.time = 1;
      const a = read();
      frame.time = 2;
      assert(diff(a, read()) > 100, 'Wind motion');
      delete box.wind;
      box.instances = [{}, { position: [-4, 0, 0] }, { position: [500, 0, 0] }];
      const stats = r.render(frame);
      assert(stats.visible === 3 && stats.drawCalls === 2, 'Culling and batching');
      const tex = new OffscreenCanvas(2, 2);
      tex.getContext('2d');
      ground.model.materials[0].texture = {
        bytes: new Uint8Array(await (await tex.convertToBlob()).arrayBuffer()),
        wrap: 'repeat',
      };
      box.staticInstances = true;
      const base = read();
      frame.bloom = 2;
      assert(diff(base, read()) > 300, 'Bloom on framebuffer');
      box.instances = [{ position: [-2, 0, 0] }];
      const relocated = read();
      box.position[0] += 2;
      assert(diff(relocated, read()) > 100, 'Cached parent moved');
      const before = read();
      ground.model = await prepareModel(ground.model);
      assert(diff(before, read()) > 10000, 'Alpha texture');
      // At oblique angles and far from the camera, empty glyphs must stay black.
      const sheet = new ImageData(512, 192);
      const empty = () => read().every((v,i)=>i%4===3||v===0);
      frame.background=[0,0,0];
      frame.bloom=0;
      frame.nodes=[box];
      box.position=[0,.75,0];
      box.instances=[{}];
      box.style={strictGlyphs:true, glyphLock:1, charset:'W', mapping:'uv', cells:[600,400]};
      frame.ambient=[1,1,1];
      assert(!empty(),'Expected visible UV ink');
      box.style.inkGain=0;
      assert(empty(),'Ink gain must not introduce a fill');
      box.style.inkGain=2.2;
      frame.bloom=1.2;
      frame.bloomThreshold=.055;
      assert(!empty(),'Expected visible UV ink with glow');
      frame.sky={moonDirection:[0,.12,-1],stars:1,clouds:.42};
      frame.nodes=[];
      assert(!empty(),'Expected visible sky ink');
      r.setGlyphAtlas(sheet);
      assert(empty(),'Leaked pixels under sky with blank atlas');
      frame.nodes=[box];
      assert(empty(),'Leaked fill under empty UV ink');
      box.style.mapping='local';
      assert(empty(),'Leaked fill under empty local ink');
      const ext = g.getExtension('WEBGL_lose_context');
      if (ext) {
        const event = (name) =>
          new Promise((resolve) => canvas.addEventListener(name, resolve, { once: true }));
        const lost = event('webglcontextlost');
        ext.loseContext();
        await lost;
        assert(g.getError() === g.CONTEXT_LOST_WEBGL, 'Expected context loss');
        const back = event('webglcontextrestored');
        await new Promise((resolve) => setTimeout(resolve, 80));
        ext.restoreContext();
        await back;
        assert(empty(),'Lost custom atlas on restore');
      }
      const info = g.getExtension('WEBGL_debug_renderer_info'),
        gpu = info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable';
      r.destroy();
      let rejected = false;
      try {
        r.render(frame);
      } catch {
        rejected = true;
      }
      assert(rejected, 'Disposal');
      return { gpu, sun, moved, point, movedPoint, stats, contextRestored: !!ext };
    }),
  );
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await b.close();
}
