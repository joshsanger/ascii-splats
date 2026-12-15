import { createViewer } from './viewer.js';
import { examples } from './examples.js';
import { shareLimit, MAX_SPLATS } from './share.js';

const $ = (s) => document.querySelector(s);
const canvas = $('canvas'),
  status = $('#status'),
  split = $('#split');
const source = $('#source'),
  target = $('#target'),
  clip = $('#clip');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
let viewer;
try {
  viewer = createViewer(canvas);
} catch (e) {
  status.textContent = e.message;
  throw e;
}
source.replaceChildren();
for (const [id, { name }] of Object.entries(examples)) {
  source.add(new Option(name, id));
  target.add(new Option(name, id));
}
const otherFile = document.createElement('input');
otherFile.type = 'file';
otherFile.accept = '.glb,.obj,.stl';
target.add(new Option('Choose a model…', 'choose'));
const initial = new URLSearchParams(location.search).get('model');
if (Object.hasOwn(examples, initial)) source.value = initial;
let worker,
  targetWorker,
  localFile,
  activeItem,
  asset,
  settings,
  targetCredit = '',
  pending = false,
  saving = false;
let yaw = 0,
  pitch = -0.16,
  zoom = 1,
  seconds = 0,
  phase = 0,
  spinning = false,
  playing = false,
  cycling = false;
const pulse = [0, 0, 3];
let pulseStart = -Infinity;
let requested = false,
  last = 0,
  lastCount = 0,
  lastSplit = 45;
function invalidate() {
  if (requested || !asset) return;
  requested = true;
  requestAnimationFrame(frame);
}
function draw() {
  const aspect = canvas.clientWidth / canvas.clientHeight;
  const mix = $('#morph').valueAsNumber / 100;
  const framing = (id) => (examples[id]?.wide ? Math.min(1.55, 1.16 * Math.max(1, aspect)) : 1.05);
  // Interpolate home cameras, preserving the user's orbit offset and zoom.
  const ease = mix * mix * (3 - 2 * mix);
  const fit = framing(activeItem) * (1 - ease) + framing(target.value) * ease;
  const turn = (examples[target.value]?.yaw ?? 0) - (examples[activeItem]?.yaw ?? 0);
  const count = viewer.draw({
    yaw: yaw + turn * ease,
    pitch,
    zoom,
    fit,
    seconds,
    base: settings.base,
    split: split.valueAsNumber / 100,
    radius: $('#size').valueAsNumber / 100,
    typeMix: $('#mix').valueAsNumber / 100,
    pulse,
    mix,
  });
  if (count !== lastCount && !pending) {
    lastCount = count;
    $('#format').options[0].textContent =
      `Share <1 MB · ${Math.min(count, shareLimit(asset.recipe)).toLocaleString()}`;
    $('#format').options[1].textContent = `Lossless · ${count.toLocaleString()}`;
    const faces = asset.positions?.length / 9;
    const prefix = faces
      ? `${faces.toLocaleString()} ${faces === 1 ? 'triangle' : 'triangles'} → `
      : 'Snapshot · ';
    status.textContent = prefix + `${count.toLocaleString()} ASCII splats ${asset.warning || ''}`;
  }
}
function frame(now) {
  requested = false;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (spinning) yaw += dt * 0.34;
  if (playing) seconds += dt;
  if (cycling) {
    phase += dt * 1.05;
    $('#morph').value = 50 - 50 * Math.cos(phase);
  }
  pulse[2] = clamp((now - pulseStart) / 1000, 0, 2.4);
  draw();
  if (playing || spinning || cycling || pulse[2] < 2.4) invalidate();
}
function spin(on) {
  spinning = on;
  $('#spin').setAttribute('aria-pressed', on);
  invalidate();
}
function play(on) {
  playing = on;
  $('#animate').textContent = on ? 'Pause' : 'Play';
  invalidate();
}
function cycle(on) {
  cycling = on;
  if (on) phase = Math.acos(1 - $('#morph').valueAsNumber / 50);
  $('#cycle').textContent = on ? 'Pause' : 'Loop';
  invalidate();
}
function reset() {
  yaw = examples[activeItem]?.yaw ?? 0;
  pitch = -0.16;
  zoom = 1;
  spin(false);
}
function view(value) {
  split.value = value;
  $('#divider').style.setProperty('--split', `${value}%`);
  const mode = value === 0 || value === 100 ? value : 50;
  $('#divider').hidden = mode !== 50;
  for (const b of document.querySelectorAll('[data-split]'))
    b.setAttribute('aria-pressed', +b.dataset.split === mode);
  invalidate();
}
function lockReference(lock) {
  for (const b of document.querySelectorAll('[data-split]')) b.disabled = lock && b.dataset.split !== '0';
  view(lock ? 0 : lastSplit);
}
function credit() {
  return [...new Set([asset.credit, targetCredit].filter(Boolean))].join(' · ');
}
function clearTarget() {
  targetWorker?.terminate();
  targetWorker = null;
  cycle(false);
  target.value = '';
  $('#morph').value = 0;
  $('#transition').hidden = true;
  targetCredit = '';
  if (asset) {
    viewer.setTarget(null);
    $('#credit').textContent = credit();
    lockReference(!asset.positions);
  }
}
function task() {
  return new Worker(new URL('./convert.worker.js', import.meta.url), { type: 'module' });
}
function convert(item, clipIndex = 0) {
  worker?.terminate();
  clearTarget();
  pending = true;
  $('#save').disabled = target.disabled = true;
  status.textContent = 'Sampling surface…';
  const base = Number($('#count').value),
    progressive = $('#detail').checked,
    ink = $('#ink').value;
  // Only allocate the million-record pool for an explicit high-density preset.
  const count = progressive ? Math.min(base >= 250000 ? MAX_SPLATS : 240000, base * 4) : base;
  const job = (worker = task());
  function finish() {
    job.terminate();
    pending = false;
    $('#save').disabled = saving || !asset;
    target.disabled = !asset;
  }
  function fail(message) {
    if (worker !== job) return;
    finish();
    status.textContent = message;
    if (!asset) return;
    source.value = activeItem instanceof File ? 'local' : activeItem;
    $('#count').value = settings.base;
    $('#detail').checked = settings.progressive;
    $('#ink').value = settings.ink;
    clip.value = settings.clipIndex;
  }
  job.onerror = (e) => fail(e.message || 'Cannot read model.');
  job.onmessage = ({ data }) => {
    if (worker !== job) return;
    if (data.error) return fail(data.error);
    const changed = activeItem !== item;
    activeItem = item;
    asset = data;
    const keepPose = !changed && settings.clipIndex === clipIndex;
    settings = { base, progressive, ink, clipIndex };
    finish();
    if (item instanceof File) {
      localFile = item;
      $('#source option[value="local"]')?.remove();
      source.add(new Option(item.name, 'local'));
      source.value = 'local';
    }
    if (changed) {
      reset();
      $('#size').value = 100;
      $('#size').oninput();
    }
    viewer.set(asset);
    if (!keepPose) seconds = 0;
    pulseStart = -Infinity;
    lastCount = 0;
    $('#count').disabled = $('#detail').disabled = !data.positions;
    $('#ink').disabled = !data.positions;
    clip.replaceChildren(...(data.clips || []).map((name, i) => new Option(name, i)));
    clip.value = clipIndex;
    $('#motion').hidden = !data.animation;
    play(!!data.animation && (keepPose ? playing : !reduced.matches));
    for (const opt of target.options) opt.disabled = opt.value === item;
    $('#credit').textContent = credit();
    lockReference(!data.positions);
    invalidate();
  };
  job.postMessage({ item, options: { count, clip: clipIndex, progressive, ink } });
}
function selected() {
  return source.value === 'local' ? localFile : source.value;
}
source.onchange = () => convert(selected());
for (const el of [$('#count'), $('#detail'), $('#ink'), clip])
  el.onchange = () => convert(selected(), Number(clip.value));
target.onchange = () => {
  if (target.value === 'choose') {
    clearTarget();
    otherFile.click();
  } else matchTarget(target.value);
};
otherFile.onchange = () => {
  const file = otherFile.files[0];
  if (!file || pending) return;
  otherFile.value = '';
  $('#target option[value="custom"]')?.remove();
  target.add(new Option(file.name, 'custom'));
  matchTarget('custom', file);
};
let otherModel;
function matchTarget(id, file) {
  if (file) otherModel = file;
  clearTarget();
  if (!id) {
    lastCount = 0;
    invalidate();
    return;
  }
  target.value = id;
  status.textContent = 'Matching glyphs…';
  const job = (targetWorker = task());
  function fail(message) {
    if (targetWorker !== job) return;
    clearTarget();
    status.textContent = message;
  }
  job.onerror = (e) => fail(e.message || 'Cannot read target.');
  job.onmessage = ({ data }) => {
    if (targetWorker !== job) return;
    if (data.error) return fail(data.error);
    job.terminate();
    viewer.setTarget(data, { paired: true });
    targetCredit = data.credit || '';
    $('#credit').textContent = credit();
    $('#transition').hidden = false;
    lockReference(true);
    play(false);
    lastCount = 0;
    if (reduced.matches) $('#morph').value = 50;
    else cycle(true);
    invalidate();
  };
  // Pair the two Morton orders off the UI thread. Send a copy, not the live buffer.
  const from = asset.field.slice();
  job.postMessage(
    {
      item: id === 'custom' ? otherModel : id,
      target: from,
      options: { count: asset.field.length / 16, ink: settings.ink, motion: false },
    },
    [from.buffer],
  );
}
$('#animate').onclick = () => {
  if (!playing) clearTarget();
  play(!playing);
};
$('#cycle').onclick = () => cycle(!cycling);
$('#morph').oninput = () => cycle(false);
$('#save').onclick = () => {
  draw();
  const name = activeItem instanceof File ? activeItem.name.replace(/\.[^.]*$/, '') : activeItem;
  const compact = $('#format').value === 'share';
  const options = { compact, recipe: asset.recipe };
  const sourceAsset = asset;
  const exported = compact ? Math.min(lastCount, shareLimit(asset.recipe)) : lastCount;
  const field = viewer.snapshot({ progressiveLimit: exported });
  const job = new Worker(new URL('./save.worker.js', import.meta.url), { type: 'module' });
  saving = $('#save').disabled = true;
  $('#save').textContent = 'Packing…';
  const finish = (message) => {
    job.terminate();
    saving = false;
    $('#save').disabled = pending || !asset;
    $('#save').textContent = 'Save .asplat';
    if (!pending && sourceAsset === asset) status.textContent = message;
  };
  job.onerror = (e) => finish(e.message || 'Could not save snapshot.');
  job.onmessage = ({ data: { error, blob } }) => {
    if (error) return finish(error);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.asplat`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    finish(`${a.download} · ${exported.toLocaleString()} splats · ${(blob.size / 1000).toFixed(1)} kB`);
  };
  job.postMessage({ field, credit: credit(), options }, [field.buffer]);
};
$('#open').onclick = () => $('#file').click();
$('#file').onchange = (e) => {
  if (e.target.files.length) convert(e.target.files[0]);
  e.target.value = '';
};
window.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add('drag');
};
window.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove('drag');
};
window.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove('drag');
  if (e.dataTransfer.files.length) convert(e.dataTransfer.files[0]);
};
$('#spin').onclick = () => spin(!spinning);
$('#home').onclick = reset;
split.oninput = () => view((lastSplit = split.valueAsNumber));
for (const b of document.querySelectorAll('[data-split]'))
  b.onclick = () => view((lastSplit = +b.dataset.split));
for (const slider of [$('#size'), $('#mix')])
  slider.oninput = () => {
    $(`output[for="${slider.id}"]`).value = `${slider.value}%`;
    invalidate();
  };
function move(dx, dy, scale = 1) {
  yaw -= dx;
  pitch = clamp(pitch + dy, -1.55, 1.55);
  zoom = clamp(zoom * scale, 0.5, 7);
  invalidate();
}
const pointers = new Map();
let tap;
function ripple(x, y) {
  const visible = split.valueAsNumber / 100;
  if (!asset || visible === 1 || x < visible || x > 1 || y < 0 || y > 1) return;
  // The shared shader measures both axes in viewport-height units.
  pulse[0] = ((x - 0.5) * canvas.clientWidth) / canvas.clientHeight;
  pulse[1] = 0.5 - y;
  pulseStart = performance.now();
  invalidate();
}
function nearTap(e) {
  return tap?.pointerId === e.pointerId && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6;
}
function distance() {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
}
canvas.onpointerdown = (e) => {
  if (e.button || pointers.size >= 2) return;
  spin(false);
  tap = pointers.size ? null : e;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
};
canvas.onpointermove = (e) => {
  const old = pointers.get(e.pointerId);
  if (!old || nearTap(e)) return;
  tap = null;
  const before = pointers.size === 2 && distance();
  pointers.set(e.pointerId, e);
  if (before) move(0, 0, distance() / before);
  else move((e.clientX - old.clientX) * 0.008, (e.clientY - old.clientY) * 0.008);
};
function release(e) {
  pointers.delete(e.pointerId);
  if (tap?.pointerId === e.pointerId) tap = null;
}
canvas.onpointerup = (e) => {
  if (nearTap(e)) {
    const rect = canvas.getBoundingClientRect();
    ripple((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
  }
  release(e);
};
canvas.onpointercancel = canvas.onlostpointercapture = release;
canvas.onwheel = (e) => {
  tap = null;
  e.preventDefault();
  move(0, 0, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)));
};
canvas.onkeydown = (e) => {
  if (e.key === 'Enter') ripple(Math.max(0.5, split.valueAsNumber / 100), 0.5);
  const delta = {
    ArrowLeft: [-0.1, 0],
    ArrowRight: [0.1, 0],
    ArrowUp: [0, -0.1],
    ArrowDown: [0, 0.1],
    '+': [0, 0, 1.2],
    '=': [0, 0, 1.2],
    '-': [0, 0, 1 / 1.2],
  }[e.key];
  if (delta) {
    e.preventDefault();
    move(...delta);
  }
};
new ResizeObserver(() => {
  viewer.resize();
  invalidate();
}).observe(canvas);
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
convert(source.value);
