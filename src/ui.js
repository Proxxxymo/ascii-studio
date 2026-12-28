// What a person does to a picture: picks a look, undoes, zooms, frames. Loaded before studio.js,
// so nothing here may read its variables until a function is called.

// Tone belongs to one picture. The look, the letters and the detail carry over to the next file.
const TONE = ['exposure', 'contrast', 'shadows', 'highlight', 'local', 'saturation', 'cut'];
const LETTERS = ['font', 'set', 'symbols', 'phrase', 'spacing', 'invert'];
const REGION = ['fine', 'portrait', 'features', 'background', 'softness', 'feather', 'threshold'];
const PLACE = ['projection', 'place', 'weather', 'flight', 'fog', 'torch', 'travel', 'metal', 'lockInk', 'orbit', 'wind', 'water', 'beacon'];
const pick = (from, keys) => Object.fromEntries(keys.map((k) => [k, from[k]]));

const LOOKS = {
  media: [
    { name: 'Знаки', hint: 'Цветные знаки на черном', own: { finish: 3 } },
    { name: 'Легенда', hint: 'Крупные знаки, светлые грани и глубокий черный', own: { finish: 4 } },
    { name: 'Крупные знаки', hint: 'Каждую букву можно прочесть', own: { finish: 3, detail: 44 } },
    { name: 'Белые', hint: 'Одноцветный вид', own: { finish: 3, palette: 1 } },
    { name: 'Янтарь', hint: 'Как на старом мониторе', own: { finish: 3, palette: 4 } },
    { name: 'Ночь', hint: 'Холодные тени и теплые огни', own: { finish: 2 } },
    { name: 'Фактура', hint: 'Мелкие штрихи, ближе к исходнику', own: { finish: 1 } },
  ],
  scene: [
    { name: 'Фактура', hint: 'Штрихи следуют за формой', own: { finish: 1, mode: 1 } },
    { name: 'Ночь', hint: 'Холодные тени и теплые огни', own: { finish: 2, mode: 1 } },
    { name: 'Легенда', hint: 'Крупные знаки, светлые грани и глубокий черный', own: { finish: 4, mode: 1 } },
    { name: 'Без свечения', hint: 'Только знаки', own: { finish: 1, mode: 0 } },
    { name: 'Плотный', hint: 'Мелкие знаки и мягкий свет', own: { finish: 1, mode: 2 } },
    { name: 'Белые', hint: 'Одноцветный вид', own: { finish: 1, mode: 1, palette: 1 } },
    { name: 'Классика', hint: 'Рендер прежней версии 5.1', own: { finish: 0, mode: 1 } },
  ],
};
const looks = () => LOOKS[media ? 'media' : 'scene'];
function activeLook() {
  return looks().find(({ own }) =>
    own.finish === current.finish && (own.palette ?? 0) === current.palette &&
    (media ? own.finish !== 3 || !!own.palette || !!own.detail === current.detail < 64 : own.mode === current.mode));
}
function lookStyle(look) {
  const { own, saved } = look;
  const base = defaults(own.mode ?? 1, own.finish);
  const style = {
    ...base, ...pick(current, LETTERS),
    ...(media ? pick(current, ['focus', ...REGION]) : pick(current, PLACE)), ...own,
  };
  // Every picture has its own measure. A saved look keeps how far the person moved from it.
  if (saved?.tone) for (const [k, by] of Object.entries(saved.tone)) style[k] = Math.max(0, Math.min(100, base[k] + by));
  return lettersFor(style);
}
// Words need one regular grid, only the drawing on black has it.
const lettersFor = (style) => (style.set === 'words' && style.finish !== 3 ? { ...style, set: 'classic' } : style);
const lookButton = (look) => {
    const b = document.createElement('button'), c = make(300, 214);
    b.title = look.hint;
    b.append(c, look.name);
    b.onclick = () => choose(lookStyle(look));
    return b;
};
function buildLooks() {
  $('looks').replaceChildren(...looks().map(lookButton));
  buildMine();
}
// ---- Looks saved by the person -----------------------------------------------------------------
const MINE = 'asciify-studio-looks';
let mine = [];
try { mine = JSON.parse(localStorage.getItem(MINE)).filter((m) => m.name && m.own && (m.group === 'media' || m.group === 'scene')); } catch { /* Nothing saved yet. */ }
const myLooks = () => mine.filter((m) => m.group === (media ? 'media' : 'scene')).map((saved) => ({ name: saved.name, hint: saved.name, own: saved.own, saved }));
const isMine = (look) => {
  const { focus, ...style } = lookStyle(look);
  return Object.entries(style).every(([k, v]) => REGION.includes(k) || current[k] === v);
};
function keepMine() {
  try { localStorage.setItem(MINE, JSON.stringify(mine)); return true; } catch { notice('Браузер не дает сохранить стиль. Сохраните его в файл'); return false; }
}
function buildMine() {
  $('mine').replaceChildren(...myLooks().map((look) => {
    const tile = document.createElement('div'), b = lookButton(look), name = document.createElement('input'), x = document.createElement('button');
    b.lastChild.remove();
    b.setAttribute('aria-label', look.name);
    name.value = look.name;
    name.maxLength = 32;
    name.setAttribute('aria-label', 'Название стиля');
    name.onchange = () => { look.saved.name = name.value = name.value.trim() || look.name; b.setAttribute('aria-label', name.value); b.title = name.value; keepMine(); };
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
    x.className = 'icon';
    x.innerHTML = icon('close');
    x.title = 'Удалить стиль';
    x.setAttribute('aria-label', 'Удалить стиль ' + look.name);
    x.onclick = () => {
      const at = mine.indexOf(look.saved);
      mine.splice(at, 1);
      keepMine();
      buildMine();
      previews();
      sync();
      notice('Стиль «' + look.saved.name + '» удален', 'Вернуть', () => { mine.splice(at, 0, look.saved); keepMine(); buildMine(); previews(); sync(); });
    };
    tile.append(b, name, x);
    return tile;
  }));
  $('mineHint').hidden = !!$('mine').children.length;
}
$('keepLook').onclick = () => {
  if (mine.length >= 40) return notice('Уже 40 стилей. Удалите лишние');
  const base = defaults(), group = media ? 'media' : 'scene';
  let n = 1;
  while (mine.some((m) => m.name === 'Мой стиль ' + n)) n++;
  const own = Object.fromEntries(Object.entries(current).filter(([k]) => k !== 'focus' && !REGION.includes(k) && !(media && TONE.includes(k))));
  mine.push({ name: 'Мой стиль ' + n, group, own, ...(media && { tone: Object.fromEntries(TONE.map((k) => [k, current[k] - base[k]])) }) });
  if (!keepMine()) { mine.pop(); return; }
  buildMine();
  previews();
  sync();
  const field = $('mine').lastElementChild.querySelector('input');
  field.focus();
  field.select();
};
let previewTimer;
const previewsSoon = () => { clearTimeout(previewTimer); previewTimer = setTimeout(previews, 180); };
function previews() {
  clearTimeout(previewTimer);
  if (record || !$('looks').children.length || (media instanceof HTMLVideoElement && media.readyState < 2)) return;
  input(time, media, model, rot, kind === 'cosmos');
  const tiles = [...$('looks').querySelectorAll('canvas'), ...$('mine').querySelectorAll('canvas')];
  [...looks(), ...myLooks()].forEach((look, i) => {
    const type = look.own.finish === 3;
    render({ ...lookStyle(look), focus: 0, portrait: 0, density: type ? 58 : 30, detail: type ? (look.own.detail < 64 ? 22 : 62) : media ? 34 : 12 }, 'thumbnail');
    // The middle of the picture, large enough to read the signs.
    const h = Math.min(canvas.height * 0.7, canvas.width * 0.7 * 214 / 300), w = h * 300 / 214;
    const ctx = tiles[i].getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, 300, 214);
  });
  draw();
}

// ---- Undo and redo for every setting and for the frame -------------------------------------
let past = [], future = [], mark = '';
const cropOf = () => (media ? custom.crop : null);
const snapshot = () => JSON.stringify([current, cropOf(), live, trim]);
function historyButtons() {
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
}
function settle(clear) {
  if (clear) past = [], future = [];
  mark = snapshot();
  historyButtons();
}
function commit() {
  if (loading || record) return;
  const now = snapshot();
  if (now === mark) return;
  past.push(mark);
  if (past.length > 100) past.shift();
  future = [];
  mark = now;
  historyButtons();
}
async function travel(from, to) {
  if (!from.length || record || loading || focusBusy) return;
  to.push(mark);
  mark = from.pop();
  const [style, crop, motion, part] = JSON.parse(mark);
  if (JSON.stringify(crop) !== JSON.stringify(cropOf())) await applyCrop(crop);
  current = style;
  showOriginal(false);
  if (isPhoto()) { pause(); setLive(motion); }
  setTrim(part);
  sync();
  draw();
  mark = snapshot();
  historyButtons();
  remember();
}
$('undo').onclick = () => { commit(); return travel(past, future); };
$('redo').onclick = () => travel(future, past);

// ---- Zoom ------------------------------------------------------------------------------------
const view = { zoom: 1, x: 0, y: 0, width: 0 };
function fit() {
  const s = $('stage'), W = s.clientWidth, H = s.clientHeight;
  const w = Math.min(W, (H * canvas.width) / canvas.height) * view.zoom, h = (w * canvas.height) / canvas.width;
  const limit = (v, over) => Math.max(-Math.max(0, over / 2), Math.min(Math.max(0, over / 2), v));
  view.x = limit(view.x, w - W);
  view.y = limit(view.y, h - H);
  Object.assign($('box').style, { width: w + 'px', height: h + 'px', transform: `translate(calc(-50% + ${view.x}px),calc(-50% + ${view.y}px))` });
  if (isPhoto() && !record && Math.abs(view.width - w) > 0.01) displayFrame($('scaled'), w);
  view.width = w;
  $('zoomFit').textContent = Math.round((model ? rot.zoom : view.zoom) * 100) + ' %';
  $('zoomOut').disabled = !model && view.zoom <= 1;
  if (!maskTool && !manualFace) $('box').style.cursor = restCursor();
}
const restCursor = () => (comparison ? 'ew-resize' : model || view.zoom > 1 ? 'grab' : 'default');
function zoomBy(k, x = 0, y = 0) {
  if (record || !$('cropper').hidden) return;
  if (model) {
    rot.zoom = Math.max(0.2, Math.min(4, rot.zoom * k));
    fit();
    draw();
    return;
  }
  const z = Math.max(1, Math.min(10, view.zoom * k)), r = z / view.zoom;
  view.x = x - (x - view.x) * r;
  view.y = y - (y - view.y) * r;
  view.zoom = z;
  fit();
}
function zoomReset() {
  Object.assign(view, { zoom: 1, x: 0, y: 0 });
  if (model) rot.zoom = 1;
  fit();
  if (model) draw();
}
$('zoomIn').onclick = () => zoomBy(1.5);
$('zoomOut').onclick = () => zoomBy(1 / 1.5);
$('zoomFit').onclick = zoomReset;
$('stage').addEventListener('wheel', (e) => {
  if (!$('cropper').hidden) return;
  e.preventDefault();
  const r = $('stage').getBoundingClientRect();
  zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
}, { passive: false });

// Two fingers on a touch screen: zoom around the point between them and move along.
const fingers = new Map();
let pinch = null;
const pinchNow = () => {
  const [a, b] = [...fingers.values()], r = $('stage').getBoundingClientRect();
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2 };
};
$('stage').addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || !$('cropper').hidden) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) pinch = pinchNow();
  if (pinch) e.stopPropagation();
}, true);
$('stage').addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinch) return;
  e.stopPropagation();
  if (fingers.size !== 2) return;
  const now = pinchNow();
  if (!model) { view.x += now.x - pinch.x; view.y += now.y - pinch.y; }
  zoomBy(now.d / pinch.d, now.x, now.y);
  pinch = now;
}, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => {
  fingers.delete(e.pointerId);
  // The finger that stays must not start to drag.
  if (!fingers.size) pinch = null;
}, true);

// ---- Framing ---------------------------------------------------------------------------------
// custom.source is the whole file. A framed photo becomes a new image, a video is framed on the way to the GPU.
const mediaSize = () => {
  const c = media instanceof HTMLVideoElement && custom.crop;
  return [(media.videoWidth || media.naturalWidth) * (c ? c.w : 1), (media.videoHeight || media.naturalHeight) * (c ? c.h : 1)].map(Math.round);
};
const framed = make(1, 1);
const widest = g.getParameter(g.MAX_TEXTURE_SIZE);
function redraw(src, w, h, sx, sy, sw, sh, flip) {
  if (framed.width !== w || framed.height !== h) framed.width = w, framed.height = h;
  const ctx = framed.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(flip ? -1 : 1, 0, 0, 1, flip ? w : 0, 0);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return framed;
}
function picture(src) {
  if (src && isCamera() && custom.mirror) return redraw(src, src.videoWidth, src.videoHeight, 0, 0, src.videoWidth, src.videoHeight, true);
  // Phones cannot hold a photo from a large camera in one texture.
  if (src instanceof HTMLImageElement && Math.max(src.naturalWidth, src.naturalHeight) > widest) {
    const k = widest / Math.max(src.naturalWidth, src.naturalHeight), W = src.naturalWidth, H = src.naturalHeight;
    return redraw(src, Math.floor(W * k), Math.floor(H * k), 0, 0, W, H);
  }
  const c = src && kind === 'file' && media instanceof HTMLVideoElement && custom.crop;
  if (!c) return src;
  const W = src.videoWidth || src.width, H = src.videoHeight || src.height;
  const w = Math.max(2, Math.round(W * c.w)), h = Math.max(2, Math.round(H * c.h));
  return redraw(src, w, h, W * c.x, H * c.y, W * c.w, H * c.h);
}
async function applyCrop(rect) {
  const own = custom, at = time;
  if (!own?.source || loading || record) return;
  remember();
  loading = true;
  try {
    let next = own.source, url;
    if (rect && next instanceof HTMLImageElement) {
      const W = next.naturalWidth, H = next.naturalHeight, k = Math.min(1, 4096 / Math.max(W * rect.w, H * rect.h));
      const c = make(Math.max(2, Math.round(W * rect.w * k)), Math.max(2, Math.round(H * rect.h * k)));
      c.getContext('2d').drawImage(next, W * rect.x, H * rect.y, W * rect.w, H * rect.h, 0, 0, c.width, c.height);
      url = URL.createObjectURL(await new Promise((ok) => c.toBlob(ok)));
      next = new Image();
      next.src = url;
      await next.decode();
    }
    if (custom !== own || kind !== 'file') { if (url) URL.revokeObjectURL(url); return; }
    if (own.cropUrl) URL.revokeObjectURL(own.cropUrl);
    Object.assign(own, { media: next, crop: rect, cropUrl: url });
    measures.delete(next);
    keptKey = '';
    updateScene(true);
    if (duration) { time = at; if (!isPhoto()) media.currentTime = at; }
  } catch (e) {
    notice('Не удалось обрезать кадр. ' + e.message);
  } finally {
    loading = false;
  }
  if (media instanceof HTMLVideoElement) await tune(true);
}
let crop = null, cropRatio = 0;
function placeCrop() {
  const [W, H] = [$('cropImage').clientWidth, $('cropImage').clientHeight];
  Object.assign($('cropBox').style, { left: crop.x * W + 'px', top: crop.y * H + 'px', width: crop.w * W + 'px', height: crop.h * H + 'px' });
  const [sw, sh] = sourceSize();
  $('cropSize').textContent = Math.round(crop.w * sw) + ' × ' + Math.round(crop.h * sh);
  for (const b of $('ratios').children) b.setAttribute('aria-pressed', String(+b.value === cropRatio));
}
const sourceSize = () => [custom.source.videoWidth || custom.source.naturalWidth, custom.source.videoHeight || custom.source.naturalHeight];
function layoutCrop() {
  const [W, H] = sourceSize(), s = $('stage'), k = Math.min((s.clientWidth - 40) / W, (s.clientHeight - 40) / H);
  const el = $('cropImage'), w = Math.round(W * k), h = Math.round(H * k);
  Object.assign($('cropFrame').style, { width: w + 'px', height: h + 'px' });
  el.width = Math.min(W, Math.round(w * devicePixelRatio));
  el.height = Math.round((el.width * H) / W);
  el.getContext('2d').drawImage(custom.source, 0, 0, el.width, el.height);
  placeCrop();
}
function openCrop() {
  if (!media || record || loading || focusBusy) return;
  pause();
  showOriginal(false);
  compare(false);
  cropRatio = 0;
  crop = { ...(custom.crop || { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }) };
  $('cropper').hidden = $('cropBar').hidden = false;
  $('viewBar').hidden = true;
  document.body.classList.add('framing');
  layoutCrop();
  $('cropBox').focus({ preventScroll: true });
}
function closeCrop() {
  $('cropper').hidden = $('cropBar').hidden = true;
  $('viewBar').hidden = false;
  document.body.classList.remove('framing');
}
async function finishCrop(rect) {
  closeCrop();
  const whole = !rect || (rect.w > 0.995 && rect.h > 0.995);
  if (JSON.stringify(whole ? null : rect) === JSON.stringify(custom.crop)) return;
  // Opening the framed picture settles the history, so the step is recorded here.
  const before = mark;
  await applyCrop(whole ? null : rect);
  past.push(before);
  future = [];
  settle();
}
// Keep the rectangle inside the picture and, if asked, in proportion.
function shapeCrop(ax, ay, x, y) {
  const [W, H] = sourceSize(), k = cropRatio && (cropRatio * H) / W, min = 0.04;
  const roomX = x < ax ? ax : 1 - ax, roomY = y < ay ? ay : 1 - ay;
  let w = Math.max(min, Math.min(roomX, Math.abs(x - ax))), h = Math.max(min, Math.min(roomY, Math.abs(y - ay)));
  if (k) {
    w = Math.min(Math.max(w, h * k), roomX, roomY * k);
    h = w / k;
  }
  crop = { x: Math.max(0, x < ax ? ax - w : ax), y: Math.max(0, y < ay ? ay - h : ay), w, h };
  placeCrop();
}
const moveCrop = (dx, dy, from = crop) => {
  crop = { ...from, x: Math.max(0, Math.min(1 - from.w, from.x + dx)), y: Math.max(0, Math.min(1 - from.h, from.y + dy)) };
  placeCrop();
};
$('cropBox').onpointerdown = (e) => {
  e.preventDefault();
  $('cropBox').focus({ preventScroll: true });
  $('cropBox').setPointerCapture(e.pointerId);
  const r = $('cropFrame').getBoundingClientRect(), from = { ...crop }, corner = e.target.dataset.h;
  const X = e.clientX, Y = e.clientY;
  $('cropBox').onpointermove = (m) => {
    if (!corner) return moveCrop((m.clientX - X) / r.width, (m.clientY - Y) / r.height, from);
    const left = corner.includes('w'), top = corner.includes('n');
    const ax = left ? from.x + from.w : from.x, ay = top ? from.y + from.h : from.y;
    let x = (m.clientX - r.left) / r.width, y = (m.clientY - r.top) / r.height;
    shapeCrop(ax, ay, left ? Math.min(x, ax - 1e-6) : Math.max(x, ax), top ? Math.min(y, ay - 1e-6) : Math.max(y, ay));
  };
};
$('cropBox').onpointerup = $('cropBox').onpointercancel = () => ($('cropBox').onpointermove = null);
$('cropBox').onkeydown = (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!step) return;
  e.preventDefault();
  // Shift resizes from the lower right corner.
  if (e.shiftKey) shapeCrop(crop.x, crop.y, crop.x + crop.w + step[0] * 0.01, crop.y + crop.h + step[1] * 0.01);
  else moveCrop(step[0] * 0.01, step[1] * 0.01);
};
for (const b of $('ratios').children) b.onclick = () => {
  cropRatio = +b.value;
  if (cropRatio) {
    const [W, H] = sourceSize(), k = (cropRatio * H) / W, cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    const side = Math.sqrt(crop.w * crop.h * k), w = Math.min(1, k, side), h = w / k;
    crop = { x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)), w, h };
  }
  placeCrop();
};
$('crop').onclick = openCrop;
$('cropApply').onclick = () => finishCrop(crop);
$('cropWhole').onclick = () => finishCrop(null);
$('cropCancel').onclick = closeCrop;

// ---- Keyboard, clipboard ------------------------------------------------------------------------
document.addEventListener('keydown', (e) => {
  if ($('menu').open) return;
  const typing = e.target.matches?.('input:not([type=range]):not([type=checkbox]),textarea');
  if (!$('cropper').hidden) {
    if (e.code === 'Escape') closeCrop();
    else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') finishCrop(crop);
    else return;
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (typing) return;
    const redo = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey);
    const id = redo ? (maskTool ? 'redoMask' : 'redo') : { KeyZ: maskTool ? 'undoMask' : 'undo', KeyO: 'open', KeyS: 'export' }[e.code];
    if (!id) return;
    e.preventDefault();
    $(id).click();
    return;
  }
  if (typing || e.altKey) return;
  if (['Equal', 'NumpadAdd'].includes(e.code)) zoomBy(1.5);
  else if (['Minus', 'NumpadSubtract'].includes(e.code)) zoomBy(1 / 1.5);
  else if (['Digit0', 'Numpad0'].includes(e.code)) zoomReset();
  else if (e.code === 'Escape' && maskTool) { tool(''); overlay(false); }
});
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length && !$('menu').open) { e.preventDefault(); load(files); }
});
