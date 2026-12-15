import { clamp, ink } from './print.js';

const graphite = ink([[180, 179, 172], [96, 95, 90], [42, 41, 39], [13, 13, 12], [0, 0, 0]], 0.46);
const { sin, cos, exp, abs } = Math;
const skew = 0.55;

function surface(x, z, state) {
  const { time, amount, drops } = state;
  const r = Math.sqrt((x + 0.4) ** 2 + (z - 0.11) ** 2);
  let h = 0.54 * cos(15 * r - time * 2.6) * exp(-1.3 * r) + 0.12 * sin(6 * x - 4 * z + time) + 0.1 * cos(6 * z - time);
  for (const drop of drops) {
    const age = time - drop.start;
    const d = Math.sqrt((x - drop.x) ** 2 + (z - drop.z) ** 2);
    const wave = 17 * (d - age * 0.7);
    h += 0.57 * cos(wave) * exp(-0.009 * wave * wave - age * 0.8);
  }
  return h * (0.18 + 0.43 * amount) * clamp((1.46 - Math.hypot(x, z)) * 2.3);
}

// The same projection is used for picking the undisturbed water plane.
function scale({ cols, rows }) { return Math.min(cols * 0.35, rows * 1.4 * 0.54); }
export function dropAt(grid, state, u, v) {
  state.drops.push({
    x: clamp((u - 0.5) * grid.cols / scale(grid), -1.2, 1.2),
    z: clamp((v - 0.5) * grid.rows * 1.4 / scale(grid) / skew, -1.2, 1.2),
    start: state.time,
  });
  state.drops = state.drops.slice(-8);
}

export function ripple(grid, state) {
  const { cols, rows } = grid;
  const s = scale(grid);
  state.drops = state.drops.filter(drop => state.time - drop.start < 4.5);
  // Plot each column from back to front, filling the visible faces between
  // scanlines. Foreshortened rows pack into darker bands of glyphs.
  const heights = new Float32Array(Math.ceil(s * 2.8));
  for (let i = 0; i < cols; i++) {
    const x = (i + 0.5 - cols / 2) / s;
    let previous;
    for (let k = 0; k < s * 2.8; k++) {
      const z = k / s - 1.4;
      if (abs(x * 0.85 + z * 0.526) > 1 || abs(z * 0.85 - x * 0.526) > 1) {
        heights[k] = NaN;
        continue;
      }
      const h = surface(x, z, state);
      const y = rows / 2 + (z * skew - h) * s / 1.4;
      const slope = Number.isNaN(heights[k]) ? 0 : (h - heights[k]) * s;
      heights[k] = h;
      const step = y - (previous ?? y - 1);
      const shade = clamp(0.4 + 0.28 * slope - h * 0.65 + 0.24 * step + 0.11 * cos(k * 1.5));
      const end = Math.min(rows - 1, Math.floor(y));
      const begin = Math.max(0, Math.min(end, Math.floor(previous ?? y) + 1));
      if (end >= 0) {
        for (let j = begin; j <= end; j++) {
          grid.mark(i, j, graphite, shade, Math.atan(slope), 0.83, shade * 0.95 + 0.03);
        }
      }
      previous = y;
    }
  }
}

let audio;
export function chime(u, v) {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19];
  const frequency = 220 * 2 ** (scale[Math.floor(clamp(u, 0, 0.999) * scale.length)] / 12);
  const now = audio.currentTime;
  for (const ratio of [1, 2, 3.01]) {
    const voice = audio.createOscillator(), env = audio.createGain();
    voice.frequency.value = frequency * ratio;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime((0.1 - v * 0.05) / (ratio ** 2), now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2 / ratio);
    voice.connect(env).connect(audio.destination);
    voice.start(now); voice.stop(now + 2 / ratio);
  }
}
