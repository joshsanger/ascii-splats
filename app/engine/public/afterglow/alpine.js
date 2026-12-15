import { field, mix, scale, noise, hash, tau, smooth } from '../cinema/field.js';
import { fir, range } from '../cinema/landscape.js';

const { sin, cos, abs, exp, sqrt, hypot, max, min } = Math;
const bell = (x) => exp(-x * x);
const ice = [0.19, 0.48, 0.75],
  moon = [0.54, 0.85, 1.05],
  ink = [0.016, 0.024, 0.055];
const honey = [1.46, 0.52, 0.11],
  lamp = [1.71, 1.23, 0.63];
const angle = 0.53,
  A = cos(angle),
  B = sin(angle);

// Local X spans the gable. Z runs from the porch to the back window.
// Every face and detail is sampled in the same rigid frame, in world units.
function lodge({ dot, rand }) {
  function mark(x, y, z, r, c, stretch = 1.23, tilt = 0, az = 0, kind = 18, alpha = 1, t = 0) {
    dot(kind, A * x + B * z, y, A * z - B * x, r, c, alpha, t, 1, stretch, tilt, 0, az - angle);
  }
  function beam(a, b, r, c) {
    const [dx, dy, dz] = b.map((v, i) => v - a[i]);
    const n = Math.ceil(hypot(dx, dy, dz) / (1.38 * r));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      mark(
        a[0] + dx * t,
        a[1] + dy * t,
        a[2] + dz * t,
        r,
        c,
        1.47,
        Math.atan2(dy, hypot(dx, dz)),
        Math.atan2(dz, dx),
      );
    }
  }
  // Courses of rounded timber. End grain projects past the corners.
  for (const side of [-1, 1])
    for (const gable of [true, false]) {
      const extent = gable ? 0.67 : 0.84,
        depth = gable ? 0.84 : 0.67;
      function face(x, y, d, r, c, stretch = 1.18, tilt = 0, kind = 18, alpha = 1) {
        const a = side * (depth + d);
        mark(gable ? x : a, y, gable ? a : x, r, c, stretch, tilt, gable ? 0 : Math.PI / 2, kind, alpha);
      }
      for (let j = 0; j < (gable ? 18 : 10); j++) {
        const y = j * 0.079 + 0.025,
          half = extent - (j >= 10 ? (j - 9.6) * 0.081 : 0);
        for (let i = -half; i < half + 0.003; i += 0.029) {
          const glow = bell((y - 0.42) * 3.9) * (0.57 + 0.43 * cos(i * 15));
          const wood = mix([0.245, 0.097, 0.069], [0.85, 0.29, 0.054], glow * 0.53);
          for (let k = -1; k <= 1; k++) {
            const val = (0.54 + 0.31 * hash(j, 5) + 0.24 * rand()) * (k === 0 ? 1.26 : k < 0 ? 0.49 : 0.92);
            face(i, y + k * 0.025, k === 0 ? 0.016 : 0.001, 0.023, scale(wood, val), 1.42);
          }
        }
        if (j < 10) for (const edge of [-1, 1]) face(edge * extent, y, 0.052, 0.034, [0.37, 0.157, 0.062]);
      }
      function window(x, y, w, h) {
        const nx = Math.ceil(w / 0.016),
          ny = Math.ceil(h / 0.016);
        for (let i = -nx; i <= nx; i++)
          for (let j = -ny; j <= ny; j++) {
            const frame = abs(i) === nx || abs(j) === ny || i === 0 || j === 2;
            face(
              x + (i * w) / nx,
              y + (j * h) / ny,
              frame ? 0.066 : 0.044,
              0.013,
              frame ? [0.21, 0.065, 0.026] : mix(honey, lamp, 0.35 + 0.38 * rand() + (0.25 * j) / ny),
            );
          }
        for (const sign of [-1, 1]) {
          for (let u = -w - 0.03; u < w + 0.04; u += 0.019)
            face(x + u, y + sign * (h + 0.021), 0.085, 0.016, sign < 0 ? moon : [0.46, 0.18, 0.062]);
          for (let u = -h; u < h; u += 0.022)
            face(x + sign * (w + 0.013), y + u, 0.08, 0.015, [0.33, 0.116, 0.043], 1.47, 1.57);
        }
        face(x, y, 0.117, w * 1.49, [1.51, 0.418, 0.048], 1.28, 0, 25, 0.31);
      }
      for (const x of gable ? [-0.4, 0.4] : [-0.49, 0, 0.49]) window(x, 0.435, 0.111, 0.158);
      if (gable) {
        window(0, 1.006, 0.103, 0.119);
        if (side > 0) window(0, 0.435, 0.112, 0.159);
        else {
          for (let i = -8; i <= 8; i++)
            for (let j = 0; j <= 32; j++)
              face(
                i * 0.018,
                j * 0.019,
                0.053,
                0.017,
                abs(i) === 8 || j === 32
                  ? [0.67, 0.241, 0.052]
                  : scale([0.08, 0.055, 0.074], 0.69 + 0.43 * hash(i, 2)),
              );
          face(0.096, 0.302, 0.098, 0.023, lamp);
          face(0, 0.684, 0.126, 0.042, lamp);
          face(0, 0.684, 0.139, 0.17, honey, 1, 0, 25, 0.45);
        }
      }
    }
  // Both sloping surfaces, eave boards, icicles and the ridge cap.
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 35; i++)
      for (let j = 0; j <= 68; j++) {
        const x = (side * 0.795 * i) / 35,
          z = -1 + (j * 2) / 68,
          y = 1.537 - abs(x) * 1.033;
        const s = 0.44 + 0.46 * noise(x * 8, z * 2) + 0.16 * rand() + 0.18 * noise(x * 4, z * 18);
        const shadow = 1 - 0.59 * bell((x - 0.285) * 6) * bell((z - 0.23) * 5);
        mark(
          x,
          y + 0.025 * s,
          z,
          0.026,
          scale(side === 1 ? [0.29, 0.65, 0.86] : [0.205, 0.35, 0.722], s * shadow),
          1.4,
          0,
          Math.PI / 2,
        );
      }
    for (const end of [-1, 1]) {
      beam([0, 1.468, end], [side * 0.808, 0.642, end], 0.034, [0.24, 0.086, 0.047]);
      beam([0, 1.542, end], [side * 0.808, 0.716, end], 0.034, moon);
    }
    beam([side * 0.805, 0.669, -1], [side * 0.805, 0.669, 1], 0.035, ink);
    beam([side * 0.805, 0.721, -1], [side * 0.805, 0.721, 1], 0.031, moon);
    for (let i = 0; i < 24; i++) {
      const z = rand() * 2 - 1;
      beam([side * 0.812, 0.718, z], [side * 0.812, 0.657 - 0.12 * rand() ** 2, z], 0.009, ice);
    }
  }
  beam([0, 1.56, -1], [0, 1.56, 1], 0.034, moon);
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 5; k++)
      beam(
        [-0.27, 0.112 - 0.04 * j, -0.94 - 0.116 * j - 0.023 * k],
        [0.27, 0.112 - 0.04 * j, -0.94 - 0.116 * j - 0.023 * k],
        0.022,
        k === 4 ? moon : [0.24, 0.117, 0.066],
      );
  // Short porch rails, cross pieces and posts.
  for (const side of [-1, 1]) {
    for (const z of [-1.31, -0.95])
      beam([side * 0.287, 0, z], [side * 0.287, 0.352, z], 0.027, [0.24, 0.105, 0.067]);
    beam([side * 0.287, 0.34, -1.34], [side * 0.287, 0.34, -0.9], 0.024, moon);
  }
  for (let i = 0; i < 27; i++)
    for (let j = 0; j < 32; j++) {
      const a = (tau * j) / 32,
        r = (i >= 24 ? 0.139 : 0.114) / max(abs(cos(a)), abs(sin(a)));
      mark(
        0.29 + r * cos(a),
        1.13 + i * 0.025,
        0.21 + r * sin(a),
        0.022,
        i === 26 ? moon : scale([0.165, 0.105, 0.132], (0.78 - 0.42 * cos(a)) * (i % 3 ? 0.9 : 0.41)),
      );
    }
  for (let i = 0; i < 1150; i++) {
    const t = rand(),
      a = rand() * tau,
      r = (0.062 + 0.36 * t) * sqrt(rand());
    mark(
      0.29 - 1.16 * t * t + r * cos(a),
      1.8 + 1.45 * t,
      0.21 + r * sin(a),
      0.035 + 0.055 * t,
      [0.52, 0.61, 0.79],
      1.38,
      0.81,
      0,
      19,
      0.117 * (1 - t),
      t,
    );
  }
}

function pass(scene) {
  const { dot, rand } = scene;
  // The shoreline is a height transition, with rock shelves and a snowbank
  // around the foundation. The path and window spill use cabin coordinates.
  const shore = (x, z) =>
    hypot((x + 4.6) * 0.84, z * 0.58) - 2.93 + 0.22 * sin(2 * z + 0.8 * x) + 0.18 * noise(x * 3, z * 2);
  function height(x, z) {
    const r = hypot(x, z);
    const drift =
      smooth((r - 1.25) * 0.6) *
      (0.45 * noise(x * 0.67, z * 0.51) + 0.096 * noise(x * 3, z * 2) + 0.12 * cos(z * 1.42));
    return -0.163 + smooth((shore(x, z) + 0.18) * 2.8) * (0.15 + drift + max(0, r - 8) * 0.093);
  }
  const trees = [];
  for (let i = 0; i < 192; i++) {
    const a = rand() * tau,
      r = 12.6 + rand() * 3.15;
    trees.push([r * sin(a), r * cos(a), 0.84 + 1.61 * rand(), 0]);
  }
  for (let i = 0; i < 51; i++) {
    const a = (i * tau) / 51,
      r = 12.3 + rand() * 2.5;
    trees.push([r * sin(a), r * cos(a), 1.25 + 1.52 * rand(), 1]);
  }
  trees.push(
    [2.41, 1.23, 2.64, 2],
    [3.35, 0.45, 3.56, 2],
    [1.78, 2.43, 1.87, 2],
    [-1.93, 2.85, 2.06, 2],
    [-2.67, 3.49, 2.74, 2],
    [4.21, -2.45, 2.82, 2],
    [-6.31, -2.9, 2.7, 2],
    [-5.89, -3.62, 1.96, 2],
    [3.37, -3.01, 2.1, 2],
  );
  for (const [x, z, h, detail] of trees) {
    if (shore(x, z) < 0.19) continue;
    const y = height(x, z);
    fir(scene, x, y - 0.12, z, h, detail);
    dot(16, x, y + 0.019, z, h * 0.109, ink, 0.67, 0, 1, 1.36);
  }
  for (let r = 0.32; r < 16;) {
    const step = 0.041 + 0.015 * r;
    const cols = Math.ceil((tau * r) / step);
    for (let i = 0; i < cols; i++) {
      const a = ((i + 0.56 * rand()) * tau) / cols,
        d = r + 0.47 * rand() * step;
      const x = d * sin(a),
        z = d * cos(a),
        y = height(x, z),
        bank = shore(x, z);
      const grain = 0.74 + 0.48 * rand();
      if (bank < -0.16) {
        const ripple = noise(x * 1.4, z * 15);
        const c = mix([0.018, 0.043, 0.126], [0.035, 0.35, 0.346], 0.61 * ripple);
        dot(17, x, y, z, step * 0.66, scale(c, grain), 0.97, min(0.64, -bank * 0.184), ripple, 1.89);
      } else {
        const u = A * x - B * z,
          v = B * x + A * z;
        const halo = bell(max(0, abs(u) - 0.6) * 2.3) * bell(max(0, abs(v) - 0.79) * 1.97);
        const path = bell((u - 0.46 * sin(v + 1)) * 3.8) * smooth(-v) * smooth(v + 6);
        const spill = halo * (0.69 + 0.29 * cos(15 * u) * cos(v * 7)) + 0.16 * path * halo;
        const drift = height(x + 0.09, z) - y;
        const bright =
          (0.38 + 0.62 * noise(x * 1.31, z * 1.61) + 1.8 * drift + 0.31 * path + 0.34 * bell(bank * 6)) *
          grain;
        const snow = scale(ice, bright * (0.72 - 0.43 * smooth((r - 2) / 6)));
        dot(16, x, y, z, step * 0.76, mix(snow, honey, spill * 0.93), 1, 0, 1, 1.24, 0, 0, -a);
      }
    }
    r += step;
  }
  for (let i = 0; i < 26; i++) {
    const v = -1.49 - 0.144 * i,
      u = 0.46 * sin(v + 1) + (i % 2 ? 0.069 : -0.069);
    const x = u * A + v * B,
      z = v * A - u * B;
    dot(16, x, height(x, z) + 0.041, z, 0.038, ink, 0.92, 0, 1, 1.79, 0, 0, 1.57 - angle - 0.4 * cos(v + 1));
  }
}

function heavens({ dot, rand }) {
  for (let i = 0; i < 13700; i++) {
    const a = rand() * tau,
      y = rand() * 0.97,
      r = 108 * sqrt(1 - y * y);
    dot(
      15,
      r * sin(a),
      y * 108,
      r * cos(a),
      0.05 + 0.16 * rand() ** 9,
      [0.79, 0.91, 1.18],
      0.32 + 0.68 * rand(),
    );
  }
  for (let band = 0; band < 2; band++) {
    const cols = band ? 1470 : 2480;
    for (let i = 0; i < cols; i++) {
      const a = tau * ((i + rand() * 0.72) / cols - 0.5);
      const fold = sin(a * 7 + 0.65) + 0.36 * sin(a * 13 - 0.23);
      const dir = a + 0.074 * sin(9 * a + 1) + 0.015 * sin(19 * a);
      const r = band ? 78 + 6 * cos(a * 6) : 54 + 8 * fold;
      const base = band
        ? 0.235 - 0.054 * cos(6 * a + 0.8) + 0.04 * sin(a * 11)
        : 0.304 + 0.091 * fold + 0.042 * sin(3 * a - 2.1);
      const height = (band ? 0.28 : 0.44) * (0.61 + 0.24 * cos(a * 11) + 0.41 * rand());
      const glow = (band ? 0.34 : 0.92) * (0.36 + 0.68 * rand()) * (0.78 + 0.24 * sin(a * 22));
      for (let j = 0; j < 21; j++) {
        const t = (j + rand()) / 21,
          h = t ** 1.55,
          violet = smooth((t - 0.32) * 1.34);
        const theta = dir - 0.055 * h + 0.004 * (rand() - 0.5);
        dot(
          14,
          r * sin(theta),
          r * (base + height * h + 0.021 * (rand() - 0.5)),
          r * cos(theta),
          r * (0.0028 + 0.0033 * t),
          [0.064 + 0.41 * violet, 0.97 - 0.74 * violet, 0.55 + 0.49 * violet],
          min(1, glow * (0.46 + 0.49 * sin(t * Math.PI)) * (1 - t ** 1.6)),
          t,
          a + band * 2,
          1.95 + 3.26 * t,
          1.73,
          0,
          -theta,
        );
      }
    }
  }
  for (let i = 0; i < 3600; i++)
    dot(
      24,
      (rand() - 0.5) * 28,
      rand() * 9,
      (rand() - 0.5) * 28,
      0.006 + 0.013 * rand(),
      moon,
      0.14 + 0.48 * rand(),
      rand(),
      rand(),
    );
}

export function alpine() {
  const scene = field(14279);
  lodge(scene);
  pass(scene);
  range(scene, true);
  heavens(scene);
  return scene.finish(false);
}
