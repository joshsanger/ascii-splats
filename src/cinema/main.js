import { renderer } from '../afterglow/renderer.js';
import { studyView } from './view.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('canvas'),
  status = $('#status');
const train = new URLSearchParams(location.search).get('scene') === 'train';
const active = train ? $('#train') : $('#ember');
active.setAttribute('aria-current', 'page');
document.title = (train ? 'Night Express' : 'Slow Burn') + ' · ASCII Splats';
const gl = canvas.getContext('webgl2', {
  alpha: false,
  antialias: false,
  depth: false,
  powerPreference: 'high-performance',
});
let engine;
try {
  if (!gl) throw Error('This study needs WebGL 2.');
  engine = renderer(gl);
} catch (e) {
  status.textContent = e.message;
  throw e;
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let running = !reduced.matches,
  time = 0,
  last = 0,
  raf = 0,
  yaw = 0,
  pitch = 0,
  zoom = 1,
  burst = -Infinity;
const pulse = [0, 0, 3];
function request() {
  if (!raf && engine.count && !document.hidden) raf = requestAnimationFrame(draw);
}
function draw(now) {
  raf = 0;
  if (running && last) time += Math.min(0.06, (now - last) / 1000);
  last = now;
  pulse[2] = (now - burst) / 1000;
  if (pulse[2] > 2.4) pulse[2] = 3;
  const aspect = canvas.clientWidth / canvas.clientHeight;
  engine.draw({
    ...studyView(train, aspect, yaw, pitch, zoom),
    time,
    radius: 1,
    palette: 0,
    pulse,
    typeMix: 1,
  });
  if (running || pulse[2] < 2.4) request();
}
let timeout;
function wake() {
  document.body.classList.remove('quiet');
  clearTimeout(timeout);
  if (running && engine.count) timeout = setTimeout(() => document.body.classList.add('quiet'), 4200);
}
function play(on) {
  running = on;
  last = 0;
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('#play').title = (on ? 'Pause' : 'Play') + ' (Space)';
  wake();
  request();
}
const worker = new Worker(new URL('./fields.worker.js', import.meta.url), { type: 'module' });
worker.onerror = (e) => {
  status.textContent = e.message;
};
worker.onmessage = ({ data }) => {
  worker.terminate();
  engine.upload(data, train ? 'train' : null);
  engine.resize();
  status.hidden = true;
  $('#count').textContent = engine.count.toLocaleString() + ' glyphs';
  play(running);
};
worker.postMessage(train ? 'train' : 'ember');
function reset() {
  yaw = pitch = 0;
  zoom = 1;
  burst = -Infinity;
  request();
}
function move(x, y, z) {
  yaw = train ? yaw - x : clamp(yaw - x, -0.48, 0.48);
  pitch = clamp(pitch + y, train ? -1.31 : -0.48, 0.315);
  zoom = clamp(zoom * z, 0.89, 5);
  request();
}
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}
$('#expand').hidden = !document.fullscreenEnabled;
$('#reset').onclick = reset;
$('#expand').onclick = fullscreen;
$('#play').onclick = () => play(!running);
window.onkeydown = (e) => {
  wake();
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    play(!running);
    e.preventDefault();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') (train ? $('#ember') : $('#train')).click();
  if (e.key === 'r') reset();
  if (e.key === 'f') fullscreen();
  if (e.key === '+' || e.key === '=') move(0, 0, 1.2);
  if (e.key === '-') move(0, 0, 1 / 1.2);
};
window.onpointermove = window.onpointerdown = wake;
window.addEventListener('focusin', wake);
const pointers = new Map();
let tap;
const distance = () => {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
};
const near = (e) =>
  tap?.pointerId === e.pointerId && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6;
canvas.onpointerdown = (e) => {
  if (e.button || pointers.size >= 2) return;
  tap = pointers.size ? null : e;
  pointers.set(e.pointerId, e);
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  const old = pointers.get(e.pointerId);
  if (!old || near(e)) return;
  tap = null;
  const before = pointers.size === 2 && distance();
  pointers.set(e.pointerId, e);
  if (before) move(0, 0, distance() / before);
  else move((e.clientX - old.clientX) * 0.003, (e.clientY - old.clientY) * 0.003, 1);
};
function release(e) {
  pointers.delete(e.pointerId);
  if (tap?.pointerId === e.pointerId) tap = null;
}
canvas.onpointerup = (e) => {
  if (near(e)) {
    pulse[0] = (e.clientX - canvas.clientWidth / 2) / canvas.clientHeight;
    pulse[1] = 0.5 - e.clientY / canvas.clientHeight;
    burst = performance.now();
    request();
  }
  release(e);
};
canvas.onpointercancel = canvas.onlostpointercapture = release;
canvas.onwheel = (e) => {
  e.preventDefault();
  tap = null;
  move(0, 0, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)));
};
new ResizeObserver(() => {
  engine.resize();
  request();
}).observe(canvas);
document.onvisibilitychange = () => {
  last = 0;
  request();
};
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
