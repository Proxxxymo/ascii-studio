// Reject small disconnected distractions while keeping similarly sized subjects.
function primaryRegions(mask) {
  const labels = new Int32Array(320 * 320),
    queue = new Int32Array(labels.length),
    sizes = [0];
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] || mask[4 * i] < 135) continue;
    const id = sizes.length;
    labels[i] = id;
    queue[0] = i;
    let count = 1;
    for (let k = 0; k < count; k++) {
      const j = queue[k];
      for (const p of [j - 320, j + 320, j - 1, j + 1]) {
        if (
          p < 0 ||
          p >= labels.length ||
          Math.abs((j % 320) - (p % 320)) > 1 ||
          labels[p] ||
          mask[4 * p] < 135
        )
          continue;
        labels[p] = id;
        queue[count++] = p;
      }
    }
    sizes.push(count);
  }
  const min = Math.max(...sizes) * 0.18;
  if (min < 8) return;
  // Keep the soft mask around each retained region, including fine edges.
  let end = 0;
  for (let i = 0; i < labels.length; i++) if (sizes[labels[i]] >= min) queue[end++] = i;
  const keep = new Uint8Array(labels.length);
  for (let d = 0, start = 0; d <= 6; d++) {
    const stop = end;
    for (; start < stop; start++) {
      const j = queue[start];
      keep[j] = 1;
      for (const p of [j - 320, j + 320, j - 1, j + 1]) {
        if (p < 0 || p >= labels.length || Math.abs((j % 320) - (p % 320)) > 1 || labels[p]) continue;
        labels[p] = -1;
        queue[end++] = p;
      }
    }
  }
  for (let i = 0; i < keep.length; i++) if (!keep[i]) mask.fill(0, 4 * i, 4 * i + 3);
}
let session, detector;
// YuNet predicts center offsets and log box sizes at three strides.
async function locate({ pixels, w, h }) {
  const n = 640 * 640,
    input = new Float32Array(3 * n),
    boxes = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) input[k * n + i] = pixels[4 * i + 2 - k];
  const out = await detector.run({
    [detector.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 640, 640]),
  });
  for (const step of [8, 16, 32]) {
    const cls = out['cls_' + step].data,
      obj = out['obj_' + step].data,
      rect = out['bbox_' + step].data;
    const side = 640 / step;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(Math.min(1, cls[i]) * Math.min(1, obj[i]));
      if (!(score > 0.64)) continue;
      const x = (((i % side) + rect[i * 4]) * step) / w,
        y = ((Math.floor(i / side) + rect[i * 4 + 1]) * step) / h;
      const width = (Math.exp(rect[i * 4 + 2]) * step) / w,
        height = (Math.exp(rect[i * 4 + 3]) * step) / h;
      if (x > 0 && x < 1 && y > 0 && y < 1) boxes.push({ x, y, width, height, score });
    }
  }
  const found = [];
  for (const a of boxes.sort((a, b) => b.score - a.score)) {
    if (!found.some((b) => Math.hypot((a.x - b.x) / b.width, (a.y - b.y) / b.height) < 0.45)) found.push(a);
    if (found.length === 12) break;
  }
  return found;
}
let pending = Promise.resolve();
self.onmessage = (e) => {
  pending = pending.then(() => segment(e));
};
async function segment(e) {
  const { id, image, wasm, weights } = e.data;
  try {
    if (!session) {
      const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': url };
      try {
        session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    let faces = [],
      warning = '';
    try {
      if (!detector && e.data.faceWeights)
        detector = await ort.InferenceSession.create(e.data.faceWeights, { executionProviders: ['wasm'] });
      faces = await locate(e.data.portrait);
    } catch (err) {
      warning = String(err);
    }
    const n = 320 * 320,
      data = new Float32Array(n * 3);
    const means = [0.485, 0.456, 0.406],
      stds = [0.229, 0.224, 0.225];
    let max = 1;
    for (let i = 0; i < image.length; i++) if (i % 4 !== 3) max = Math.max(max, image[i]);
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < n; i++) data[k * n + i] = (image[4 * i + k] / max - means[k]) / stds[k];
    const x = new ort.Tensor('float32', data, [1, 3, 320, 320]);
    const out = await session.run({ [session.inputNames[0]]: x });
    const a = out[session.outputNames[0]].data;
    let lo = 1,
      hi = 0;
    for (let v of a) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const mask = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      let v = (a[i] - lo) / Math.max(0.0001, hi - lo);
      mask[4 * i] = mask[4 * i + 1] = mask[4 * i + 2] = v * 255;
      mask[4 * i + 3] = 255;
    }
    primaryRegions(mask);
    self.postMessage({ id, mask, faces, warning }, [mask.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
}
