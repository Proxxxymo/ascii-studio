const paths = {
  folder: 'M2 5h8l2 3h10v12H2z',
  save: 'M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  undo: 'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3',
  redo: 'm16 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12h3',
  crop: 'M6 1v17h17M1 6h17v17',
  target: 'M12 12h.01M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M12 8a4 4 0 1 0 .1 0',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  play: 'M5 3l15 9-15 9z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  camera: 'M2 6h13v12H2zM15 10l7-4v12l-7-4',
  cast: 'M12 12h.01M8.5 15.5a5 5 0 0 1 0-7m7 0a5 5 0 0 1 0 7M5.5 18.5a9 9 0 0 1 0-13m13 0a9 9 0 0 1 0 13',
  live: 'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3',
  swap: 'M4 8h14l-4-4m6 12H6l4 4',
};
const icon = (k) =>
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="' +
  (['pause', 'play'].includes(k) ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
document.querySelectorAll('i[data-i]').forEach((el) => {
  el.ariaHidden = 'true';
  el.innerHTML = icon(el.dataset.i);
});
const extras = {
  ...photoDefaults,
  fog:42,torch:55,travel:50,projection:3,place:0,weather:0,flight:0,metal:43,lockInk:95,orbit:78,finish:1,structure:76,adaptive:65,relief:46,stability:66,night:83,wind:65,water:65,beacon:70,
  set: 'classic',
  symbols: ' .:-=+*#%@',
  phrase: 'ASCII STUDIO',
  weight: 53,
  spacing: 50,
  edges: 80,
  shadows: 55,
  saturation: 55,
  exposure: 50,
  variety: 45,
  cut: 5,
  invert: false,
};
const styles = [
  [50, 54, 51, 0],
  [64, 54, 69, 38],
  [95, 50, 58, 64],
].map(([detail, contrast, glow, base], mode) => ({
  ...extras,
  detail,
  contrast,
  glow,
  base,
  mode,
  font: 'Consolas',
  palette: 0,
}));
let current = { ...styles[1] },
  comparison = false,
  split = 0.5,
  model = null,
  media = null,
  custom = null,
  kind = 'cosmos',
  rot = { x: 0, y: 0, zoom: 1 },
  playing = false,
  time = 10.05,
  duration = 15,
  start = 0,
  record = null,
  ac,
  volumeNode,
  gridSize,
  toastTimer,
  loading = false;

const music = $('score'), coastAudio=$('coastAudio'),
  names = ['Реже', 'Обычно', 'Гуще'];
const audio = () => (isCamera() ? null : (kind === 'harbor'||kind==='astrolabe')?coastAudio:kind === 'cosmos' ? music : media instanceof HTMLVideoElement ? media : null);
function notice(s, action, run) {
  clearTimeout(toastTimer);
  $('notice').textContent = s;
  if (action) {
    const b = document.createElement('button');
    b.className = 'link';
    b.textContent = action;
    b.onclick = () => { $('notice').textContent = ''; run(); };
    $('notice').append(b);
  }
  toastTimer = setTimeout(() => ($('notice').textContent = ''), action ? 8000 : 4500);
}
function paint(el) {
  el.style.setProperty('--pct', ((el.value - el.min) * 100) / (el.max - el.min) + '%');
}
function format(t) {
  return [Math.floor(t / 60), Math.floor(t % 60)].map((x) => String(x).padStart(2, '0')).join(':');
}
const surfaceNames={fog:'Туман',torch:'Свет огней',travel:'Темп шага',metal:'Металл',lockInk:'Фиксация',orbit:'Ход света',structure:'Сила фактуры',adaptive:'Мелкие детали',relief:'Рельеф',stability:'Стабильность',night:'Лунный свет',wind:'Ветер',water:'Рябь',beacon:'Луч маяка'};
const settingNames = {
  ...surfaceNames,
  ...photoNames,
  detail: 'Размер знаков',
  contrast: 'Контраст',
  glow: 'Яркость знаков',
  base: 'Свечение',
  weight: 'Толщина',
  spacing: 'Интервал строк',
  edges: 'Штрихи по контуру',
  variety: 'Разнообразие',
  exposure: 'Яркость',
  shadows: 'Тени',
  saturation: 'Насыщенность',
  cut: 'Убрать слабые знаки',
};
const groups = {
  sliders: ['detail', 'exposure', 'contrast', 'saturation', 'base'],
  tuning: ['density', 'weight', 'spacing', 'edges', 'variety'],
  toneSliders: ['shadows', 'highlight', 'local', 'glow', 'cut', 'boost'],
  surfaceSliders: Object.keys(surfaceNames),
  photoSliders: ['focus', ...REGION.filter((k) => k !== 'fine')],
};
for (const [group, keys] of Object.entries(groups)) for (const k of keys) {
  $(group).insertAdjacentHTML('beforeend',
    `<label title="Двойной щелчок вернет значение стиля"><span>${settingNames[k]}</span><input id="${k}" type="range" min="0" max="100"><output id="${k}Val"></output></label>`);
  $(k).oninput = () => {
    current[k] = +$(k).value;
    sync();
    draw();
  };
  $(k).closest('label').ondblclick = () => {
    current[k] = lookStyle(activeLook() || { own: { finish: current.finish, mode: current.mode } })[k];
    sync();
    draw();
    commit();
  };
}
$('set').onchange = () => {
  current.set = $('set').value;
  if (current.set === 'words' && current.finish !== 3) Object.assign(current, { finish: 3, base: 0 });
  sync();
  draw();
  if (current.set === 'words') $('phrase').focus();
};
// Any alphabet, one line. Signs outside the basic plane have no fixed width.
const cleanPhrase = (s) => s.normalize('NFC').replace(/[^\p{L}\p{N}\p{P}\p{S} ]|[\u{10000}-\u{10ffff}]/gu, ' ').replace(/ +/g, ' ').slice(0, 200);
$('phrase').oninput = () => {
  current.phrase = cleanPhrase($('phrase').value).trim() || 'ASCII';
  draw();
};
$('fine').onchange = () => {
  current.fine = $('fine').checked;
  sync();
  draw();
};
$('symbols').oninput = () => {
  current.symbols =
    $('symbols')
      .value.replace(/[^ -~]/g, '')
      .trim() || '@';
  draw();
};
$('invert').onchange = () => {
  current.invert = $('invert').checked;
  draw();
};
function choose(next) {
  showOriginal(false);
  current = lettersFor({ ...next });
  sync();
  draw();
}
names.forEach((name, i) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    if (current.mode === i) {
      showOriginal(false);
      draw();
      return;
    }
    const preset = media?photoStyle(i):sceneStyle(i, current.finish);
    // A style changes ink and spacing, never the source grade.
    if (media) choose({ ...current, mode: i, base: (current.finish === 3 ? [0, 0, 14] : current.finish === 4 ? [0, 20, 32] : [0, 12, 24])[i] });
    else choose({ ...current, mode: i, detail: preset.detail, base: preset.base, glow: preset.glow });
  };
  $('presets').append(b);
});
[
  'linear-gradient(130deg,#08121c 15%,#cc3418 48%,#ffb241 74%,white)',
  'linear-gradient(135deg,#14191e,#fff)',
  'linear-gradient(135deg,#043a34,#57ffbf)',
  'linear-gradient(135deg,#0f3070,#88d9ff)',
  'linear-gradient(135deg,#9b200b,#ffca50)',
].forEach((bg, i) => {
  const b = document.createElement('button');
  b.style.background = bg;
  b.title = ['Исходные цвета', 'Монохром', 'Мята', 'Лед', 'Янтарь'][i];
  b.setAttribute('aria-label', b.title);
  b.onclick = () => {
    showOriginal(false);
    current.palette = i;
    sync();
    draw();
  };
  $('colors').append(b);
});
for(const button of $('finishes').children){
  button.onclick=()=>{
    choose({...current,finish:+button.value});
  };
}
for(const k of ['place','weather','flight'])$(k).onchange=()=>{choose({...current,[k]:+$(k).value});previews()};
$('projection').onchange=()=>{choose({...current,projection:+$('projection').value});previews()};
function sync() {
  for(const button of $('finishes').children)button.setAttribute('aria-pressed',String(+button.value===current.finish));
  const local=useLocal(current),stage=useStage(current);
  $('projection').closest('label').hidden=!model||!current.finish;
  $('projection').value=String(current.projection);
  $('projection').querySelector('[value="2"]').disabled=!model?.uvs;
  $('stagePanel').hidden=!stage;
  for(const k of ['place','weather','flight']){$(k).value=String(current[k]);$(k).closest('label').hidden=!stage||k!=='weather'&&!!model.world}
  for(const k of ['lockInk','orbit'])$(k).closest('label').hidden=!local;
  $('metal').closest('label').hidden=!local&&!stage;
  for(const k of ['structure','relief','adaptive','edges'])$(k).closest('label').hidden=local;
  $('finishes').querySelector('[value="3"]').hidden=!media;
  $('surfaceOptions').hidden=!current.finish||current.finish===3;
  $('night').closest('label').hidden=current.finish!==2;
  $('beacon').closest('label').hidden=kind!=='harbor';
  for(const k of ['water','wind'])$(k).closest('label').hidden=kind!=='harbor'&&!stage;
  if(model?.world){
    for(const k of ['wind','orbit'])$(k).closest('label').hidden=false;
    $('water').closest('label').hidden=true;
  }
  for(const k of ['fog','torch'])$(k).closest('label').hidden=!model?.world&&!stage;
  $('travel').closest('label').hidden=!model?.world;
  $('stability').closest('label').hidden=!(media instanceof HTMLVideoElement);

  $('photoFocus').lastElementChild.textContent = current.focus ? 'Снять выделение' : 'Выделить объект';
  $('photoFocus').setAttribute('aria-pressed', String(!!current.focus));
  if (isPhoto()) {
    if (!current.focus) {
      tool('');
      overlay(false);
      $('focusStatus').textContent = 'Сейчас одинаково обрабатывается весь кадр.';
    } else if (!focusBusy && !focusReady && !originalMask) startFocus();
    else if (focusReady) $('focusStatus').textContent = 'Выделение готово';
    $('regionTools').hidden = !current.focus;
    $('photoReset').hidden = !current.focus;
    for (const k of groups.photoSliders) $(k).closest('label').hidden = !current.focus;
  }
  // Shown only where they change the picture.
  $('density').closest('label').hidden = !media || current.finish === 3;
  const words = current.set === 'words';
  $('set').querySelector('[value=words]').hidden = !media;
  $('phrase').hidden = $('phraseHint').hidden = !words;
  if (document.activeElement !== $('phrase')) $('phrase').value = current.phrase;
  if (current.finish === 3) $('edges').closest('label').hidden = words;
  $('fine').checked = current.fine;
  $('fine').closest('label').hidden = !current.focus || current.finish !== 3;
  // The drawing on black has no use for these two.
  for (const k of ['features', 'softness']) if (isPhoto()) $(k).closest('label').hidden = !current.focus || current.finish === 3;
  // A photo moves only as signs on black.
  $('finishes').childNodes.forEach((b) => (b.disabled = !!live && b.value !== '3'));
  $('looks').childNodes.forEach((b, i) => { b.disabled = !!live && looks()[i].own.finish !== 3; b.title = b.disabled ? 'Живое фото работает в стилях из знаков на черном' : looks()[i].hint; });
  $('mine').childNodes.forEach((tile, i) => { const b = tile.firstChild; b.disabled = !!live && myLooks()[i].own.finish !== 3; b.setAttribute('aria-pressed', String(isMine(myLooks()[i]))); });
  for (const k of ['highlight', 'local']) $(k).closest('label').hidden = !media;
  $('boost').closest('label').hidden = !media || (current.finish !== 3 && !current.focus);
  $('looks').childNodes.forEach((b, i) => b.setAttribute('aria-pressed', String(looks()[i] === activeLook() && !myLooks().some(isMine))));
  for (const k of Object.keys(settingNames)) {
    $(k).value = current[k];
    // The size is shown in signs, draw() writes it.
    if (k !== 'detail') $(k + 'Val').value = current[k];
    paint($(k));
  }
  $('set').value = current.set;
  $('invert').checked = current.invert;
  $('symbols').hidden = current.set !== 'custom';
  $('symbols').value = current.symbols;
  $('font').value = current.font;
  for (const [id, index] of [
    ['colors', current.palette],
    ['presets', current.mode],
  ])
    Array.from($(id).children).forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === index));
    });
}
$('font').onchange = () => {
  current.font = $('font').value;
  draw();
};
$('reset').onclick = () => {
  rot = { x: 0, y: 0, zoom: 1 };
  choose(media?photoStyle(current.mode):sceneStyle(current.mode, current.finish));
};
// Downsample glyphs before CSS layout. A single bilinear pass skips fine strokes.
const reduction = [make(1, 1), make(1, 1)];
function displayFrame(target, width = $('box').clientWidth) {
  const still = isPhoto();
  if (target === $('scaled')) {
    target.hidden = !still;
    canvas.hidden = still;
    if (!still) return;
  }
  const w = still ? Math.max(1, Math.min(canvas.width, Math.round(width * devicePixelRatio))) : canvas.width;
  const h = Math.max(1, Math.round((w * canvas.height) / canvas.width));
  let src = canvas;
  function copy(dst, x, y) {
    if (dst.width !== x || dst.height !== y) {
      dst.width = x;
      dst.height = y;
    }
    const ctx = dst.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, x, y);
    src = dst;
  }
  for (let i = 0; src.width > w * 1.6; i++)
    copy(reduction[i % 2], Math.ceil(src.width / 2), Math.ceil(src.height / 2));
  copy(target, w, h);
}
new ResizeObserver(() => { fit(); if (!$('cropper').hidden) layoutCrop(); }).observe($('stage'));
// The picture on the screen may be drawn smaller on a weak computer. The grid of signs and the saved
// file always follow the full size.
let fullSize = [canvas.width, canvas.height], autoScale = 1, preview = 'auto';
const previewScale = () => (preview === 'full' ? 1 : preview === 'fast' ? 0.5 : autoScale);
function applyPreview() {
  if (record || tape) return;
  const [w, h] = fullSize.map((v) => Math.max(2, 2 * Math.round((v * previewScale()) / 2)));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; view.width = 0; surface.reset(); }
  $('before').width = w;
  $('before').height = h;
  $('size').textContent = fullSize.join(' × ') + ' точек' + (previewScale() < 1 ? ', просмотр ' + w + ' × ' + h : '');
}
function slower() {
  if (preview !== 'auto' || autoScale <= 0.4 || record || tape) return false;
  autoScale = autoScale > 0.8 ? 0.7 : 0.4;
  applyPreview();
  notice('Просмотр упрощен, чтобы картинка шла плавно. Файлы сохраняются в полном качестве');
  return true;
}
// Median time between frames. A hidden tab gives long gaps, they say nothing about the speed.
let gaps = [], lastTick = 0;
function pace() {
  const now = performance.now(), gap = now - lastTick;
  lastTick = now;
  if (gap < 400) gaps.push(gap);
  if (gaps.length < 30) return;
  const median = gaps.sort((a, b) => a - b)[15];
  gaps = [];
  if (median > 45) slower();
}
// One drawing with the time of the video card, for pictures that do not play.
function probe() {
  const px = new Uint8Array(4);
  const once = () => { const t = performance.now(); draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t; };
  // The first drawing also compiles the shaders.
  for (let i = 0; i < 2 && Math.min(once(), once()) > 90; i++) if (!slower()) break;
}
$('preview').onchange = () => { preview = kept.preview = $('preview').value; autoScale = 1; applyPreview(); draw(); if (preview === 'auto') probe(); remember(); };
function resize(w, h) {
  const top = Math.max(w, h), scale = isPhoto() ? Math.min(3, 2560 / top) : Math.min(isCamera() ? 2 : 1, 1920 / top);
  fullSize = [w, h].map((v) => Math.max(2, 2 * Math.round((v * scale) / 2)));
  applyPreview();
  Object.assign(view, { zoom: 1, x: 0, y: 0, width: 0 });
  fit();
}
// Replace the drawn signs on the canvas with the picture they were made from.
function drawPlain() {
  if (useLocal(current)) render({ ...current, projection: 0, finish: 0 }, 'compare');
  g.bindFramebuffer(g.READ_FRAMEBUFFER, frame.fbo);
  g.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, g.COLOR_BUFFER_BIT, g.NEAREST);
  g.bindFramebuffer(g.READ_FRAMEBUFFER, null);
}
function draw() {
  if (media instanceof HTMLVideoElement && media.readyState < 2) return;
  input(time, media, model, rot, kind === 'cosmos');
  if (comparison) {
    if (model && !useLocal(current)) render(current, 'compare');
    drawPlain();
    displayFrame($('before'));
  }
  gridSize = render(current);
  if (original && !record) drawPlain();
  displayFrame($('scaled'));
  if (isPhoto()) detailView();
  const [x, y] = gridSize;
  const near = current.finish === 3 && media && print.last?.small ? 2 : 1;
  $('detailVal').value = (near > 1 ? x + '-' + x * 2 : x) + ' в ряд';
  $('detail').ariaValueText = (near > 1 ? 'от ' + x + ' до ' + x * 2 : x) + ' знаков в ряд';
  $('grid').textContent = useLocal(current) && model.world ? model.stats.visible.toLocaleString('ru') + ' объектов' : 'до ' + x * near + ' × ' + y * near + ' знаков';
  $('seek').value = time;
  paint($('seek'));
  $('clock').textContent = format(time) + ' / ' + format(duration);
}
function compare(state) {
  tool('');
  overlay(false);
  clearTimeout(toastTimer);
  $('notice').textContent = '';
  comparison = state;
  $('before').hidden = $('split').hidden = $('tags').hidden = !state;
  viewButtons();
  placeSplit();
  $('box').style.cursor = restCursor();
  draw();
}
function placeSplit() {
  $('before').style.clipPath = 'inset(0 ' + (100 - split * 100) + '% 0 0)';
  $('split').style.left = split * 100 + '%';
}
function viewButtons() {
  for (const [id, on] of [['plain', !comparison && !original], ['compare', comparison], ['original', original]])
    $(id).setAttribute('aria-pressed', String(on));
}
$('plain').onclick = () => {
  showOriginal(false);
  compare(false);
};
$('compare').onclick = () => {
  showOriginal(false);
  compare(true);
};
$('box').onpointerdown = (e) => {
  if (record) return;
  $('box').setPointerCapture(e.pointerId);
  paintPhoto(e, true);
  // With zoom the divider is dragged by its line, the rest of the picture moves.
  const r = $('box').getBoundingClientRect();
  dragSplit = comparison && !maskTool && (view.zoom === 1 || Math.abs(e.clientX - r.left - split * r.width) < 28);
  if (dragSplit) moveSplit(e);
};
let dragSplit = false;
function moveSplit(e) {
  const r = $('box').getBoundingClientRect();
  split = Math.max(0.01, Math.min(0.99, (e.clientX - r.left) / r.width));
  placeSplit();
}
$('box').onpointermove = (e) => {
  if (maskTool) {
    paintPhoto(e);
    return;
  }
  if (!$('box').hasPointerCapture(e.pointerId) || record) return;
  if (dragSplit) {
    moveSplit(e);
  } else if (model) {
    rot.x += e.movementX * 0.01;
    rot.y += e.movementY * 0.01;
    draw();
  } else if (view.zoom > 1) {
    view.x += e.movementX;
    view.y += e.movementY;
    fit();
  }
};
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : $('workspace').requestFullscreen();
document.querySelector('aside').addEventListener('input', () => {
  if (original) {
    showOriginal(false);
    draw();
  }
});
function controls() {
  $('play').innerHTML = icon(playing ? 'pause' : 'play');
  $('play').ariaLabel = playing ? 'Пауза' : 'Пуск';
  $('play').disabled = $('seek').disabled = !duration;
  $('freeze').textContent = playing ? 'Стоп-кадр' : 'Продолжить';
  $('sound').disabled = $('volume').disabled = !audio();
  $('sound').innerHTML = icon(+$('volume').value ? 'sound' : 'mute');
  paint($('volume'));
}
function volume() {
  if (volumeNode) volumeNode.gain.value = +$('volume').value;
  controls();
}
$('volume').oninput = volume;
$('sound').onclick = () => {
  $('volume').value = +$('volume').value ? 0 : 0.75;
  volume();
};
let sources = new WeakSet();
function connect() {
  if (!ac) {
    ac = new AudioContext();

    volumeNode = ac.createGain();
    volumeNode.connect(ac.destination);
    volume();
  }
  ac.resume();
  const a = audio();
  if (a && !sources.has(a)) {
    const src = ac.createMediaElementSource(a);
    src.connect(volumeNode);

    sources.add(a);
  }
}
let tickId=0;
function pause() {
  cancelAnimationFrame(tickId);tickId=0;
  playing = false;
  audio()?.pause();
  if (isCamera()) media.pause();
  controls();
}
function play() {
  if (!(duration||isCamera())||record||playing) return;
  if (isCamera()) media.play().catch(() => {});
  else if (time >= outAt() - 0.01 || time < inAt() - 0.01) time = inAt();
  gaps = [];
  const a = audio();
  if (a) {
    connect();
    if (Math.abs(a.currentTime - time) > 0.04) a.currentTime = time;
    a.play().catch((e) => {
      if (e.name !== 'AbortError') {
        pause();
        notice(e.message);
        if (record) record.cancel = true;
      }
    });
  }
  start = performance.now() - time * 1000;
  playing = true;
  tickId=requestAnimationFrame(loop);
  controls();
}
$('play').onclick = () => (playing ? pause() : play());
$('seek').oninput = () => {
  surface.reset();
  time = +$('seek').value;
  start = performance.now() - time * 1000;
  if (audio()) audio().currentTime = time;
  draw();
};
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !$('menu').open && $('cropper').hidden && !$('player').hidden && !['INPUT', 'SELECT', 'BUTTON', 'SUMMARY'].includes(e.target.tagName)) {
    e.preventDefault();
    $('play').click();
  }
});
function loop() {
  // During a call the steps come from cast.js: a browser stops this loop when its window is covered.
  if (playing && !cast) advance();
  if(playing)tickId=requestAnimationFrame(loop);
}
function advance() {
  const a = audio();
  time = (performance.now() - start) / 1000;
  if (live) time %= duration;
  else if (!isCamera()) time = Math.min(outAt(), a ? a.currentTime : time);
  draw();
  pace();
  if (isCamera()) tapeFrame();
  else if (!live && (time >= outAt() || a?.ended)) pause();
}
let original = false;
function showOriginal(on) {
  original = on;
  viewButtons();
}
$('original').onclick = () => {
  showOriginal(true);
  compare(false);
};
// «Легенда»: large signs on black with the forms, the light and the materials of the lighthouse.
const LEGEND={contrast:60,glow:52,adaptive:78,structure:95,variety:59,relief:46,exposure:55,shadows:50,weight:54,saturation:64,cut:1};
function sceneStyle(mode,finish=1){
 if(finish===4)return {...styles[mode],...LEGEND,finish,detail:[28,36,48][mode],base:[0,34,46][mode],...(kind==='astrolabe'&&{orbit:100,wind:56})};
 if(kind==='harbor'||kind!=='cosmos'&&finish)return {...styles[mode],detail:[69,86,100][mode],contrast:54,glow:74,base:[0,48,57][mode],
   adaptive:78,structure:95,variety:59,exposure:55,shadows:54,weight:54,saturation:56,cut:1,...(kind==='astrolabe'&&{orbit:100,wind:56})};
 if(kind==='astrolabe')return {...styles[mode],orbit:100};
 if(kind==='cosmos')return {...styles[mode],finish:0};
 return {...styles[mode]};
}
// Settings live per scene, and per kind for own files, so that a series of photos keeps one look.
// Only what differs from the defaults is stored. A selection mask belongs to one photo and is not.
// The keys keep the first name of the program: saved styles and settings live under them.
const STORE = 'asciify-studio-6.2';
let kept = {}, keptKey = '', keptFile = '';
try { kept = { ...JSON.parse(localStorage.getItem(STORE)) }; } catch { /* Storage may be blocked. */ }
const defaults = (mode = current.mode, finish = current.finish) => (media ? tunePhoto(mode, finish) : sceneStyle(mode, finish));
function remember() {
  if (!keptKey) return;
  const base = defaults();
  const style = Object.fromEntries(Object.entries(current).filter(([k, v]) => k !== 'focus' && v !== base[k]));
  kept[keptKey] = { style: { ...style, finish: current.finish }, mode: current.mode, file: keptFile };
  kept.scene = kind === 'file' ? kept.scene : kind;
  try { localStorage.setItem(STORE, JSON.stringify(kept)); } catch { /* The session still remembers. */ }
}
function recall() {
  keptKey = isCamera() ? 'camera' : media instanceof HTMLVideoElement ? 'video' : media ? 'photo' : kind === 'file' ? 'model' : kind;
  keptFile = kind === 'file' ? custom.file.name + ' ' + (custom.camera?.id ?? custom.file.size) : '';
  try {
    const own = kept[keptKey];
    if (!own) return;
    const base = defaults(own.mode, own.style.finish), style = { ...own.style };
    if (media && own.file !== keptFile) for (const k of TONE) delete style[k];
    current = checkStyle({ ...base, ...style, mode: own.mode, focus: base.focus });
  } catch { delete kept[keptKey]; }
}
let keepTimer;
for (const type of ['input', 'change', 'click'])
  document.addEventListener(type, () => { clearTimeout(keepTimer); keepTimer = setTimeout(remember, 250); });
addEventListener('pagehide', remember);
function updateScene(framing) {
  remember();
  const leaving = isCamera() && $('scene').value !== 'file';
  closeCrop();
  showOriginal(false);
  pause();
  rot = { x: 0, y: 0, zoom: 1 };
  surface.reset();
  engine.invalidate();
  model = null;
  media = null;
  live = trim = null;
  gaps = [];
  time = 0;
  music.pause();
  kind = $('scene').value;
  duration = 15;
  if (kind === 'file') {
    model = custom.model;
    media = custom.media;
    if (media) {
      live = custom.live || null;
      duration = custom.camera ? 0 : media instanceof HTMLVideoElement ? custom.clipLength||media.duration : live?.seconds || 0;
      if (duration && !live) {
        time = Math.min(duration * 0.12, 1);
        media.currentTime = time;
      }
      if (live) time = duration * 0.6;
      resize(...mediaSize());
    }
  } else if (kind === 'harbor') {
    time=6.47;coastAudio.currentTime=time;
  } else if(kind==='astrolabe'){
    model=createObservatory(Ascii3D);
    time=1.58;coastAudio.currentTime=time;
  } else if (kind === 'cosmos') {
    time = 10.05;
    music.currentTime = time;
  } else model = Ascii3D.shapeModel(kind);
  const clips=model?.rig?.clips??[];clipIndex=0;
  $('clip').replaceChildren(...clips.map((c,i)=>new Option(c.name+' · '+c.duration.toFixed(1)+' с',i)));
  $('clipRow').hidden=!clips.length;
  if (!media) {
    const a = +$('aspect').value;
    resize(a > 1 ? 1920 : 1920 * a, a > 1 ? 1920 / a : 1920);
  }
  if (kind === 'file') trim = custom.trim || null;
  beginPhoto();
  current = media ? tunePhoto(1) : sceneStyle(1);
  recall();
  buildLooks();
  setLive(live);
  $('removeFile').hidden = !custom;
  $('removeFile').title = custom ? custom.camera ? 'Выключить камеру' : 'Закрыть ' + custom.file.name + '. Файл на диске останется' : '';
  $('invite').hidden = kind === 'file';
  $('surfaceOptions').open = !!model || kind === 'harbor';
  $('sceneOptions').hidden = !!media;
  $('scene').title = $('scene').selectedOptions[0].textContent;
  $('info').textContent = model?.world?'Вращайте камеру мышью, меняйте расстояние колесиком. Туман, огни и темп шага - в разделе «Материалы и свет».':model
    ? 'Вращайте сцену мышью, меняйте расстояние колесиком. Место, погода и движение камеры - вверху панели, свет, туман и вода - в разделе «Материалы и свет».'
    : media
      ? 'Пропорции исходного файла сохранены.'
      : kind==='harbor'?'Ветер, рябь и свет - в разделе «Материалы и свет».':'Для вертикального кадра выберите 9 ∶ 16.';
  $('seek').max = duration || 1;
  controls();
  compare(false);
  if (!framing) probe();
  previews();
  settle(!framing);
  // The camera does not stay on behind another picture.
  if (leaving) dropFile();
}
function dropFile(text) {
  if (!custom) return;
  const old = custom;
  if (kind === 'file') {
    $('scene').value = 'cosmos';
    updateScene();
    if (!custom) { if (text) notice(text); return; }
  }
  if (old.camera) stopCast();
  stopStream(old.camera);
  if (old.media instanceof HTMLVideoElement) {
    old.media.pause();
    old.media.onseeked = null;
    old.media.srcObject = null;
    old.media.removeAttribute('src');
    old.media.load();
  }
  if (old.url) URL.revokeObjectURL(old.url);
  if (old.cropUrl) URL.revokeObjectURL(old.cropUrl);
  custom = null;
  $('scene').querySelector('[value=file]')?.parentNode.remove();
  $('removeFile').hidden = true;
  $('removeFile').title = '';
  if (text) notice(text);
}
$('removeFile').onclick = () => {
  if (!custom || record || loading) return;
  dropFile(isCamera() ? 'Камера выключена' : 'Файл закрыт, на диске он остался');
};
$('clip').onchange = () => {clipIndex=+$('clip').value;previews()};
$('scene').onchange = () => updateScene();
for (const type of ['change', 'click']) document.addEventListener(type, commit);
$('aspect').onchange = () => {
  const a = +$('aspect').value;
  resize(a > 1 ? 1920 : 1920 * a, a > 1 ? 1920 / a : 1920);
  previews();
};
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('saveStyle').onclick = () =>
  download(new Blob([JSON.stringify(current)], { type: 'application/json' }), 'ascii-style.json');
function eventOnce(el, type) {
  return new Promise((ok, fail) => {
    const ctrl = new AbortController();
    el.addEventListener(
      type,
      () => {
        ctrl.abort();
        ok();
      },
      { signal: ctrl.signal },
    );
    el.addEventListener(
      'error',
      () => {
        ctrl.abort();
        fail(Error('Браузер не смог открыть файл'));
      },
      { signal: ctrl.signal },
    );
  });
}
function checkStyle(v) {
  if (
    typeof v.set !== 'string' ||
    (v.set !== 'words' && !Object.hasOwn(glyphSets, v.set)) ||
    typeof v.phrase !== 'string' || !v.phrase.trim() || cleanPhrase(v.phrase) !== v.phrase ||
    typeof v.fine !== 'boolean' ||
    typeof v.symbols !== 'string' ||
    !/^[ -~]{1,94}$/.test(v.symbols) ||
    !v.symbols.trim() ||
    typeof v.invert !== 'boolean'
  )
    throw Error('Проверьте набор символов');
  if (
    ![0,1,2,3,4].includes(v.finish) || ![0,1,2,3].includes(v.projection) ||
    ![0,1,2].includes(v.place) || ![0,1,2,3].includes(v.weather) || ![0,1,2,3,4].includes(v.flight) ||
    !styles[v.mode] ||
    !Number.isInteger(v.mode) ||
    !Array.from($('font').options).some((o) => o.value === v.font) ||
    !Number.isInteger(v.palette) ||
    v.palette < 0 ||
    v.palette > 4 ||
    Object.keys(settingNames).some((k) => !Number.isFinite(v[k]) || v[k] < 0 || v[k] > 100)
  )
    throw Error('Неверные настройки');
  return Object.fromEntries(Object.keys(styles[0]).map((k) => [k, v[k]]));
}
// The opened file or the camera takes the place of the previous one.
function adopt(next) {
  remember();
  keptKey = '';
  if (custom?.url) URL.revokeObjectURL(custom.url);
  if (custom?.cropUrl) URL.revokeObjectURL(custom.cropUrl);
  stopStream(custom?.camera);
  if (isCamera()) { pause(); media.srcObject = null; }
  custom = { ...next, source: next.media, crop: null };
  let option = $('scene').querySelector('[value=file]');
  if (!option) {
    option = new Option('', 'file');
    const group = document.createElement('optgroup');
    group.append(option);
    $('scene').prepend(group);
  }
  option.parentNode.label = next.camera ? 'Камера' : 'Ваш файл';
  option.textContent = next.file.name;
  $('scene').value = 'file';
  updateScene();
}
async function load(files) {
  if (!files.length || record || loading) return;
  if (tape) return notice('Сначала остановите запись');
  loading = true;
  pause();
  let url;
  try {
    const f = files.find((f) => /\.(glb|gltf|obj|stl|ply)$/i.test(f.name)) || files[0];
    let next = {};
    if (/\.json$/i.test(f.name)) {
      const v = { ...extras, finish: 0, ...JSON.parse(await f.text()) };
      choose(checkStyle(v));
      return;
    }
    if (f.type.startsWith('image/')) {
      url = URL.createObjectURL(f);
      const im = new Image();
      im.src = url;
      await im.decode();
      next.media = im;
    } else if (f.type.startsWith('video/')) {
      url = URL.createObjectURL(f);
      const el = document.createElement('video');
      el.playsInline = true;
      el.preload = 'auto';
      const ready = eventOnce(el, 'loadeddata');
      el.src = url;
      await ready;
      if (!Number.isFinite(el.duration)) throw Error('Нужен файл с известной длительностью');
      el.onseeked = () => {
        if (media === el) {
          if (record) return;
          draw();
          if (!playing) previewsSoon();
        }
      };
      // An AAC packet may outlast the final video sample. Do not silently
      // duplicate the last frame on the next export.
      let reader;
      try{
        reader=openInput(f);
        const track=await reader.getPrimaryVideoTrack();
        const end=await track?.getDurationFromMetadata();
        const span=end-Math.max(0,await reader.getFirstTimestamp());
        if(span>0&&span<=el.duration&&el.duration-span<.25)next.clipLength=span;
      }catch{ /* Use the duration reported by the browser for other containers. */ }
      finally{reader?.dispose()}
      next.media = el;
    } else {
      const read = async (path) => {
        const found = files.find((a) => a.name.toLowerCase() === path.split(/[\\/]/).pop().toLowerCase());
        if (!found) throw Error('Добавьте файл ' + path);
        return new Uint8Array(await found.arrayBuffer());
      };
      const { decoders } = AsciiDecoders;
      next.model = await Ascii3D.prepareModel(await Ascii3D.loadModel(f, { name: f.name, read, decoders }), decoders);
      if (!next.model.indices.length) throw Error('Нет треугольников');
      // Validate GPU resources before replacing the active scene.
      try {
        sceneFrame(0, next.model, { x: 0, y: 0, zoom: 1 });
      } finally {
        engine.invalidate(next.model);
      }
    }
    adopt({ ...next, url, file: f });
    url = null;
    const others = files.filter((a) => a !== f && /^(image|video)\//.test(a.type)).length;
    if (custom.model?.missing) notice('Открыт ' + f.name + ' без части файлов. Выберите вместе с ним: ' + custom.model.missing.join(', '));
    if (media && others) notice('Открыт ' + f.name + '. Остальные файлы откройте по одному, настройки сохранятся');
    if (media instanceof HTMLVideoElement) tune(true);
  } catch (err) {
    if (url) URL.revokeObjectURL(url);
    notice('Ошибка открытия. ' + (/decode|source image/i.test(err.message) ? 'Браузер не читает этот файл. Подойдут JPG, PNG, WebP, MP4, WebM, GLB, OBJ, STL и PLY' : err.message));
  } finally {
    loading = false;
  }
}
$('open').onclick = $('invite').onclick = () => $('file').click();
$('file').onchange = () => {
  load([...$('file').files]);
  $('file').value = '';
};
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add('drag');
};
document.ondragleave = () => document.body.classList.remove('drag');
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove('drag');
  load([...e.dataTransfer.files]);
};
$('open').title = 'Фото, видео, 3D-модель или сохраненный стиль (Ctrl+O)';
canvas.addEventListener('webglcontextlost', () => {
  pause();
  if (record) record.cancel = true;
  $('notice').textContent = 'WebGL недоступен. Перезагрузите страницу.';
});
setupPhoto();
sync();
if (['full', 'fast'].includes(kept.preview)) preview = $('preview').value = kept.preview;
if ([...$('scene').options].some((o) => o.value === kept.scene)) $('scene').value = kept.scene;
updateScene();
if ($('notice').textContent.startsWith('Запускаю')) $('notice').textContent = '';
