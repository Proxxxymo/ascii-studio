const photoDefaults = {
  fine: true,
  focus: 0,
  density: 62,
  portrait: 78,
  features: 58,
  background: 36,
  softness: 37,
  local: 24,
  highlight: 70,
  boost: 10,
  feather: 18,
  threshold: 50,
};
const photoNames = {
  focus: 'Сила выделения',
  density: 'Плотность сетки',
  portrait: 'Четкость лица',
  features: 'Черты лица',
  background: 'Яркость фона',
  softness: 'Смягчить фон',
  local: 'Резкость форм',
  highlight: 'Яркие места',
  boost: 'Теплые и холодные',
  feather: 'Растушевка',
  threshold: 'Граница',
};
let faces = [],
  autoFaces = [],
  manualFace = false;
const faceTexture = texture(7),
  faceMap = make(1, 1);
faceTexture.upload(faceMap);
function faceRegions(list) {
  faces = list;
  inspected = 0;
  faceMap.width = maskLayer.width;
  faceMap.height = maskLayer.height;
  const ctx = faceMap.getContext('2d');
  for (const f of list) {
    ctx.save();
    ctx.translate(f.x * faceMap.width, f.y * faceMap.height);
    ctx.scale(f.width * faceMap.width, f.height * faceMap.height);
    const grad = ctx.createRadialGradient(0, 0, 0.33, 0, 0, 0.82);
    grad.addColorStop(0, 'white');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  faceTexture.upload(faceMap);
  $('faceCount').textContent = list.length ? 'Найдено лиц: ' + list.length : 'Лица не найдены';
}
let lastFocus = 78,
  maskWorker,
  photoId = 0,
  focusReady = false,
  focusBusy = false,
  maskTool = '',
  lastPoint,
  photoWidth = 0;
const maskLayer = make(1, 1),
  mc = maskLayer.getContext('2d', { willReadFrequently: true });
const focusTexture = texture(6);
focusTexture.upload(maskLayer);
let originalMask = null,
  undoStack = [],
  redoStack = [];
const isPhoto = () => media instanceof HTMLImageElement;
const photoStyle = (i) =>
  isPhoto()
    ? {
        ...styles[i],
        finish: 3,
        detail: 84,
        contrast: 48,
        glow: 42,
        base: [0, 0, 14][i],
        weight: 56,
        edges: 72,
        shadows: 66,
        cut: 1,
        saturation: 49,
        variety: 46,
      }
    : media instanceof HTMLVideoElement
    ? {...styles[i],detail:74,finish:3,density:52,boost:13,weight:56,base:[0,0,14][i],glow:50,shadows:59,cut:2,contrast:49}
    : styles[i];
function activity(text) {
  $('focusStatus').textContent = current.focus ? text : 'Сейчас одинаково обрабатывается весь кадр.';
  $('crop').disabled = $('animate').disabled = focusBusy;
  $('photoFocus').disabled = focusBusy;
  $('enhance').disabled = focusBusy;
  $('export').disabled = focusBusy;
  $('faceManual').disabled = $('faceAuto').disabled = focusBusy;
  for (let el of $('brushbar').querySelectorAll('button')) el.disabled = focusBusy;
  $('undoMask').disabled = focusBusy || !undoStack.length;
  $('redoMask').disabled = focusBusy || !redoStack.length;
}
function tool(mode) {
  manualFace = false;
  $('faceManual').textContent = 'Указать на фото';
  maskTool = mode;
  lastPoint = null;
  for (const id of ['addMask', 'subtractMask']) $(id).setAttribute('aria-pressed', String(mode === id));
  $('brushSize').hidden = !mode;
  $('box').style.cursor = mode ? 'crosshair' : restCursor();
  $('pointer').hidden = true;
}
function overlay(on) {
  $('maskView').hidden = !on;
  $('maskShow').setAttribute('aria-pressed', String(on));
  if (!on) return;
  const view = $('maskView'),
    ctx = view.getContext('2d');
  view.width = maskLayer.width;
  view.height = maskLayer.height;
  const pixels = mc.getImageData(0, 0, view.width, view.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = pixels.data[i];
    pixels.data[i] = 46;
    pixels.data[i + 1] = 255;
    pixels.data[i + 2] = 194;
    pixels.data[i + 3] = v * 0.46;
  }
  ctx.putImageData(pixels, 0, 0);
}
function applyMask() {
  focusTexture.upload(maskLayer);
  g.texParameteri(tex2, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.generateMipmap(tex2);
  focusReady = true;
  if (!$('maskView').hidden) overlay(true);
  activity('Выделение готово');
  draw();
}
function restoreMask() {
  mc.putImageData(originalMask, 0, 0);
  applyMask();
}
function saveMask() {
  undoStack.push(mc.getImageData(0, 0, maskLayer.width, maskLayer.height));
  if (undoStack.length > 12) undoStack.shift();
  redoStack = [];
}
function historyMask(a, b) {
  if (!a.length) return;
  b.push(mc.getImageData(0, 0, maskLayer.width, maskLayer.height));
  mc.putImageData(a.pop(), 0, 0);
  applyMask();
}
function segmentationDone(data) {
  if (data.id !== photoId || !isPhoto()) return;
  focusBusy = false;
  if (data.error) {
    maskWorker?.terminate();
    maskWorker = null;
    console.warn(data.error);
    mc.fillStyle = '#000';
    mc.fillRect(0, 0, maskLayer.width, maskLayer.height);
    originalMask = mc.getImageData(0, 0, maskLayer.width, maskLayer.height);
    $('faceCount').textContent = 'Укажите лицо вручную';
    activity('Автовыделение недоступно. Используйте кисть.');
    return;
  }
  if (data.warning) console.warn(data.warning);
  autoFaces = data.faces || [];
  faceRegions(autoFaces);
  if (data.warning) $('faceCount').textContent = 'Укажите лицо вручную';
  const small = make(320, 320);
  small.getContext('2d').putImageData(new ImageData(data.mask, 320), 0, 0);
  mc.drawImage(small, 0, 0, maskLayer.width, maskLayer.height);
  originalMask = mc.getImageData(0, 0, maskLayer.width, maskLayer.height);
  applyMask();
  previews();
}
function beginPhoto() {
  ++photoId;
  $('enhance').hidden = !media;
  $('reset').hidden = !!media;
  $('enhance').disabled=false;
  $('enhance').textContent='Подобрать заново';
  $('enhance').title=isPhoto()?'По всему исходному изображению':'Одни настройки для всего видео по выборке кадров';
  faces = [];
  autoFaces = [];
  manualFace = false;
  $('faceManual').textContent = 'Указать на фото';
  $('faceRadius').hidden = true;
  inspected = 0;
  $('faceCount').textContent = 'Поиск лиц…';
  focusBusy = false;
  focusReady = false;
  originalMask = null;
  undoStack = [];
  redoStack = [];
  tool('');
  overlay(false);
  $('photoPanel').hidden = !isPhoto();
  $('player').hidden = !duration;
  $('cameraBar').hidden = !isCamera();
  $('animate').hidden = !isPhoto();
  $('photoFocus').hidden = !isPhoto();
  $('crop').hidden = !media || isCamera();
  $('export').disabled = false;
  photoWidth = 0;
  if (!isPhoto()) return;
  const aspect = media.naturalWidth / media.naturalHeight;
  const scale = Math.min(1, 960 / Math.max(media.naturalWidth, media.naturalHeight));
  maskLayer.width = Math.max(1, Math.round(media.naturalWidth * scale));
  maskLayer.height = Math.max(1, Math.round(media.naturalHeight * scale));
  photoWidth = Math.max(
    1,
    Math.round(Math.min(1920, Math.max(1360, media.naturalWidth)) * Math.min(1, aspect / 0.9)),
  );
  $('photoPanel').open = false;
  activity('Весь кадр');
}
function startFocus() {
  const aspect = media.naturalWidth / media.naturalHeight;
  focusBusy = true;
  activity('Выделяю объект…');
  const temp = make(320, 320),
    ctx = temp.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(media, 0, 0, 320, 320);
  const data = { id: photoId, image: ctx.getImageData(0, 0, 320, 320).data };
  const w = Math.round(640 * Math.min(1, aspect)),
    h = Math.round(640 * Math.min(1, 1 / aspect));
  temp.width = temp.height = 640;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(media, 0, 0, w, h);
  data.portrait = { w, h, pixels: ctx.getImageData(0, 0, 640, 640).data };
  try {
    if (!maskWorker) {
      const bytes = (str) => Uint8Array.from(atob(str), (ch) => ch.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([segmentationCode], { type: 'application/javascript' }));
      maskWorker = new Worker(url);
      URL.revokeObjectURL(url);
      maskWorker.onmessage = (e) => segmentationDone(e.data);
      maskWorker.onerror = (e) => {
        maskWorker.terminate();
        maskWorker = null;
        segmentationDone({ id: photoId, error: e.message || 'worker' });
      };
      data.wasm = bytes(wasm64);
      data.weights = bytes(net64);
      data.faceWeights = bytes(face64);
    }
    maskWorker.postMessage(
      data,
      data.wasm
        ? [data.wasm.buffer, data.faceWeights.buffer, data.weights.buffer, data.image.buffer]
        : [data.image.buffer],
    );
  } catch (e) {
    segmentationDone({ id: photoId, error: e.message });
  }
}
function paintPhoto(e, start = false) {
  if (!maskTool || !isPhoto() || record || focusBusy) return;
  const r = $('box').getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  const size = (+$('brush').value * Math.min(r.width, r.height)) / 100;
  Object.assign($('pointer').style, {
    left: x + 'px',
    top: y + 'px',
    width: size + 'px',
    height: size + 'px',
  });
  $('pointer').hidden = false;
  if (start) {
    saveMask();
    lastPoint = null;
  }
  if (!start && !$('box').hasPointerCapture(e.pointerId)) return;
  const ratio = maskLayer.width / r.width;
  mc.lineWidth = ratio * size;
  mc.strokeStyle = maskTool === 'addMask' ? 'white' : 'black';
  mc.lineCap = 'round';
  mc.beginPath();
  mc.moveTo(...(lastPoint || [x * ratio + 0.01, y * ratio]));
  lastPoint = [x * ratio, y * ratio];
  mc.lineTo(...lastPoint);
  mc.stroke();
  applyMask();
}
let inspected = 0;
function detailView() {
  const el = $('facePreview'),
    f = current.focus && faces[inspected];
  el.hidden = !f;
  $('nextFace').hidden = faces.length < 2;
  if (!f) return;
  const side = Math.min(
    canvas.width,
    canvas.height,
    Math.max(f.width * canvas.width, f.height * canvas.height) * 1.65,
  );
  const left = Math.max(0, Math.min(canvas.width - side, f.x * canvas.width - side / 2));
  const top = Math.max(0, Math.min(canvas.height - side, f.y * canvas.height - side / 2));
  const ctx = el.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, left, top, side, side, 0, 0, el.width, el.height);
}
function addFaceAt(x, y) {
  const width = +$('faceSize').value / 100;
  faceRegions([{ x, y, width, height: (width * 1.25 * canvas.width) / canvas.height }]);
  $('faceCount').textContent = 'Ручной фокус';
  $('faceRadius').hidden = false;
  tool('');
  draw();
}
function setupPhoto() {
  $('faceManual').onclick = () => {
    if (manualFace) {
      tool('');
      return;
    }
    showOriginal(false);
    compare(false);
    manualFace = true;
    $('box').style.cursor = 'crosshair';
    $('faceManual').textContent = 'Отменить выбор';
  };
  $('faceAuto').onclick = () => {
    tool('');
    $('faceRadius').hidden = true;
    faceRegions(autoFaces);
    draw();
  };
  $('faceSize').oninput = () => {
    paint($('faceSize'));
    $('faceSizeVal').value = $('faceSize').value + '%';
    if (faces.length) addFaceAt(faces[0].x, faces[0].y);
  };
  $('box').addEventListener(
    'pointerdown',
    (e) => {
      if (!manualFace || record) return;
      e.stopImmediatePropagation();
      const r = $('box').getBoundingClientRect();
      addFaceAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    },
    true,
  );

  $('nextFace').onclick = () => {
    inspected = (inspected + 1) % faces.length;
    detailView();
  };
  $('box').addEventListener('pointerleave', () => ($('pointer').hidden = true));
  for (const id of ['addMask', 'subtractMask'])
    $(id).onclick = () => {
      if (maskTool === id) {
        tool('');
        overlay(false);
        return;
      }
      showOriginal(false);
      compare(false);
      tool(id);
      overlay(true);
    };
  $('brush').oninput = () => {
    paint($('brush'));
    $('brushVal').value = $('brush').value + '%';
  };
  $('brush').oninput();
  $('undoMask').onclick = () => historyMask(undoStack, redoStack);
  $('redoMask').onclick = () => historyMask(redoStack, undoStack);
  $('maskShow').onclick = () => overlay($('maskView').hidden);
  $('autoMask').onclick = () => {
    saveMask();
    restoreMask();
    tool('');
    overlay(false);
  };
  $('clearMask').onclick = () => {
    saveMask();
    mc.fillStyle = '#000';
    mc.fillRect(0, 0, maskLayer.width, maskLayer.height);
    applyMask();
    showOriginal(false);
    compare(false);
    tool('addMask');
    overlay(true);
  };
  $('photoReset').onclick = () => {
    Object.assign(current, pick(photoDefaults, REGION));
    sync();
    draw();
  };
  $('photoFocus').onclick = () => {
    showOriginal(false);
    compare(false);
    if (current.focus) {
      lastFocus = current.focus;
      current.focus = 0;
    } else {
      current.focus = lastFocus;
      $('photoPanel').open = true;
    }
    sync();
    draw();
    if (current.focus) $('photoPanel').scrollIntoView({ block: 'nearest' });
  };
}
// Tone of a picture or a clip, read once per file. Never use the displayed ASCII as input.
const measures = new WeakMap();
function measure(frames, video = false) {
  const size = frames.length>1?160:256, n=size*size*frames.length;
  const pixels = new Uint8ClampedArray(n*4), region = new Float32Array(n);
  frames.forEach((src, i) => {
    const ctx = make(size, size).getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, size, size);
    pixels.set(ctx.getImageData(0, 0, size, size).data, i * 4 * size * size);
  });
  let texture = 0, chroma = 0;
  for (let i = 0; i < n; i++) {
    const j = i * 4, r = pixels[j] / 255, g = pixels[j + 1] / 255, b = pixels[j + 2] / 255;
    const l = 0.26 * r + 0.61 * g + 0.13 * b;
    region[i] = l;
    chroma += Math.max(r, g, b) - Math.min(r, g, b);
    if (i % (size*size) >= size && i % size)
      texture += (Math.abs(l - region[i - 1]) + Math.abs(l - region[i - size])) * 0.5;
  }
  region.sort();
  const q = (p) => region[Math.floor((n - 1) * p)] || 0;
  return { mid: q(0.5), white: q(0.96), black: q(0.04), chroma: chroma / n, texture: texture / n, video, frames: frames.length };
}
// About 85 signs across an upright picture and 130 across a wide one, whatever the size of the file is.
function legendSize(mode) {
  const w = photoWidth || fullSize[0], video = media instanceof HTMLVideoElement;
  const signs = (fullSize[0] > fullSize[1] ? 130 : 85) * [0.8, 1, 1.25][mode] / (video ? [0.82, 1, 1.22] : [0.86, 1, 1.14])[mode];
  return Math.round(Math.max(0, Math.min(100, (signs / w - 0.028) / 0.0014)));
}
// The settings a file gets by itself. A clip has no measure until its frames are read.
function tunePhoto(mode, finish = 3) {
  if (isPhoto() && !measures.has(media)) measures.set(media, measure([media]));
  const s = { ...photoStyle(mode), finish, base: (finish === 3 ? [0, 0, 14] : finish === 4 ? [0, 20, 32] : [0, 12, 24])[mode] };
  if (finish === 4) Object.assign(s, LEGEND, { density: 30, highlight: 50, local: 20, boost: 13, stability: 80, detail: legendSize(mode) });
  const m = measures.get(media);
  if (!m) return s;
  const limit = (v, min, max) => Math.round(Math.max(min, Math.min(max, v)));
  const { mid, white, black, chroma, texture } = m;
  const clip = (v) => m.video ? { ...v, stability: 76, adaptive: 64, detail: limit(86 - (v.density - 46) * 0.65, 66, 89) } : v;
  // Signs on black: put the middle of the picture on thin signs and the light on dense
  // ones, whatever the exposure was. A night photo gets the range a day photo has.
  if (finish === 3) {
    const grid = 2 ** Math.max(0, Math.min(1.9, 1.45 * Math.log2(0.84 / Math.max(0.2, 0.55 * white + 0.45 * Math.min(1, mid * 1.75)))));
    return clip({
      ...s,
      exposure: limit(50 + 32 * Math.log2(grid), 46, 98),
      contrast: limit(50 + 16 * (0.66 - (white - black) * Math.min(1.4, grid)), 46, 60),
      shadows: limit(52 + 70 * (0.42 - mid), 50, 76),
      highlight: 50, saturation: limit(55 - 30 * chroma, 46, 55),
      local: limit(34 - 130 * texture, 14, 34),
      density: limit(54 + texture * 110, 56, 70),
      variety: 40, boost: 13, weight: 56, edges: 62, glow: 40,
    });
  }
  if (finish === 4) return { ...s,
    glow: 36,
    exposure: limit(52 + 32 * Math.log2(0.5 / Math.max(0.12, 0.45 * mid + 0.55 * white)), 34, 80),
    contrast: limit(58 + 15 * (0.62 - (white - black)), 52, 68),
    saturation: limit(74 - 40 * chroma, 58, 74) };
  return clip({
    ...s,
    exposure: limit(50 + 32 * Math.log2(0.56 / Math.max(0.09, 0.65 * mid + 0.35 * white)), 49, 62),
    contrast: limit(48 + 15 * (0.62 - (white - black)), 44, 57),
    shadows: limit(54 + 23 * (0.48 - mid) + 9 * (0.15 - black), 61, 73),
    highlight: limit(53 + 42 * (white - 0.65), 48, 70),
    saturation: limit(54 - 30 * chroma, 43, 53),
    local: limit(31 - 130 * texture, 14, 32),
    density: limit(44 + texture * 170 + Math.min(10, (media.naturalWidth||media.videoWidth) / 340), 46, 69),
    variety: limit(55 - 85 * texture, 40, 55),
    portrait: 72,
    boost: 13,
    weight: 56,
    edges: 65,
  });
}
// Sample from a separate decoder so analysis never seeks the user's player.
// A single grade is shared by all frames, including exports.
async function clipSamples(version) {
  const reader = openInput(custom.file);
  const frames=[];
  try {
    const track=await reader.getPrimaryVideoTrack();
    if(!track||!await track.canDecode())return frames;
    const origin=Math.max(0,await reader.getFirstTimestamp());
    const first=await track.getFirstTimestamp();
    const times=[.055,.23,.42,.6,.77,.94].map(t=>Math.max(first,origin+duration*t));
    const sink=new MB.CanvasSink(track,{width:custom.crop?640:256,poolSize:1});
    for await(const packet of sink.canvasesAtTimestamps(times)){
      if(photoId!==version)break;
      if(!packet)continue;
      const image=make(192,192);
      const c=image.getContext('2d');c.imageSmoothingQuality='high';
      c.drawImage(picture(packet.canvas),0,0,192,192);
      frames.push(image);
    }
    return frames;
  } finally {reader.dispose()}
}
// Automatic settings. On opening a file (auto) they become the starting point under the person's own
// choices, on request they replace every slider and keep the look.
async function tune(auto) {
  if (!media || focusBusy || record || (loading && !auto) || $('enhance').disabled) return;
  const id = photoId, before = JSON.stringify(current), base = defaults();
  if (media instanceof HTMLVideoElement && !measures.has(media)) {
    $('enhance').disabled = true;
    $('enhance').textContent = 'Анализ кадров…';
    let samples = [];
    try { if (!isCamera()) samples = await clipSamples(id); } catch { /* HTML video may support a codec absent from WebCodecs. */ }
    if (id !== photoId) return;
    $('enhance').disabled = false;
    $('enhance').textContent = 'Подобрать заново';
    if (!samples.length && media.readyState < 2) {
      if (!auto) notice('Дождитесь загрузки кадра');
      return;
    }
    measures.set(media, measure(samples.length ? samples : [picture(media)], true));
    if (record || $('menu').open || before !== JSON.stringify(current)) return;
  }
  surface.reset();
  if (auto) {
    const own = Object.fromEntries(Object.entries(current).filter(([k, v]) => v !== base[k]));
    current = { ...defaults(), ...own };
    sync();
    previews();
    settle();
    return;
  }
  compare(false);
  choose({ ...defaults(), ...pick(current, LETTERS), palette: current.palette, ...activeLook()?.own, mode: current.mode });
  commit();
  const { frames, video } = measures.get(media);
  notice((video && !isCamera() ? 'Подобрано по кадрам · ' + frames : 'Настройки подобраны') + ' · ' + gridSize.join(' × '));
}
$('enhance').onclick = () => {
  // The light in front of a camera changes.
  if (isCamera()) measures.delete(media);
  return tune(false);
};
