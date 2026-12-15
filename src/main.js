import { clamp, Print } from './print.js';
import { knot } from './knot.js';
import { lens } from './lens.js';
import { ripple, dropAt, chime } from './ripple.js';
import { bloom } from './bloom.js';

const studies = [
  { name: 'Kinetic Knot', hint: 'Drag to rotate', icon: 'drag', parameter: 'Thickness', render: knot, aspect: 1.48 },
  { name: 'Lenticular', hint: 'Slide left and right', icon: 'slide', parameter: 'Lens width', render: lens, aspect: 1.03 },
  { name: 'Ripple Field', hint: 'Tap to play a note', icon: 'tap', parameter: 'Height', render: ripple, aspect: 1.62 },
  { name: 'Kaleidobloom', hint: 'Drag to twist', icon: 'drag', parameter: 'Petals', render: bloom, aspect: 1.03 },
];
const $ = selector => document.querySelector(selector);
const canvas = $('#art'), stage = $('#stage'), settings = $('#settings'), about = $('dialog');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function initial(i) {
  return { time: 0, x: i === 1 ? null : 0, y: 0, amount: 0.5, size: 1, speed: 1, drops: [] };
}
const states = studies.map((_, i) => initial(i));
let active = 0, grid, paused = reduced.matches, pointer = null, dirty = true;
let state = states[0], study = studies[0];
let lastFrame = 0, tiltRelease = 0;

// The previews run the same renderers as the interactive work, once at rest.
const buttons = studies.map((item, i) => {
  const button = document.createElement('button');
  button.className = 'thumb';
  button.title = item.name;
  button.setAttribute('aria-label', item.name);
  const mini = document.createElement('canvas');
  const preview = new Print(mini, 96, 66);
  item.render(preview, states[i]);
  preview.show();
  button.append(mini);
  button.addEventListener('click', () => select(i));
  $('.strip').append(button);
  return button;
});

function resize() {
  const w = Math.min(stage.clientWidth, stage.clientHeight * study.aspect);
  const h = Math.min(stage.clientHeight, w / (active === 0 ? 1.1 : study.aspect));
  const cell = clamp(h / 105, 2.7, 6.6) * state.size;
  const cols = Math.max(4, Math.round(w / cell)), rows = Math.max(4, Math.round(h / (cell * 1.4)));
  grid = new Print(canvas, cols, rows);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.imageRendering = cell >= 5.8 ? 'pixelated' : 'auto';
  draw();
}

function select(index) {
  active = (index + studies.length) % studies.length;
  state = states[active]; study = studies[active];
  pointer = null;
  canvas.dataset.study = active;
  canvas.setAttribute('aria-label', study.name);
  $('#name').textContent = study.name;
  $('#current').textContent = String(active + 1).padStart(2, '0');
  $('#hint span').textContent = active === 2 && !$('#sound input').checked ? 'Tap to make ripples' : study.hint;
  $('#hint use').setAttribute('href', `#${study.icon}`);
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === active));
  syncSettings();
  resize();
}

function draw() {
  grid.clear();
  study.render(grid, state);
  grid.show();
  dirty = false;
}
function frame(now) {
  requestAnimationFrame(frame);
  if (now - lastFrame < 16 && !dirty) return;
  const dt = Math.min(0.05, (now - lastFrame) * 0.001);
  lastFrame = now;
  if (about.open) return;
  if (!paused) {
    state.time += dt * state.speed;
    if (active === 1 && state.x !== null && pointer === null && now > tiltRelease) {
      const target = -Math.cos(state.time * 0.65) * 0.84;
      state.x += (target - state.x) * Math.min(1, dt * 4);
      if (Math.abs(target - state.x) < 0.01) state.x = null;
    }
  }
  if (dirty || !paused) draw();
}
function toggleMotion(value) {
  paused = value;
  const label = paused ? 'Play' : 'Pause';
  $('#motion').title = `${label} (Space)`;
  $('#motion').setAttribute('aria-label', label);
  $('#motion use').setAttribute('href', paused ? '#play' : '#pause');
}

function inputPosition(e) {
  const rect = canvas.getBoundingClientRect();
  return [clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height)];
}
function playDrop(u, v) {
  dropAt(grid, state, u, v);
  if ($('#sound input').checked) chime(u, v);
  dirty = true;
}
function interact(u, v, dx, dy) {
  if (active === 1) {
    state.x = (u - 0.5) * 2.2;
    tiltRelease = performance.now() + 2500;
  } else if (active === 2) {
    playDrop(u, v);
  } else {
    state.x += dx * (active === 0 ? 5 : 2);
    state.y -= dy * (active === 0 ? 4 : 2);
  }
  dirty = true;
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || pointer) return;
  canvas.setPointerCapture(e.pointerId);
  const [u, v] = inputPosition(e);
  pointer = { id: e.pointerId, u, v, when: performance.now() };
  interact(u, v, 0, 0);
});
canvas.addEventListener('pointermove', e => {
  const [u, v] = inputPosition(e);
  if (!pointer) {
    if (active === 1 && e.pointerType === 'mouse') interact(u, v, 0, 0);
    return;
  }
  if (pointer.id !== e.pointerId) return;
  if (active === 2 && performance.now() - pointer.when < 110) return;
  interact(u, v, u - pointer.u, v - pointer.v);
  Object.assign(pointer, { u, v, when: performance.now() });
});
canvas.addEventListener('lostpointercapture', () => { pointer = null; });

function toggleSettings(open) {
  settings.hidden = !open;
  $('#adjust').setAttribute('aria-expanded', open);
}
function syncSettings() {
  $('#parameter').textContent = study.parameter;
  $('#sound').hidden = active !== 2;
  for (const key of ['size', 'speed', 'amount']) {
    const value = Math.round(state[key] * 100);
    $(`#${key}`).value = value;
    $(`output[for="${key}"]`).value = key === 'amount' && active === 3
      ? 6 + Math.round(state.amount * 12) : `${value}%`;
  }
}
settings.addEventListener('input', e => {
  if (e.target.type === 'checkbox') {
    $('#hint span').textContent = e.target.checked ? study.hint : 'Tap to make ripples';
    return;
  }
  state[e.target.id] = e.target.valueAsNumber / 100;
  syncSettings();
  if (e.target.id === 'size') resize();
  dirty = true;
});
$('#reset').onclick = () => {
  state = states[active] = initial(active);
  if (active === 2) {
    $('#sound input').checked = true;
    $('#hint span').textContent = study.hint;
  }
  syncSettings(); resize();
};
$('#adjust').onclick = () => toggleSettings(settings.hidden);
document.addEventListener('pointerdown', e => {
  if (!settings.hidden && !settings.contains(e.target) && !$('#adjust').contains(e.target)) toggleSettings(false);
});
$('#motion').onclick = () => toggleMotion(!paused);
$('.previous').onclick = () => select(active - 1);
$('.next').onclick = () => select(active + 1);
$('#about').onclick = () => about.showModal();
$('.close').onclick = () => about.close();
about.addEventListener('click', e => {
  const rect = about.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) about.close();
});

function focusMode(on) {
  toggleSettings(false);
  document.body.classList.toggle('focus', on);
  const label = on ? 'Exit fullscreen' : 'Fullscreen';
  $('#fullscreen').title = `${label} (F)`;
  $('#fullscreen').setAttribute('aria-label', label);
  $('#fullscreen use').setAttribute('href', on ? '#collapse' : '#expand');
}
async function fullscreen() {
  const enter = !document.body.classList.contains('focus');
  focusMode(enter);
  // The in-page focus mode also works on iOS and in embedded previews.
  if (enter && document.fullscreenEnabled) await document.documentElement.requestFullscreen().catch(() => {});
  else if (document.fullscreenElement) await document.exitFullscreen();
}
document.addEventListener('fullscreenchange', () => focusMode(!!document.fullscreenElement));
$('#fullscreen').onclick = fullscreen;
window.addEventListener('keydown', e => {
  if (about.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    if (!settings.hidden) { toggleSettings(false); $('#adjust').focus(); }
    if (document.body.classList.contains('focus')) fullscreen();
    return;
  }
  if (e.target.matches('input')) return;
  if (key === 'arrowleft' || key === 'arrowright') select(active + (key === 'arrowleft' ? -1 : 1));
  if (key === 'f') fullscreen();
  if (key === ' ' && !e.target.matches('button, a')) { e.preventDefault(); toggleMotion(!paused); }
  if (e.target !== canvas) return;
  if (key === 'enter' && active === 2) playDrop(0.5, 0.5);
  if (['w', 'a', 's', 'd'].includes(key)) {
    const dx = (key === 'd') - (key === 'a'), dy = (key === 's') - (key === 'w');
    const u = active === 1 ? 0.5 + dx * 0.45 : 0.5 + dx * 0.23;
    interact(u, 0.5 + dy * 0.23, dx * 0.05, dy * 0.05);
  }
});
reduced.addEventListener('change', e => toggleMotion(e.matches));
toggleMotion(paused);
select(0);
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);
