import { noise, mix, scale, tau, smooth, clamp } from './field.js';
const { sin, cos, abs, exp, max, min, sqrt } = Math;

// A continuous annular height field. The displaced ridgeline and gullies
// change radius as well as elevation. Normals come from adjacent samples.
export function range({ dot, rand }, winter) {
  const columns = winter ? 1520 : 1060,
    rows = winter ? 74 : 48;
  const center = winter ? 0 : 160 / tau;
  const start = winter ? 10 : 34,
    span = winter ? 25 : 34;
  const heights = new Float32Array(columns * rows);
  const rough = (x, y) => noise(x, y) - 0.5;
  for (let i = 0; i < columns; i++) {
    const a = (tau * i) / columns,
      x = sin(a),
      z = cos(a);
    const ridge = 0.54 + 0.26 * rough(6 * x, 6 * z) + 0.11 * sin(7 * a);
    const summit = 1 - abs(sin(11 * a + 0.7 * sin(8 * a) + 1.03));
    const height =
      (winter ? 5.6 : 9.5) *
      (0.83 +
        0.65 * summit +
        0.44 * rough(x * 7, z * 7) +
        0.27 * rough(x * 39, z * 39) +
        0.13 * rough(x * 91, z * 91));
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1),
        d = t - ridge;
      const u = x * (21 + t * 10),
        v = z * (21 + t * 10);
      const folds = abs(rough(u, v)) + 0.59 * abs(rough(u * 2.7, v * 2.7)) + 0.22 * abs(rough(u * 6, v * 6));
      heights[i * rows + j] =
        (winter ? -0.23 : -7) +
        max(0, 1 - abs(d) * 1.74) * height * (1.23 - 0.69 * folds) +
        0.36 * rough(u * 7, v * 7);
    }
  }
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const index = i * rows + j,
        y = heights[index];
      const a = (tau * (i + 0.37 * (rand() - 0.5))) / columns,
        r = start + (span * (j + 0.31 * (rand() - 0.5))) / (rows - 1);
      const x = sin(a) * r,
        z = cos(a) * r;
      const sx =
        ((heights[((i + 1) % columns) * rows + j] - heights[((i + columns - 1) % columns) * rows + j]) *
          columns) /
        (2 * tau * r);
      const sz =
        ((heights[i * rows + min(rows - 1, j + 1)] - heights[i * rows + max(0, j - 1)]) * rows) / (2 * span);
      const sun = clamp((0.57 - 0.86 * sx - 0.41 * sz) / sqrt(1 + sx * sx + sz * sz));
      const snow = smooth((y - (winter ? 1.7 : 1.1)) * 0.41 + rough(x, z) * 0.52);
      const shade = winter
        ? mix([0.019, 0.042, 0.108], [0.096, 0.21, 0.45], snow)
        : mix([0.084, 0.059, 0.163], [0.48, 0.215, 0.32], snow);
      const lit = winter
        ? mix([0.046, 0.112, 0.21], [0.54, 0.86, 1.11], snow)
        : mix([0.25, 0.124, 0.274], [1.1, 0.62, 0.46], snow);
      const c = scale(mix(shade, lit, sun ** 1.45), 0.72 + 0.41 * rand());
      const size = max(((r * tau) / columns) * 0.94, (span / rows) * 0.49);
      dot(
        winter ? 13 : 41,
        x,
        y,
        z + center,
        size,
        c,
        1,
        1 - j / rows,
        1,
        1.56,
        Math.atan(sz),
        0,
        Math.PI / 2 - a,
      );
    }
}

// Each whorl rotates around an actual trunk. Forks carry short lateral
// sprays on both sides with a second layer of snow along the upper face.
export function fir({ dot, rand }, x, y, z, h, detail, winter = true) {
  const tiers = [6, 10, 15][detail],
    arms = [5, 7, 9][detail];
  const color = winter ? [0.008, 0.032, 0.056] : [0.031, 0.024, 0.068];
  const kind = winter ? 26 : 41;
  const width = (0.17 + rand() * 0.085) * h;
  const turn = rand() * tau;
  const size = h / [19, 35, 57][detail];
  for (let i = 0; i < tiers * 2; i++)
    dot(kind, x, y + (h * i) / (2 * tiers), z, size * 1.14, color, 1, x, z, 2.45, 1.57);
  for (let j = 0; j < tiers; j++) {
    const t = (j + 0.6) / tiers,
      top = y + h * (1 - 0.83 * t);
    for (let b = 0; b < arms; b++) {
      const a = turn + j * 2.4 + ((b + rand() * 0.45) * tau) / arms,
        dx = cos(a),
        dz = sin(a);
      const reach = width * (0.12 + 0.88 * t) * (0.65 + 0.52 * rand());
      const n = 2 + Math.floor(t * [2, 5, 9][detail]);
      const moon = 0.47 + 0.41 * dx - 0.24 * dz;
      for (let i = 1; i <= n; i++) {
        const u = i / n,
          dist = u * reach,
          px = x + dx * dist,
          pz = z + dz * dist;
        const py = top - reach * (0.34 * u + 0.23 * sin(u * 2.6)) + size * (rand() - 0.5);
        const angle = -0.82 + 0.9 * u;
        dot(kind, px, py, pz, size * 1.42, scale(color, 0.44 + rand()), 1, x, z, 1.81, angle, 0, a);
        if (detail === 2 && i > 1) {
          const fork = size * (i % 2 ? 1 : -1) * (1.2 + rand());
          dot(
            kind,
            px - dz * fork,
            py - size,
            pz + dx * fork,
            size,
            color,
            1,
            x,
            z,
            1.76,
            -0.74,
            0,
            a + Math.sign(fork) * 0.83,
          );
        }
        if (rand() > 0.32) {
          const lit = (0.21 + 0.76 * u) * (0.36 + 0.63 * rand()) * (0.33 + 0.74 * moon);
          const tint = winter ? scale([0.35, 0.72, 0.92], lit) : scale([0.26, 0.104, 0.19], lit * 0.84);
          dot(kind, px, py + size * 1.14, pz, size * 0.92, tint, 1, x, z, 1.65, angle, 0, a);
        }
      }
    }
  }
}
