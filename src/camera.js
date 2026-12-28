// The webcam: a live picture in signs and its recording. Nothing leaves the computer.
const isCamera = () => kind === 'file' && !!custom?.camera;
let tape = null, asking = false, cameras = [];
const cameraName = 'Веб-камера';
const stopStream = (stream) => stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
const cameraError = (e) => ({
  NotAllowedError: 'Нет доступа к камере. Разрешите его значком слева от адреса страницы',
  NotFoundError: 'Камера не найдена', OverconstrainedError: 'Камера не найдена',
  NotReadableError: 'Камеру занимает другая программа. Закройте ее и попробуйте еще раз',
}[e.name] || 'Камера не открылась. ' + e.message);
async function openCamera(deviceId) {
  if (record || loading || tape || asking) return;
  if (!navigator.mediaDevices?.getUserMedia) return notice('Браузер не дает доступ к камере на этой странице');
  asking = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: {
      width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
      ...(typeof deviceId === 'string' ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    } });
    const el = document.createElement('video');
    el.muted = el.playsInline = true;
    const ready = eventOnce(el, 'loadeddata');
    el.srcObject = stream;
    el.play().catch(() => {});
    await ready;
    if (record || loading) throw Error('Дождитесь окончания работы с файлом');
    const mirror = stream.getVideoTracks()[0].getSettings().facingMode !== 'environment';
    adopt({ media: el, camera: stream, mirror, file: { name: cameraName, size: 0 } });
    stream.getVideoTracks()[0].onended = async () => { await stopTape(); dropFile('Камера отключена'); };
    $('mirror').checked = mirror;
    cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    $('nextCamera').hidden = cameras.length < 2;
    play();
    // A camera needs a moment to find its exposure.
    setTimeout(() => { if (custom?.media === el) { measures.delete(el); tune(true); } }, 900);
  } catch (e) {
    stopStream(stream);
    notice(cameraError(e));
  } finally {
    asking = false;
  }
}
$('camera').onclick = openCamera;
$('nextCamera').onclick = () => {
  const now = custom.camera.getVideoTracks()[0].getSettings().deviceId;
  const next = cameras[(cameras.findIndex((c) => c.deviceId === now) + 1) % cameras.length];
  // Many phones cannot open two cameras at once.
  stopStream(custom.camera);
  openCamera(next.deviceId);
};
$('mirror').onchange = () => { custom.mirror = $('mirror').checked; draw(); };
$('freeze').onclick = () => (playing ? pause() : play());

// ---- Recording -------------------------------------------------------------------------------
const TAPE_LIMIT = 600;
function tapeButtons() {
  const on = !!tape;
  for (const id of ['scene', 'removeFile', 'open', 'export', 'camera', 'nextCamera', 'freeze', 'withMic', 'original', 'compare']) $(id).disabled = on;
  $('tape').classList.toggle('on', on);
  $('tape').lastElementChild.textContent = on ? 'Остановить · ' + format(tape.last < 0 ? 0 : tape.last) : 'Записать видео';
}
async function startTape() {
  if (!isCamera() || tape || record) return;
  showOriginal(false);
  compare(false);
  if (!playing) play();
  const state = (tape = { last: -1, busy: null, began: 0 });
  tapeButtons();
  try {
    if ($('withMic').checked) state.mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    const size = { width: canvas.width, height: canvas.height, bitrate: 14e6 };
    if (!window.VideoEncoder) throw Error('Браузер не умеет записывать видео');
    const codec = (await MB.canEncodeVideo('avc', size)) ? 'avc' : (await MB.canEncodeVideo('vp9', size)) ? 'vp9' : (await MB.canEncodeVideo('vp8', size)) ? 'vp8' : '';
    if (!codec) throw Error('Браузер не умеет записывать видео');
    state.ext = codec === 'avc' ? 'mp4' : 'webm';
    state.target = new MB.BufferTarget();
    state.out = new MB.Output({ format: codec === 'avc' ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat(), target: state.target });
    state.video = new MB.CanvasSource(canvas, { codec, bitrate: size.bitrate, keyFrameInterval: 2, latencyMode: 'realtime' });
    state.out.addVideoTrack(state.video, { frameRate: 30 });
    if (state.mic) {
      const audioCodec = codec === 'avc' && (await MB.canEncodeAudio('aac')) ? 'aac' : 'opus';
      state.sound = new MB.MediaStreamAudioTrackSource(state.mic.getAudioTracks()[0], { codec: audioCodec, bitrate: 160000 });
      state.sound.errorPromise.catch((e) => notice('Звук не записывается. ' + e.message));
      state.out.addAudioTrack(state.sound);
    }
    await state.out.start();
    state.began = performance.now();
  } catch (e) {
    stopStream(state.mic);
    tape = null;
    tapeButtons();
    notice(e.name === 'NotAllowedError' || e.name === 'NotFoundError' ? 'Нет доступа к микрофону. Снимите галочку «Микрофон» или разрешите доступ' : e.message);
  }
}
/** Called after every drawn frame. Frames that the encoder cannot take in time are skipped, the time stays true. */
function tapeFrame() {
  if (!tape?.began || tape.busy || tape.ending) return;
  const state = tape, t = (performance.now() - state.began) / 1000;
  if (t - state.last < 1 / 31) return;
  const second = Math.floor(t) !== Math.floor(state.last);
  state.last = t;
  state.busy = state.video.add(t, 1 / 30).then(() => (state.busy = null), (e) => { state.busy = null; state.error = e; stopTape(); });
  if (second) tapeButtons();
  if (t > TAPE_LIMIT) stopTape();
}
async function stopTape() {
  const state = tape;
  if (!state?.began || state.ending) return;
  state.ending = true;
  try {
    await state.busy;
    if (state.error) throw state.error;
    state.video.close();
    state.sound?.close();
    await state.out.finalize();
    download(new Blob([state.target.buffer], { type: 'video/' + state.ext }), 'camera-ascii.' + state.ext);
    notice(state.last > TAPE_LIMIT ? 'Записано 10 минут, это предел одной записи' : 'Готово, видео сохранено');
  } catch (e) {
    await state.out.cancel().catch(() => {});
    notice('Запись не удалась. ' + e.message);
  } finally {
    stopStream(state.mic);
    tape = null;
    tapeButtons();
  }
}
$('tape').onclick = () => (tape ? stopTape() : startTape());
