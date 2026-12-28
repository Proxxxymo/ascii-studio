// SVG for print. Every sign becomes an outline, so the file does not depend on fonts and stays sharp at any size.
const VK = 8, VW = 32 * VK, VH = 48 * VK;
/** Outlines of the filled area of a mask: marching squares with interpolated edges. */
function outline(alpha, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : alpha[y * w + x]), mid = 127.5;
  const next = new Map(), points = new Map(), row = (w + 2) * 2;
  // An edge is known by its upper left sample and its direction.
  const edge = (x, y, down) => {
    const key = ((y + 1) * row + (x + 1) * 2) + down;
    if (!points.has(key)) {
      const a = at(x, y), b = down ? at(x, y + 1) : at(x + 1, y), k = (mid - a) / (b - a);
      points.set(key, down ? [x + 0.5, y + 0.5 + k] : [x + 0.5 + k, y + 0.5]);
    }
    return key;
  };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const code = (at(x, y) > mid) | ((at(x + 1, y) > mid) << 1) | ((at(x + 1, y + 1) > mid) << 2) | ((at(x, y + 1) > mid) << 3);
    if (!code || code === 15) continue;
    const T = () => edge(x, y, 0), R = () => edge(x + 1, y, 1), B = () => edge(x, y + 1, 0), L = () => edge(x, y, 1);
    // The filled side stays on the right.
    const join = (a, b) => next.set(a(), b());
    if (code === 1) join(T, L); else if (code === 2) join(R, T); else if (code === 3) join(R, L);
    else if (code === 4) join(B, R); else if (code === 5) { join(T, R); join(B, L); } else if (code === 6) join(B, T);
    else if (code === 7) join(B, L); else if (code === 8) join(L, B); else if (code === 9) join(T, B);
    else if (code === 10) { join(L, T); join(R, B); } else if (code === 11) join(R, B); else if (code === 12) join(L, R);
    else if (code === 13) join(T, R); else join(L, T);
  }
  const loops = [];
  while (next.size) {
    const first = next.keys().next().value, loop = [];
    for (let k = first; next.has(k);) { loop.push(points.get(k)); const to = next.get(k); next.delete(k); k = to; }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}
/** Drops points that lie within `gap` of the line they stand on. */
function simplify(loop, gap) {
  const keep = new Uint8Array(loop.length + 1), pts = [...loop, loop[0]], far = pts.reduce((m, p, i) =>
    Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(pts[m][0] - pts[0][0], pts[m][1] - pts[0][1]) ? i : m, 0);
  keep[0] = keep[far] = keep[loop.length] = 1;
  const stack = [[0, far], [far, loop.length]];
  while (stack.length) {
    const [a, b] = stack.pop(), [x, y] = pts[a], dx = pts[b][0] - x, dy = pts[b][1] - y, len = Math.hypot(dx, dy) || 1;
    let best = gap, at = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - x) * dy - (pts[i][1] - y) * dx) / len;
      if (d > best) { best = d; at = i; }
    }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i] && i < loop.length);
}
function signPath(glyph) {
  const c = make(VW, VH), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.scale(VK, VK);
  const alpha = new Uint8Array(VW * VH), goal = glyph.cov * 16 * 96;
  const drawn = (grow) => {
    ctx.clearRect(0, 0, 32, 48);
    drawGlyph(ctx, { font: current.font, weight: glyph.weight, grow }, glyph.ch);
    const data = ctx.getImageData(0, 0, VW, VH).data;
    let ink = 0;
    for (let i = 0; i < alpha.length; i++) ink += alpha[i] = data[i * 4 + 3];
    return ink / 255 / VK / VK;
  };
  // Small text on the screen comes out about a tenth heavier than its outline. Match the ink.
  let grow = 0, ink = drawn(0);
  const slope = (drawn(0.4) - ink) / 0.4;
  if (slope > 0) for (let i = 0; i < 3; i++) { grow = Math.max(0, Math.min(3, grow + (goal - ink) / slope)); ink = drawn(grow); }
  return outline(alpha, VW, VH).map((loop) => 'M' + simplify(loop, 0.4).map(([x, y]) => +(x / VK).toFixed(2) + ' ' + +(y / VK).toFixed(2)).join('L') + 'Z').join('');
}
function readCells(tex, w, h) {
  const bytes = new Uint8Array(w * h * 4);
  g.bindFramebuffer(g.FRAMEBUFFER, tex.fbo);
  g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, bytes);
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  return bytes;
}
/** The picture on the screen as SVG. `edge` is the long side of its nominal size. */
function vectorPicture(edge = 2560) {
  draw();
  const { cells, small, grid: [cols, rows], glow } = print.last;
  const k = edge / Math.max(...mediaSize()), W = Math.round(mediaSize()[0] * k), H = Math.round(mediaSize()[1] * k);
  const used = new Set(), body = [];
  const layer = (tex, w, h, want) => {
    const px = readCells(tex, w, h), colors = new Map();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4, id = px[i + 3];
      if (!id || !want(x, y)) continue;
      used.add(id);
      // 64 steps per channel cannot be told apart and make the file smaller.
      const color = '#' + [0, 1, 2].map((n) => Math.min(255, Math.round((px[i + n] * (1 + 0.35 * glow)) / 4) * 4).toString(16).padStart(2, '0')).join('');
      if (!colors.has(color)) colors.set(color, []);
      colors.get(color).push(`<use href="#s${id}" x="${x * 32}" y="${y * 48}"/>`);
    }
    body.push(`<g transform="scale(${W / w / 32} ${H / h / 48})">`, ...[...colors].map(([c, list]) => `<g fill="${c}">${list.join('')}</g>`), '</g>');
    return px;
  };
  const px = layer(cells, cols, rows, () => true);
  // A cell without a sign and with a red mark is filled with four smaller ones.
  if (small) layer(small, cols * 2, rows * 2, (x, y) => { const i = ((rows - 1 - (y >> 1)) * cols + (x >> 1)) * 4; return !px[i + 3] && px[i] > 127; });
  const signs = [...used].sort((a, b) => a - b).map((id) => `<path id="s${id}" fill-rule="evenodd" d="${signPath(glyphList[id])}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${signs.join('')}</defs><rect width="100%" height="100%"/>\n${body.join('\n')}\n</svg>`;
}
$('svg').onclick = async () => {
  if (record || current.finish !== 3) return;
  $('msg').textContent = 'Собираю SVG…';
  await new Promise((ok) => setTimeout(ok, 30));
  try {
    const blob = new Blob([vectorPicture()], { type: 'image/svg+xml' });
    download(blob, stem() + '.svg');
    $('menu').close();
    notice('Готово, SVG ' + (blob.size / 1e6).toFixed(1) + ' МБ');
  } catch (e) {
    $('msg').textContent = 'SVG не получился. ' + e.message;
  }
};
