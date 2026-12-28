const MB = Mediabunny;
let moving = true;
// The size suggested for a photo must not stay for the next clip.
let stillSize = '';
const val = (k) => $(k).valueAsNumber;
function parameters() {
  const [sw, sh] = media ? mediaSize() : fullSize;
  const edge =
    $('res').value === 'native'
      ? Math.max(sw, sh)
      : $('res').value === 'manual'
        ? val('longEdge')
        : +$('res').value;
  if (!Number.isFinite(edge) || edge < 2 || edge > 4096)
    throw Error('Выберите длинную сторону до 4096 пикселей.');
  const size = (n) => Math.max(2, 2 * Math.round((n * edge) / Math.max(sw, sh) / 2));
  const w = size(sw),
    h = size(sh),
    fps = +$('fps').value,
    from = val('from'),
    end = val('until');
  if (moving && !(from >= 0 && end > from && end <= duration + 0.00001))
    throw Error('Проверьте границы фрагмента.');
  const count = Math.ceil((end - from) * fps - 1e-7);
  const rate =
    $('quality').value === 'manual'
      ? Math.round(val('rate') * 1e6)
      : Math.round(Math.max(1e6, Math.min(2e8, w * h * fps * +$('quality').value)));
  if (moving && !(rate >= 1e6 && rate <= 2e8)) throw Error('Битрейт от 1 до 200 Мбит/с.');
  const format = $('container').value;
  return {
    w,
    h,
    fps,
    from,
    end,
    count,
    rate,
    format,
    audio: !!audio() && $('withAudio').checked,
    disk: $('disk').checked && !!window.showSaveFilePicker,
  };
}
function estimate() {
  $('customSize').hidden = $('res').value !== 'manual';
  $('rateRow').hidden = $('quality').value !== 'manual';
  try {
    const { w, h, fps, count, rate } = parameters();
    $('estimate').textContent =
      w +
      ' × ' +
      h +
      (moving
        ? '   ·   ' +
          count +
          ' кадр.   ·   ' +
          (rate / 1e6).toFixed(1) +
          ' Мбит/с   ·   ≈ ' +
          Math.ceil(((count / fps) * rate) / 8e6) +
          ' МБ'
        : '   ·   PNG');
    $('movie').disabled = $('png').disabled = false;
  } catch (e) {
    $('estimate').textContent = e.message;
    $('movie').disabled = $('png').disabled = true;
  }
}
function tab(movie) {
  moving = movie;
  $('motion').hidden = $('movie').hidden = !movie;
  $('still').hidden = movie;
  $('tabVideo').setAttribute('aria-pressed', String(movie));
  $('tabFrame').setAttribute('aria-pressed', String(!movie));
  $('msg').textContent = movie
    ? 'Каждый кадр рассчитывается отдельно, звук остается на месте.'
    : 'TXT хранит только сами знаки, без цвета.' + ($('svg').hidden ? '' : ' SVG - для печати: буквы четкие на любом размере, без свечения.');
  estimate();
}
$('tabVideo').onclick = () => tab(true);
$('tabFrame').onclick = () => tab(false);
$('options').oninput = estimate;
let wasLive = false;
$('export').onclick = () => {
  if (loading || tape) return;
  wasLive = isCamera() && playing;
  pause();
  clearTimeout(toastTimer);
  $('notice').textContent = '';
  showOriginal(false);
  draw();
  $('spec').textContent =
    (activeLook()?.name || 'Свой стиль') + '   ·   ' + gridSize.join(' × ') + ' знаков' + (duration ? '   ·   ' + format(time) : '');
  $('from').value = +inAt().toFixed(3);
  $('until').value = outAt() === duration ? duration : +outAt().toFixed(3);
  $('from').max = $('until').max = duration;
  $('withAudio').disabled = !audio();
  $('withAudio').checked = !!audio();
  $('diskRow').hidden = !window.showSaveFilePicker;
  $('tabVideo').disabled = !duration;
  // A small photo still needs room for sharp letters.
  if (!duration) {
    const edge = Math.max(...mediaSize());
    $('res').value = stillSize = edge > 4096 ? '3840' : edge < 2560 ? '2560' : 'native';
  } else if ($('res').value === stillSize) $('res').value = '1920';
  $('tabs').hidden = !duration;
  $('svg').hidden = current.finish !== 3 || !media;
  $('copy').hidden = !navigator.clipboard?.write || !window.ClipboardItem;
  tab(!!duration);
  $('menu').showModal();
};
$('close').onclick = () => $('menu').close();
// The camera goes on after its frame has been saved.
$('menu').addEventListener('close', () => { if (wasLive && isCamera()) play(); wasLive = false; });
$('txt').onclick = () => {
  draw();
  const [w,h]=render(current,'text');
  const bytes = new Uint8Array(w * h * 4);
  g.bindFramebuffer(g.FRAMEBUFFER, cells.fbo);
  g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, bytes);
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  const lines = Array.from({ length: h }, (_, j) =>
    Array.from({ length: w }, (_, i) => chars[bytes[((h - 1 - j) * w + i) * 4 + 3]]).join(''),
  );
  download(new Blob([lines.join('\n')], { type: 'text/plain' }), stem() + '.txt');
  draw();
  $('menu').close();
};
function check() {
  if (record.cancel) throw new DOMException('Экспорт отменен', 'AbortError');
  if (g.isContextLost() || g.getError()) throw Error('Сбой GPU. Попробуйте меньшее разрешение.');
}
function lock(flag) {
  for (const id of ['close', 'tabFrame', 'tabVideo', 'options', 'png', 'copy', 'svg', 'txt', 'movie']) $(id).disabled = flag;
  $('cancel').hidden = $('progress').hidden = !flag;
  $('progress').value = 0;
}
$('cancel').onclick = () => {
  if (record) {
    record.cancel = true;
    $('msg').textContent = 'Отмена…';
  }
};
$('menu').oncancel = (e) => {
  if (record) {
    e.preventDefault();
    $('cancel').click();
  }
};
async function job(task, done = 'Готово, файл сохранен') {
  if (record) return;
  const w = canvas.width,
    h = canvas.height;
  try {
    const opts = parameters();
    record = { cancel: false };
    lock(true);
    $('msg').textContent = 'Подготовка…';
    surface.reset();
    referenceWidth = fullSize[0];
    canvas.width = opts.w;
    canvas.height = opts.h;
    await task(opts);
    $('menu').close();
    notice(done);
  } catch (e) {
    $('msg').textContent = e.name === 'AbortError' ? 'Экспорт отменен' : e.message;
    console.warn(e.message);
  } finally {
    surface.reset();
    referenceWidth = 0;
    canvas.width = w;
    canvas.height = h;
    record = null;
    view.width = 0;
    lock(false);
    estimate();
    draw();
  }
}
async function still() {
  input(time, media, model, rot, kind === 'cosmos');
  render(current);
  check();
  const blob = await new Promise((ok) => canvas.toBlob(ok));
  check();
  if (!blob) throw Error('Не удалось создать PNG');
  return blob;
}
const stem = () => (isCamera() ? 'camera' : kind === 'file' ? custom.file.name.replace(/\.[^.]*$/, '') : kind) + '-ascii';
$('png').onclick = () => job(async () => download(await still(), stem() + '.png'));
$('copy').onclick = () =>
  job(async () => navigator.clipboard.write([new ClipboardItem({ 'image/png': await still() })]), 'Картинка скопирована');
function openInput(blob) {
  return new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(blob) });
}
function* timestamps(start, fps, count) {
  for (let i = 0; i < count; i++) yield start + i / fps;
}
// Keep a single streaming audio cursor and trim to the same interval as the video.
// Offsets are measured in samples to avoid cumulative rounding drift.
async function audioCursor(track, sink, start, end) {
  const it = new MB.AudioBufferSink(track).buffers(start, end);
  const rate = await track.getSampleRate(),
    channels = Math.min(2, await track.getNumberOfChannels());
  let written = 0,
    part = null,
    done = false;
  async function append(n, b, offset = 0) {
    if (n <= 0) return;
    const out = new AudioBuffer({ sampleRate: rate, numberOfChannels: channels, length: n });
    if (b)
      for (let i = 0; i < channels; i++)
        out.copyToChannel(b.getChannelData(i).subarray(offset, offset + n), i);
    await sink.add(out);
    written += n;
  }
  return async (target) => {
    const limit = Math.round(Math.min(end - start, target) * rate);
    while (written < limit) {
      check();
      if (!part && !done) {
        const item = await it.next();
        part = item.value;
        done = item.done;
      }
      if (!part) {
        await append(limit - written);
        break;
      }
      const j = Math.round((part.timestamp - start) * rate),
        b = part.buffer;
      if (j > written) await append(Math.min(limit, j) - written);
      const offset = written - j;
      if (offset < 0) break;
      const n = Math.min(b.length - offset, limit - written);
      await append(n, b, offset);
      if (written >= j + b.length) part = null;
    }
  };
}
async function encode({ w, h, fps, from, end, count, rate, format: ext, audio: includeSound, disk }) {
  const mp4 = ext === 'mp4',
    codec = mp4 ? 'avc' : 'vp9',
    audioCodec = mp4 ? 'aac' : 'opus';
  const name = 'ASCII-' + w + 'x' + h + '-' + fps + 'fps.' + ext;
  let file,
    out,
    reader,
    frames,
    writer,
    completed = false;
  try {
    if (disk) file = await window.showSaveFilePicker({ suggestedName: name });
    if (!window.VideoEncoder || !(await MB.canEncodeVideo(codec, { width: w, height: h, bitrate: rate })))
      throw Error('Кодек недоступен. Выберите другой формат или уменьшите размер.');
    if (!disk && ((count / fps) * rate) / 8 > 1.5e9)
      throw Error('Для большого файла выберите запись прямо на диск или короткий фрагмент.');
    let track,
      videoTrack,
      origin = 0;
    if (media instanceof HTMLVideoElement) {
      reader = openInput(custom.file);
      videoTrack = await reader.getPrimaryVideoTrack();
      if (!videoTrack || !(await videoTrack.canDecode()))
        throw Error('Видеокодек файла не поддерживается для покадрового чтения.');
      origin = Math.max(0, await reader.getFirstTimestamp());
      const first = await videoTrack.getFirstTimestamp();
      const ts = function* () {
        for (const t of timestamps(from + origin, fps, count)) yield Math.max(first, t);
      };
      frames = new MB.CanvasSink(videoTrack, { poolSize: 2 }).canvasesAtTimestamps(ts());
    } else if (includeSound && (kind === 'cosmos'||kind==='harbor'||kind==='astrolabe')) {
      reader = openInput(await (await fetch(audio().src)).blob());
    }
    if (includeSound && reader) track = await reader.getPrimaryAudioTrack();
    if (
      track &&
      (!(await track.canDecode()) ||
        !(await MB.canEncodeAudio(audioCodec, {
          sampleRate: await track.getSampleRate(),
          numberOfChannels: Math.min(2, await track.getNumberOfChannels()),
          bitrate: 192000,
        })))
    )
      throw Error('Кодек звука недоступен. Попробуйте другой формат или отключите звук.');
    check();
    if (file) {
      if (custom?.file && kind === 'file' && file.name === custom.file.name)
        throw Error('Выберите другое имя, чтобы сохранить оригинал.');
      writer = await file.createWritable();
    }
    const target = writer
      ? new MB.StreamTarget(new WritableStream({ write: (chunk) => writer.write(chunk) }), { chunked: true })
      : new MB.BufferTarget();
    out = new MB.Output({
      format: mp4
        ? new MB.Mp4OutputFormat({ fastStart: writer ? false : 'in-memory' })
        : new MB.WebMOutputFormat(),
      target,
    });
    const videoSource = new MB.CanvasSource(canvas, { codec, bitrate: rate, keyFrameInterval: 2 });
    out.addVideoTrack(videoSource, { frameRate: fps });
    let pump, sound;
    if (track) {
      sound = new MB.AudioBufferSource({ codec: audioCodec, bitrate: 192000 });
      out.addAudioTrack(sound);
      pump = await audioCursor(track, sound, origin + from, origin + end);
    }
    await out.start();
    let tick = performance.now(),
      began = tick;
    for (let i = 0; i < count; i++) {
      check();
      const at = from + i / fps;
      let img = isPhoto() ? media : null;
      if (frames) {
        img = (await frames.next()).value?.canvas;
        if (!img) throw Error('Не удалось прочитать кадр ' + (i + 1));
      }
      input(at, img, model, rot, kind === 'cosmos');
      render(current);
      check();
      await videoSource.add(i / fps, Math.min(1 / fps, end - at));
      if (pump) await pump((i + 1) / fps);
      if (performance.now() - tick > 100 || i === count - 1) {
        tick = performance.now();
        $('progress').value = (i + 1) / count;
        $('msg').textContent =
          'Кадр ' +
          (i + 1) +
          ' / ' +
          count +
          '   ·   ' +
          Math.round(((i + 1) / count) * 100) +
          '%   ·   Осталось ≈ ' +
          format((((tick - began) / 1000) * (count - i - 1)) / (i + 1));
        await new Promise((ok) => setTimeout(ok, 0));
      }
    }
    check();
    $('msg').textContent = 'Сборка файла…';
    videoSource.close();
    sound?.close();
    await out.finalize();
    check();
    if (writer) await writer.close();
    else download(new Blob([target.buffer], { type: 'video/' + ext }), stem() + '.' + ext);
    completed = true;
  } finally {
    if (!completed) {
      if (out?.state === 'started') await out.cancel().catch(() => {});
      if (writer) await writer.abort().catch(() => {});
    }
    await frames?.return?.().catch(() => {});
    reader?.dispose();
  }
}
$('movie').onclick = () => job(encode);
