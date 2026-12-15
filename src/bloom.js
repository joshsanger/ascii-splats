import { ink, TAU, clamp } from './print.js';

const violet = ink([[229, 160, 255], [193, 91, 255], [141, 41, 244], [81, 7, 201], [31, 0, 81]], 0.68);
const { sin, cos, abs, pow } = Math;

// Fold polar space into tapered, overlapping petals. Each ring has its own
// phase, so turning the outer ring opens up new patterns near the centre.
export function bloom(grid, { time, x, y, amount }) {
  const { cols, rows } = grid;
  const size = Math.min(cols, rows * 1.4) * 0.49;
  const folds = 6 + Math.round(amount * 12);
  const twist = 0.46 * sin(time * 0.42) + y * 1.45;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i + 0.5 - cols / 2) / size, v = (j + 0.5 - rows / 2) * 1.4 / size;
    const r = Math.sqrt(u * u + v * v);
    if (r > 1) continue;
    const a = Math.atan2(v, u);
    let tone, angle = a;
    for (let n = 0; n < 7; n++) {
      const radius = pow(0.78, n) * (0.95 + 0.05 * cos(n * 1.6 - time));
      const p = r / radius;
      if (p > 1) break;
      const phase = a + x * (1 + n * 0.1) + twist * r + 0.09 * time + 0.23 * n + 0.13 * sin(time + n * 1.5);
      const side = ((phase * folds / TAU + 30.5) % 1 - 0.5) * 2;
      const d = 1 - p - 0.43 * pow(abs(side), 1.75);
      if (d < 0) continue;
      const vein = sin(58 * d + 4 * cos(side * 5));
      tone = 0.04 + 1.45 * Math.sqrt(d) - side * 0.39 + 0.09 * vein + 0.08 * sin(23 * side + 6 * p);
      if (d < 0.018) tone = 0.82;
      angle = -a + side * 0.65 + twist * r;
    }
    if (r < 0.095) tone = 0.12 + r * 8 + 0.12 * cos(a * folds);
    if (tone !== undefined) grid.mark(i, j, violet, clamp(tone), angle, 0.61, 0.24 + tone * 0.78);
  }
}
