import { paintPrelude } from './prelude.js';
import { renderer } from './renderer.js';
import { software } from './software.js';
import { soundscape } from './sound.js';
import { library, scenes, sceneOrder, sceneKeys } from './library.js';
import { studyView } from '../cinema/view.js';
import { worldView } from '../cinema/world.js';
const $ = (selector) => document.querySelector(selector);
const canvas = $('#world'),
  dialog = $('dialog'),
  panel = $('#panel'),
  picker = $('#picker'),
  track = $('.track');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const camera = { yaw: 0, pitch: 0, dolly: 0 };
const original = new URLSearchParams(location.search).get('original') === '1';
const initialScene = document.documentElement.dataset.entry;
const openingSeconds = 1.3;
let selection = sceneOrder.find((id) => sceneKeys[id] === initialScene) ?? sceneOrder[0];
const state = {
  ...camera,
  scene: selection,
  original,
  opening: reduced.matches ? 1 : 0,
  // End Luna's first wing stroke on its fully spread pose.
  time: initialScene === 'luna' && !reduced.matches ? -openingSeconds : 0,
  radius: 1,
  typeMix: 1,
  speed: 1,
  palette: 0,
  pulse: [0, 0, 3],
};
let paused = reduced.matches,
  firstFrame = true,
  dirty = true,
  last = 0,
  audio,
  soundOn = false;
let scene,
  sampleTime = 0,
  sampleFrames = 0;

let timer,
  requested = false;
function invalidate() {
  dirty = true;
  if (!requested) {
    requested = true;
    requestAnimationFrame(frame);
  }
}
function surround(id = state.scene) {
  if (scenes[id][2] === 'train') return 'train';
  if (id === 4 && !original) return 'alpine';
  return null;
}
const load = library(
  (id, data) => {
    if (id !== selection) return;
    const changing = id !== state.scene;
    if (changing) {
      Object.assign(camera, { yaw: 0, pitch: 0, dolly: 0 });
      Object.assign(state, camera, { scene: id, opening: 1, time: 0, pulse: [0, 0, 3] });
      if (soundOn) audio.change(id);
    }
    scene.upload(data, surround(id));
    $('#count').textContent = scene.count.toLocaleString('en-US');
    $('#description').textContent = scenes[id][1];
    canvas.setAttribute(
      'aria-label',
      `${scenes[id][1]}. Arrow keys to orbit, plus and minus to zoom, Enter to pulse.`,
    );
    invalidate();
    canvas.classList.remove('changing');
  },
  { original },
);
const dots = sceneOrder.map(() => $('#dots').appendChild(document.createElement('i')));
const choices = sceneOrder.map((id) => {
  const button = document.createElement('button');
  const image = new Image();
  image.alt = '';
  image.loading = 'lazy';
  image.src = `/scenes/${sceneKeys[id]}.webp`;
  button.append(image, scenes[id][0]);
  button.onclick = () => {
    choose(false);
    track.focus({ preventScroll: true });
    if (selection !== id) selectScene(id);
  };
  picker.append(button);
  return button;
});
function choose(on) {
  picker.hidden = !on;
  track.setAttribute('aria-expanded', on);
  if (on) {
    settings(false);
    choices[sceneOrder.indexOf(selection)].focus({ preventScroll: true });
  }
}
track.onclick = () => choose(picker.hidden);
function showSelection() {
  track.setAttribute('aria-label', `Choose a scene: ${scenes[selection][0]}`);
  choices.forEach((button, i) => button.setAttribute('aria-current', sceneOrder[i] === selection));
  $('#scene-name').textContent = scenes[selection][0];
  dots.forEach((dot, i) => dot.classList.toggle('active', sceneOrder[i] === selection));
}
showSelection();
function switchScene(step) {
  const position = sceneOrder.indexOf(selection);
  selectScene(sceneOrder[(position + step + sceneOrder.length) % sceneOrder.length]);
}
function selectScene(id) {
  choose(false);
  selection = id;
  showSelection();
  const url = new URL(location.href);
  if (selection !== sceneOrder[0]) url.searchParams.set('scene', sceneKeys[selection]);
  else url.searchParams.delete('scene');
  history.replaceState(history.state, '', url);
  clearTimeout(timer);
  canvas.classList.add('changing');
  timer = setTimeout(
    () => load(selection, canvas.clientWidth / canvas.clientHeight),
    reduced.matches ? 0 : 180,
  );
}
$('#previous').onclick = () => switchScene(-1);
$('#next').onclick = () => switchScene(1);
function resize() {
  scene.resize();
  load(selection, canvas.clientWidth / canvas.clientHeight);
  invalidate();
}
function move(dx, dy, zoom) {
  const study = scenes[state.scene][2];
  const reach = study
    ? study === 'train'
      ? 0.245
      : 0.48
    : Math.min(0.29, (canvas.clientWidth / canvas.clientHeight) * 0.32);
  if (surround()) {
    camera.yaw += dx * 4.2;
    camera.pitch = clamp(camera.pitch + dy * 2.85, -1.31, study ? 0.32 : 0.12);
  } else {
    camera.yaw = clamp(camera.yaw + dx, -reach, reach);
    camera.pitch = clamp(camera.pitch + dy, study ? -reach : -0.108, study ? 0.315 : 0.085);
  }
  camera.dolly = clamp(camera.dolly + zoom, -1.5, 10.8);
  invalidate();
}
function pulse(x, y) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  state.pulse = [(x - w / 2) / h, 0.5 - y / h, 0];
  if (soundOn) audio.ring(clamp(x / w, 0, 1), clamp(y / h, 0, 1));
  invalidate();
}
function pause(value) {
  paused = value;
  invalidate();
  icon('#motion', paused, paused ? 'Play' : 'Pause', 'Space');
}
function icon(selector, on, label, key) {
  const button = $(selector);
  button.title = `${label} (${key})`;
  button.setAttribute('aria-label', label);
  button.querySelectorAll('path').forEach((item, i) => item.toggleAttribute('hidden', i !== Number(on)));
}
function focusMode(on) {
  document.body.classList.toggle('focus', on);
  settings(false);
  choose(false);
  icon('#full', on, on ? 'Exit fullscreen' : 'Fullscreen', 'F');
}
async function fullscreen() {
  const enter = !document.body.classList.contains('focus');
  focusMode(enter);
  if (enter && document.fullscreenEnabled) await document.documentElement.requestFullscreen().catch(() => {});
  else if (document.fullscreenElement) await document.exitFullscreen();
}
function settings(on) {
  if (on) choose(false);
  panel.hidden = !on;
  $('#tune').setAttribute('aria-expanded', on);
}
function setPalette(index) {
  state.palette = index;
  invalidate();
  document
    .querySelectorAll('.colors button')
    .forEach((el, i) => el.setAttribute('aria-pressed', index === i));
}
function adjust(slider) {
  state[slider.id] = slider.valueAsNumber / 100;
  $(`output[for="${slider.id}"]`).value = `${slider.value}%`;
  invalidate();
}
$('#motion').onclick = () => pause(!paused);
$('#home').onclick = () => {
  Object.assign(camera, { yaw: 0, pitch: 0, dolly: 0 });
  invalidate();
};
$('#full').onclick = fullscreen;
document.addEventListener('fullscreenchange', () => focusMode(!!document.fullscreenElement));
$('#audio').onclick = () => {
  audio ??= soundscape();
  soundOn = !soundOn;
  audio.set(soundOn, state.scene);
  $('#sound-text').textContent = soundOn ? 'Sound on' : 'Sound off';
  $('#audio').setAttribute('aria-pressed', soundOn);
};
$('#about').onclick = () => dialog.showModal();
$('#dismiss').onclick = () => dialog.close();
dialog.addEventListener('close', invalidate);
dialog.addEventListener('click', (e) => {
  const r = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    dialog.close();
});
$('#tune').onclick = () => settings(panel.hidden);
document.addEventListener('pointerdown', (e) => {
  if (!picker.hidden && !picker.contains(e.target) && !track.contains(e.target)) choose(false);
  if (!panel.hidden && !panel.contains(e.target) && !$('#tune').contains(e.target)) settings(false);
});
document.querySelectorAll('.colors button').forEach((b, i) => (b.onclick = () => setPalette(i)));
panel.querySelectorAll('input').forEach((el) => {
  adjust(el);
  el.oninput = () => adjust(el);
});
$('#reset').onclick = () => {
  panel.querySelectorAll('input').forEach((el) => {
    el.value = el.defaultValue;
    adjust(el);
  });
  setPalette(0);
};
const pointers = new Map();
let travel = 0;
function pinchDistance() {
  const [a, b] = pointers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || pointers.size >= 2) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  travel = pointers.size > 1 ? Infinity : 0;
});
canvas.addEventListener('pointermove', (e) => {
  const from = pointers.get(e.pointerId);
  if (!from) return;
  const before = pointers.size === 2 ? pinchDistance() : 0;
  pointers.set(e.pointerId, e);
  if (before) {
    move(0, 0, 8 * Math.log(Math.max(1, pinchDistance()) / before));
    return;
  }
  const dx = e.clientX - from.clientX,
    dy = e.clientY - from.clientY;
  travel += Math.hypot(dx, dy);
  move((-dx * 0.86) / canvas.clientWidth, (dy * 0.48) / canvas.clientHeight, 0);
});
canvas.addEventListener('pointerup', (e) => {
  if (pointers.has(e.pointerId) && travel < 6) pulse(e.clientX, e.clientY);
  pointers.delete(e.pointerId);
});
canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    move(0, 0, -e.deltaY * unit * (e.ctrlKey ? 0.043 : 0.009));
  },
  { passive: false },
);
if (matchMedia('(pointer:coarse)').matches) {
  $('#zoom-hint').textContent = 'Pinch to zoom';
  $('#pulse-hint').textContent = 'Tap to pulse';
}
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Escape') {
    if (!picker.hidden) {
      choose(false);
      track.focus();
    } else if (!panel.hidden) {
      settings(false);
      $('#tune').focus();
    } else if (document.body.classList.contains('focus')) fullscreen();
    return;
  }
  if (!picker.hidden && e.key.startsWith('Arrow')) {
    e.preventDefault();
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    choices[(choices.indexOf(document.activeElement) + step + choices.length) % choices.length].focus();
    return;
  }
  if (e.target.matches('input')) return;
  switch (e.key.toLowerCase()) {
    case '[':
    case 'pageup':
      switchScene(-1);
      break;
    case ']':
    case 'pagedown':
      switchScene(1);
      break;
    case 'r':
      $('#home').click();
      break;
    case 'f':
      fullscreen();
      break;
    case ' ':
      if (!e.target.closest('button,a')) {
        e.preventDefault();
        pause(!paused);
      }
      break;
    case 'arrowleft':
      move(-0.04, 0, 0);
      break;
    case 'arrowright':
      move(0.04, 0, 0);
      break;
    case 'arrowup':
      move(0, -0.026, 0);
      break;
    case 'arrowdown':
      move(0, 0.026, 0);
      break;
    case '+':
    case '=':
      move(0, 0, 1);
      break;
    case '-':
      move(0, 0, -1);
      break;
    case 'enter':
      if (!e.target.closest('button,a')) pulse(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5);
      break;
  }
});
function draw() {
  const study = scenes[state.scene][2];
  const zoom = clamp(Math.exp(state.dolly * 0.15), 0.89, 5);
  if (surround() === 'alpine') {
    return scene.draw({
      ...state,
      ...worldView(false, canvas.clientWidth / canvas.clientHeight, state.yaw, state.pitch, zoom),
    });
  }
  if (!study) return scene.draw(state);
  const view = studyView(
    study === 'train',
    canvas.clientWidth / canvas.clientHeight,
    state.yaw,
    state.pitch,
    zoom,
  );
  scene.draw({ ...state, ...view });
}
function frame(now) {
  requested = false;
  if (!scene?.count) return;
  const dt = Math.min((now - last) * 0.001, 0.075);
  last = now;
  if (dialog.open) {
    if (dirty) draw();
    dirty = false;
    return;
  }
  if (reduced.matches || (firstFrame && paused)) state.opening = 1;
  if (!paused) {
    if (!firstFrame && state.opening < 1) state.opening = Math.min(1, state.opening + dt / openingSeconds);
    state.time += dt * state.speed;
    dirty = true;
    sampleTime += dt;
    sampleFrames++;
    if (sampleTime > 1.6) {
      if (sampleTime / sampleFrames > 0.04) scene.easeLoad?.();
      sampleTime = 0;
      sampleFrames = 0;
    }
  }
  if (state.pulse[2] < 2.4) {
    state.pulse[2] += dt;
    dirty = true;
  }
  const inertia = reduced.matches ? 1 : 1 - Math.exp(-dt * 12);
  for (const key in camera) {
    const diff = camera[key] - state[key];
    if (!diff) continue;
    state[key] = Math.abs(diff) < 0.00005 ? camera[key] : state[key] + diff * inertia;
    dirty = true;
  }
  if (dirty) {
    draw();
    // Reveal only after a real frame, never on a timer or worker completion.
    if (firstFrame) {
      firstFrame = false;
      document.body.classList.remove('booting');
      const prelude = $('.prelude');
      Promise.allSettled(prelude.getAnimations().map((animation) => animation.finished)).then(() =>
        prelude.remove(),
      );
    }
    dirty = false;
  }
  if (
    !paused ||
    state.pulse[2] < 2.4 ||
    state.yaw !== camera.yaw ||
    state.pitch !== camera.pitch ||
    state.dolly !== camera.dolly
  ) {
    requested = true;
    requestAnimationFrame(frame);
  }
}
function start() {
  // Generate geometry concurrently with context creation and shader linking.
  load(selection, canvas.clientWidth / canvas.clientHeight);
  paintPrelude($('.prelude'), initialScene);
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  scene = gl ? renderer(gl) : software(canvas);
  scene.resize();
  pause(paused);
}
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resize, 95);
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
reduced.addEventListener('change', (e) => pause(e.matches));
start();
