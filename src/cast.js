// The camera effect in calls. The page is opened by «ASCII Studio.exe», which passes frames to a virtual camera.
let cast = null;
const CALL = [1280, 720];
const called = location.protocol === 'http:' && location.hostname === 'localhost' && !!location.port;
const post = (path, body) => fetch(path, { method: 'POST', body }).then((r) => (r.ok ? r.text() : 'failed'));
/** Packs the picture into NV12, the format of the driver, on the video card. */
function packer([W, H]) {
  const c = make(W / 4, H * 1.5), q = c.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
  const d = asciiDevice(q), image = d.texture(0);
  q.disable(q.DITHER);
  const pass = d.program(`#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 size,fit;
out vec4 frag;
// BT.601, limited range: programs read a camera without a color mark this way. The first row of the result is the top of the picture.
vec3 at(vec2 p){
 vec3 sum=vec3(0.);
 // Four taps inside the dot keep strokes sharp. A mipmap would blur them.
 for(int i=0;i<4;i++){
   vec2 q=((p+vec2(i&1,i>>1)*.5-.25)/size-.5)*fit+.5;
   if(all(lessThanEqual(abs(q-.5),vec2(.5))))sum+=texture(image,q).rgb;
 }
 return sum*.25;
}
const vec3 Y=vec3(.299,.587,.114);
float luma(vec3 c){return (16.+219.*dot(c,Y))/255.;}
void main(){
 vec2 o=floor(gl_FragCoord.xy);
 vec4 four;
 if(o.y<size.y){
   for(int i=0;i<4;i++)four[i]=luma(at(vec2(o.x*4.+float(i)+.5,o.y+.5)));
   frag=four;
   return;
 }
 for(int i=0;i<2;i++){
   vec3 c=at(vec2(o.x*4.+float(i)*2.+1.,(o.y-size.y)*2.+1.));
   float y=dot(c,Y);
   four[i*2]=(128.+224.*(c.b-y)/1.772)/255.;
   four[i*2+1]=(128.+224.*(c.r-y)/1.402)/255.;
 }
 frag=four;
}`);
  const bytes = new Uint8Array(W * H * 1.5);
  return {
    pack(src) {
      image.upload(src);
      const k = src.width / src.height / (W / H);
      pass({ image, size: [W, H], fit: k > 1 ? [1, k] : [1 / k, 1] }, W / 4, H * 1.5);
      q.readPixels(0, 0, W / 4, H * 1.5, q.RGBA, q.UNSIGNED_BYTE, bytes);
      return bytes;
    },
    free() { d.dispose(); q.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
// The clock of a worker runs even when the call covers the whole window of the browser.
const clock = (ms, run) => {
  const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' })), w = new Worker(url);
  URL.revokeObjectURL(url);
  w.onmessage = run;
  return w;
};
function castButton() {
  $('cast').setAttribute('aria-pressed', String(!!cast));
  $('cast').lastElementChild.textContent = cast ? 'Идет в звонок' : 'В звонок';
}
async function startCast() {
  if (!isCamera() || cast) return;
  if (!called) return notice('Эта страница открыта без программы. Запустите «ASCII Studio.exe» из той же папки, там кнопка сработает');
  let answer = 'closed';
  try {
    if (!(await (await fetch('/call/state')).json()).driver) return notice('Нет виртуальной камеры. Установите бесплатную программу OBS Studio и нажмите «В звонок» снова');
    answer = await post(`/call/start?w=${CALL[0]}&h=${CALL[1]}`);
  } catch { /* The helper has been closed. */ }
  if (answer !== 'ok') return notice({ busy: 'Виртуальную камеру занимает OBS. Остановите ее там и попробуйте еще раз', closed: 'Связь с программой потеряна. Закройте Studio и запустите «ASCII Studio.exe» снова' }[answer] || 'Виртуальная камера не открылась');
  if (!isCamera()) return void post('/call/stop').catch(() => {});
  showOriginal(false);
  compare(false);
  const socket = new WebSocket(`ws://${location.host}/call/stream`);
  const state = (cast = { packer: packer(CALL), socket, flying: 0, sent: 0 });
  const lost = () => { if (cast === state) { stopCast(); notice('Трансляция прервалась. Нажмите «В звонок» еще раз'); } };
  socket.onmessage = () => { state.flying--; state.sent++; };
  socket.onclose = lost;
  state.clock = clock(1000 / 30, () => {
    if (cast !== state) return;
    if (playing) advance();
    // Two frames on the way at most. If the computer is late, a frame is skipped and the delay does not grow.
    if (cast !== state || state.flying > 1 || socket.readyState !== 1 || record) return;
    state.flying++;
    socket.send(state.packer.pack(canvas));
  });
  if (!playing) play();
  castButton();
  notice('Готово. В программе для звонка выберите камеру OBS Virtual Camera');
}
function stopCast() {
  if (!cast) return;
  cast.clock.terminate();
  cast.socket.onclose = null;
  cast.socket.close();
  cast.packer.free();
  cast = null;
  castButton();
  post('/call/stop').catch(() => {});
}
$('cast').onclick = () => (cast ? stopCast() : startCast());
if (called) {
  // The program lives while this connection does.
  const build = () => fetch('/call/state').then((r) => r.json()).then((s) => s.build).catch(() => null);
  let mine = null;
  const stay = () => {
    const line = new WebSocket(`ws://${location.host}/call/window`);
    // After an update the same address is served by a newer program.
    line.onopen = async () => {
      const now = await build();
      if (mine && now && now !== mine) notice('Вышла новая версия программы', 'Обновить окно', () => location.reload());
      mine ??= now;
    };
    line.onclose = () => setTimeout(stay, 2000);
  };
  stay();
  addEventListener('pagehide', () => { if (cast) navigator.sendBeacon('/call/stop'); });
}
