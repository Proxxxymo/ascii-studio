// Time of a picture: the kept part of a clip and a photo brought to life.
// Both belong to the open file and take part in undo.
let live = null, trim = null;
const inAt = () => trim?.from ?? 0, outAt = () => trim?.to ?? duration;
const seconds = (t) => (t < 60 ? '' : Math.floor(t / 60) + ':') + (t % 60).toFixed(1).padStart(t < 60 ? 3 : 4, '0');

// ---- Trimming on the time line ---------------------------------------------------------------
function setTrim(next) {
  trim = next && (next.from > 0.02 || next.to < duration - 0.02) ? next : null;
  if (kind === 'file') custom.trim = trim;
  layTrim();
}
function layTrim() {
  const on = !!duration && !live, k = (t) => (duration ? t / duration : 0);
  for (const id of ['trimIn', 'trimOut', 'trimmed']) $(id).hidden = !on;
  $('timeline').style.setProperty('--in', on ? k(inAt()) : 0);
  $('timeline').style.setProperty('--out', on ? k(outAt()) : 1);
  // Always in its place: the time line must not change its width under the pointer.
  $('trimReset').hidden = !on;
  $('trimReset').disabled = !trim;
  $('trimText').textContent = seconds(inAt()) + ' - ' + seconds(outAt()) + ' с';
  for (const [id, at] of [['trimIn', inAt()], ['trimOut', outAt()]]) {
    $(id).setAttribute('aria-valuenow', at.toFixed(2));
    $(id).setAttribute('aria-valuemax', (duration || 0).toFixed(2));
    $(id).setAttribute('aria-valuetext', seconds(at) + ' с');
  }
}
function moveTrim(id, t) {
  const gap = Math.min(0.2, duration / 2);
  const next = { from: inAt(), to: outAt() };
  if (id === 'trimIn') next.from = Math.max(0, Math.min(next.to - gap, t));
  else next.to = Math.min(duration, Math.max(next.from + gap, t));
  setTrim(next);
  // Show the very frame the clip will start or end with.
  $('seek').value = id === 'trimIn' ? inAt() : Math.max(inAt(), outAt() - 0.02);
  $('seek').oninput();
}
for (const id of ['trimIn', 'trimOut']) {
  const el = $(id);
  el.onpointerdown = (e) => {
    if (record) return;
    e.preventDefault();
    pause();
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    const r = $('seek').getBoundingClientRect();
    const grip = e.clientX - (r.left + 8 + ((id === 'trimIn' ? inAt() : outAt()) / duration) * (r.width - 16));
    el.onpointermove = (m) => moveTrim(id, ((m.clientX - grip - r.left - 8) / (r.width - 16)) * duration);
  };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; commit(); };
  el.onkeydown = (e) => {
    const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!way) return;
    e.preventDefault();
    pause();
    moveTrim(id, (id === 'trimIn' ? inAt() : outAt()) + way * (e.shiftKey ? 1 : 0.1));
    commit();
  };
}
$('trimReset').onclick = () => setTrim(null);

// ---- A photo in motion -----------------------------------------------------------------------
const EFFECTS = [
  { id: 1, name: 'Мерцание', hint: 'Знаки меняются, по картинке проходит свет' },
  { id: 2, name: 'Появление', hint: 'Знаки проступают из темноты' },
  { id: 3, name: 'Сборка', hint: 'Столбцы знаков падают на свои места' },
];
for (const fx of EFFECTS) {
  const b = document.createElement('button');
  b.textContent = fx.name;
  b.title = fx.hint;
  b.value = fx.id;
  b.onclick = () => { setLive({ ...live, effect: fx.id }); restart(); };
  $('effects').append(b);
}
function setLive(next) {
  if (next && !isPhoto()) return;
  live = next;
  if (kind === 'file') custom.live = live;
  if (isPhoto()) duration = live ? live.seconds : 0;
  if (live && current.finish !== 3) current = { ...current, finish: 3, base: 0 };
  $('livePanel').hidden = !live;
  $('animate').setAttribute('aria-pressed', String(!!live));
  $('player').hidden = !duration;
  $('seek').max = duration || 1;
  time = Math.min(time, duration);
  if (live) {
    for (const b of $('effects').children) b.setAttribute('aria-pressed', String(+b.value === live.effect));
    $('liveHint').textContent = EFFECTS[live.effect - 1].hint;
    $('liveSeconds').value = String(live.seconds);
    $('livePower').value = live.power;
    $('livePowerVal').value = live.power;
    paint($('livePower'));
    $('livePower').closest('label').hidden = live.effect !== 1;
    $('liveLoop').checked = live.loop;
    $('liveLoop').closest('label').hidden = live.effect === 1;
  }
  sync();
  layTrim();
  controls();
}
// From the start, except that a person who asked for less motion starts it by hand.
function restart() {
  pause();
  time = 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { time = duration * 0.6; draw(); } else play();
}
$('animate').onclick = () => {
  if (!isPhoto() || record || loading) return;
  pause();
  showOriginal(false);
  compare(false);
  if (live) { setLive(null); time = 0; draw(); return; }
  setLive({ effect: 1, seconds: 6, power: 45, loop: true });
  $('livePanel').scrollIntoView({ block: 'nearest' });
  restart();
};
$('liveSeconds').onchange = () => { setLive({ ...live, seconds: +$('liveSeconds').value }); restart(); };
$('livePower').oninput = () => { setLive({ ...live, power: +$('livePower').value }); if (!playing) draw(); };
$('liveLoop').onchange = () => { setLive({ ...live, loop: $('liveLoop').checked }); restart(); };
/** Parameters of the moving signs at a moment, or null for a still picture. */
function motionAt(t) {
  if (!live || !isPhoto() || !duration) return null;
  const p = Math.min(1, Math.max(0, t / duration)), ramp = (a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
  return {
    effect: live.effect, phase: p, power: live.power / 100,
    ticks: Math.round(live.seconds * (live.effect === 1 ? 3 : 14)), turns: Math.max(1, Math.round(live.seconds / 5)),
    enter: live.loop ? ramp(0, 0.4) : ramp(0, 0.55), leave: live.loop ? ramp(0.78, 1) : 0,
  };
}
