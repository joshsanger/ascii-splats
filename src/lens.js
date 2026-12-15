import { hash, ink, mix } from './print.js';

const cobalt = ink([[171,198,255], [64,133,255], [9,76,248], [0,43,206], [2,20,116]], 0.63);
const sunset = ink([[255,211,117], [255,163,40], [255,90,11], [225,44,6], [102,15,13]], 0.67);
const { sin, cos, abs, floor } = Math;

function ridge(x, seed) {
  let h = 0;
  for (let i = 1; i < 65; i *= 2) {
    const p = x * 4 * i;
    h += (mix(hash(floor(p), seed), hash(floor(p) + 1, seed), p - floor(p)) - 0.5) / i;
  }
  return h;
}

// Each vertical lens sees one of two views. Across the transition, adjacent
// lenses switch at different angles, like the striations in a flip print.
export function lens(grid, { time, x, amount }) {
  const { cols, rows } = grid;
  const radius = Math.min(cols, rows * 1.4) * 0.485;
  const tilt = x ?? -Math.cos(time * 0.65) * 0.84;
  const pitch = 1 + Math.round(4 * amount);
  for (let i = 0; i < cols; i++) {
    const u = (i + 0.5 - cols / 2) / (radius * (1 - 0.055 * tilt * tilt));
    const stripe = (i % pitch + 0.5) / pitch;
    const flip = tilt > u * 0.28 + (stripe - 0.5) * 0.84;
    const colors = flip ? sunset : cobalt;
    const px = (flip ? -u : u) + 0.06 * tilt;
    const sunX = px - 0.28, sunY = flip ? -0.32 : -0.44;
    const far = -0.15 - 0.48 * ridge(px, 3) - 0.24 * Math.exp(-(((px + 0.4) * 4) ** 2));
    const mid = 0.01 - 0.34 * ridge(px, 19) - 0.27 * Math.abs(px);
    const close = 0.2 - 0.34 * ridge(px, 56) - 0.5 * px * px;
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5 - rows / 2) * 1.4 / radius + 0.06 * tilt * u;
      if (u * u + v * v > 1) continue;
      const seed = hash(i, j), sky = v < 0.22;
      const sun = sunX * sunX + (v - sunY) ** 2 < 0.052;
      let tone, angle = 0, direction = 0.72;
      if (sky) {
        tone = flip ? 0.04 - v * 0.35 : 0.27 - 0.63 * v;
        tone += 0.035 * sin(v * 85 + time + u) + 0.06 * hash(j, 0);
        if (sun) {
          if (!flip || (sunX - 0.08) ** 2 + (v - sunY + 0.05) ** 2 > 0.042) continue;
        }
        if (!flip && seed > 0.981 && v < -0.25) continue;
        if (v > far || v > mid || v > close) {
          const peak = v > close ? close : v > mid ? mid : far;
          const shade = peak === close ? 0.84 : peak === mid ? 0.57 : 0.27;
          tone = shade + (v - peak) * 0.33 + 0.12 * sin(u * 77 - v * 55 + peak * 9) + 0.12 * seed;
          angle = -0.75 + 0.86 * sin(px * 12 + peak * 4);
          direction = 0.43;
        }
      } else {
        const wave = sin(v * 103 + time * 1.4 + u * 9) + sin(v * 142 - time + u * 4);
        const glint = abs(sunX + 0.08 * wave) < 0.08 + hash(j, 1) * 0.17;
        tone = 0.46 + 0.3 * v + 0.17 * wave + hash(j, 4) * 0.22;
        if (glint && seed + wave * 0.2 > 0.33) continue;
        if (glint) tone *= 0.4;
        angle = 0.15 * cos(22 * u - time + v * 15);
      }
      grid.mark(i, j, colors, tone + stripe * 0.1 - 0.05, angle, direction, tone * 0.77 + 0.21);
    }
  }
}
