import { depthOrder, randomStream } from './field.js';
import { luna } from './luna.js';
import { borealis } from './borealis.js';

const { sin, cos, pow, exp, sqrt, PI } = Math;
const tau = PI * 2;
const bell = (x) => exp(-x * x);

// Author each sculpture in a local frame measured in fractions of the
// viewport height. Preserve true depth rather than projecting to a postcard.
export function sculpture(id, aspect) {
  // Keep the original seeds independent of how many scenes precede each one.
  const rand = randomStream(id === 1 ? 1202 : id === 2 ? 2764 : 3545);
  const scale = id === 2 ? Math.min(0.88, aspect * 0.89) : Math.min(1, aspect * 1.5);
  const data = new Float32Array(16 * (id === 4 ? 195000 : 112000));
  let next = 0;
  function put(x, y, z, kind, r, g, b, a, sz, angle, stretch, t, phase) {
    const i = next;
    data[i] = x;
    data[i + 1] = y;
    data[i + 2] = z;
    data[i + 3] = kind;
    data[i + 4] = cos(angle);
    data[i + 5] = sin(angle);
    data[i + 6] = 0;
    data[i + 7] = sz;
    data[i + 8] = r;
    data[i + 9] = g;
    data[i + 10] = b;
    data[i + 11] = a;
    data[i + 12] = t;
    data[i + 13] = phase;
    data[i + 14] = rand();
    data[i + 15] = stretch;
    next += 16;
  }
  const jitter = () => rand() - 0.5;
  function jelly(cx, cy, depth, size, roll, phase, density) {
    const cr = cos(roll),
      sr = sin(roll),
      s = size * depth;
    function point(x, y, z, kind, r, g, b, a, sigma, angle, stretch, t) {
      put(
        cx * depth + (x * cr - y * sr) * s,
        cy * depth + (y * cr + x * sr) * s,
        depth + z * s,
        kind,
        r,
        g,
        b,
        a,
        sigma * s,
        angle + roll,
        stretch,
        t,
        phase,
      );
    }
    // Fluted translucent dome, rows of bright combs and a rippled skirt.
    for (let i = 0; i < 29000 * density; i++) {
      const u = rand() * tau,
        t = rand(),
        v = t * 1.84;
      const ribs = cos(16 * u + sin(3 * v) * 0.7);
      const edge = bell((t - 0.988) / 0.026),
        line = pow(0.5 + 0.5 * ribs, 10);
      const radius = 0.246 * sin(v) * (1 + 0.04 * ribs + 0.014 * sin(32 * u));
      const x = radius * cos(u),
        z = radius * sin(u);
      const y = 0.195 * cos(v) + 0.013 * cos(16 * u) * t ** 4 + 0.27 * z;
      const rim = pow(Math.abs(cos(u)), 10);
      const light =
        (0.17 + 0.66 * line + 0.45 * rim + 0.9 * edge + 0.5 * bell((t - 0.24) / 0.17)) *
        (0.55 + rand() * 0.65);
      point(
        x,
        y,
        z,
        4,
        0.05 + 0.46 * light + 0.32 * edge,
        0.23 + 0.88 * light,
        0.44 + 0.72 * light,
        0.25 + 0.36 * line + 0.32 * edge,
        0.0023 + rand() * 0.0028,
        u,
        1.42,
        t,
      );
    }
    // Visible amber organs behind the bell.
    for (let i = 0; i < 4100 * density; i++) {
      const u = rand() * tau,
        v = rand() * tau;
      const rad = 0.076 + 0.049 * sin(u * 4) + jitter() * 0.018;
      const k = rand();
      point(
        rad * cos(u),
        0.015 + 0.025 * sin(v) + jitter() * 0.023,
        rad * sin(u),
        4,
        1.15,
        0.38 + k * 0.5,
        0.24 + k * 0.44,
        0.66,
        0.0039,
        u,
        1.4,
        0.78,
      );
    }
    // Braided tendrils: long threads and wide, ruffled oral arms.
    for (let n = 0; n < 55; n++) {
      const arm = n < 8,
        u = n * 2.39996,
        extent = arm ? 0.46 + rand() * 0.21 : 0.28 + rand() * 0.59;
      const base = (arm ? 0.096 : 0.211) * (0.7 + 0.32 * rand());
      const steps = Math.floor((arm ? 1460 : 255) * density);
      for (let j = 0; j < steps; j++) {
        const t = j / steps,
          fan = sin(PI * t),
          k = u + t * 12;
        const frill = arm ? 0.037 * (1 - t * 0.73) : 0.003;
        const v = rand() * tau;
        const x =
          base * cos(u) * (1 - 0.57 * t) +
          0.053 * fan * sin(k) +
          0.102 * t * sin(4 * t + phase) +
          cos(v) * frill;
        const z = base * sin(u) + 0.046 * sin(k * 1.4) * t + frill * sin(v);
        const y = -0.037 - t * extent + 0.27 * z + frill * sin(v + k);
        const glow = (0.47 + 0.53 * cos(v + 8 * k)) * (1 - t * 0.77) + rand() * 0.27;
        const gold = n % 7 === 0;
        point(
          x,
          y,
          z,
          5,
          gold ? 1.3 : 0.05 + 0.35 * glow,
          0.23 + 0.7 * glow,
          gold ? 0.22 : 0.43 + 0.62 * glow,
          (arm ? 0.52 : 0.79) * (1 - t ** 3),
          (0.002 + rand() * 0.0015) * (1 - 0.53 * t),
          -1.5 + 0.58 * fan * cos(k),
          1.9,
          t,
        );
      }
    }
  }
  if (id === 4) {
    borealis(put, aspect);
    if (next > data.length) throw Error('Scene exceeds splat allocation');
    return depthOrder(data, next / 16);
  }
  if (id === 1) {
    const narrow = aspect < 0.92;
    jelly(-0.028 * scale, 0.126, 16, scale, 0.28, 0, 1);
    jelly(narrow ? 0.15 * aspect : 0.48 * scale, narrow ? 0.38 : 0.23, 33, scale * 0.38, -0.43, 3, 0.28);
    jelly(narrow ? -0.32 * aspect : -0.52 * scale, narrow ? -0.24 : -0.1, 27, scale * 0.46, 0.45, 1.8, 0.32);
    jelly(narrow ? 0.34 * aspect : 0.51 * scale, -0.29, 22, scale * 0.22, -0.24, 4.5, 0.14);
  } else if (id === 3) {
    luna(put, rand, aspect);
  } else {
    // Petal meshes sampled as radial veins. The inner whorl tips forward;
    // alternating lobes curl back, exposing the shaded side of each fold.
    const d = 17;
    for (let ring = 0; ring < 4; ring++) {
      const petals = [11, 9, 7, 5][ring];
      for (let n = 0; n < petals; n++) {
        const a = (n * tau) / petals + ring * 1.34 + 0.35;
        const len = (0.47 - ring * 0.092) * (0.86 + rand() * 0.19);
        for (let j = 0; j < 2630; j++) {
          const t = Math.sqrt(rand()),
            v = (Math.floor(rand() * 35) + rand() * 0.43) / 17.35 - 1;
          const width = Math.sin(t ** 1.35 * PI) ** 0.49;
          const r = 0.032 + len * t * (1 - 0.13 * v * v);
          const b = a + 0.34 * t + 0.14 * sin(t * 3 + ring) + v * width * (0.38 + ring * 0.065);
          const cup = sin(4 * t - 0.5) * 0.084 - 0.055 * v * v - 0.037 * cos(5 * v + t * 3);
          const x = r * cos(b),
            y = r * sin(b),
            z = 0.105 - 0.068 * ring + cup + 0.055 * sin(3 * b) * t;
          const vein = (0.5 + 0.5 * cos(34 * v + 3 * t)) ** 6;
          const edge = bell((t - 0.98) / 0.06) + 0.65 * bell((Math.abs(v) - 1) / 0.09);
          const light =
            (0.17 + 0.61 * t * t + 0.17 * vein + 0.2 * cos(5 * v + 3 * t) + 0.65 * edge) *
            (0.56 + rand() * 0.72);
          put(
            d * scale * x,
            d * scale * y,
            d * (1 + z * scale),
            7,
            0.16 + light * (1.04 + 0.3 * sin(a)),
            0.018 + 0.13 * light + 0.32 * edge,
            0.15 + 0.49 * light + 0.21 * cos(3 * a + ring) * light,
            0.79,
            d * scale * (0.0027 + rand() * 0.0022) * (1 - 0.125 * ring),
            b,
            1.56,
            t,
            a,
          );
        }
      }
    }
    for (let j = 0; j < 4300; j++) {
      const a = j * 2.39996,
        r = 0.061 * sqrt(rand()),
        k = rand();
      put(
        d * scale * r * cos(a),
        d * scale * r * sin(a),
        d * (1 - 0.235 * scale + sqrt(r) * 0.21 * scale),
        7,
        1.39,
        0.46 + 0.58 * k,
        0.13 + 0.56 * k,
        0.95,
        d * scale * (0.0013 + 0.0015 * k),
        a,
        1.12,
        0,
        a,
      );
    }
  }
  for (let i = 0; i < 5200; i++) {
    const z = 3 + rand() * 41,
      x = jitter() * (aspect + 0.54),
      y = jitter() * 1.53;
    const warm = id !== 1;
    put(
      x * z,
      y * z,
      z,
      3,
      id === 3 ? 0.66 : warm ? 1.17 : 0.39,
      0.64 + rand() * 0.35,
      id === 3 ? 0.28 : warm ? 0.49 : 1.1,
      0.15 + 0.59 * rand(),
      (0.00055 + 0.0027 * rand() ** 6) * z,
      0,
      1,
      rand(),
      0,
    );
  }
  // Append only after generating the original flower and dust: their seed
  // sequence, colors and silhouette remain identical to the first version.
  if (id === 2) {
    const tall = aspect < 0.92;
    const wide = tall ? 1 : aspect;
    const span = Math.min(1.45, Math.max(0.8, wide / 1.6));
    const fit = tall ? aspect : 1;
    // Loose calligraphic arcs. The broad scatter breaks them into clouds of
    // individual motes instead of drawing solid lines through the petals.
    const paths = [
      [-1.2, -0.06, -0.59, 0.76, -0.51, -0.31, 0.01, -0.14],
      [-1.15, 0.29, -0.72, -0.5, -0.46, 0.49, 0.03, 0.03],
      [-0.96, -0.47, -0.48, -0.61, -0.62, 0.35, 0.0, 0.15],
      [1.15, 0.39, 0.53, -0.53, 0.55, 0.32, -0.01, 0.15],
      [1.25, -0.36, 0.62, 0.36, 0.44, -0.58, 0.06, -0.11],
      [0.82, 0.61, 0.4, 0.1, 0.67, 0.06, 0.06, -0.09],
    ];
    for (let n = 0; n < paths.length; n++) {
      const curve = paths[n];
      const cubic = (axis, t) => {
        const s = 1 - t;
        return (
          s * s * s * curve[axis] +
          3 * s * s * t * curve[axis + 2] +
          3 * s * t * t * curve[axis + 4] +
          t * t * t * curve[axis + 6]
        );
      };
      const gold = n === 0 || n === 4;
      for (let j = 0; j < 2050; j++) {
        const t = rand(),
          z = 28 + 2.2 * n + 2 * jitter();
        const width = 0.006 + 0.082 * rand() ** 3 + 0.019 * (0.5 + 0.5 * cos(22 * t + n));
        const x = span * cubic(0, t) + width * jitter();
        const y = cubic(1, t) + width * (jitter() + jitter()) + 0.011 * sin(23 * t + n);
        const a = Math.atan2(cubic(1, t + 0.002) - cubic(1, t), span * (cubic(0, t + 0.002) - cubic(0, t)));
        const light = rand() ** 4,
          alpha = (0.14 + 0.66 * light) * (0.86 - 0.47 * t);
        put(
          (tall ? y * fit : x) * z,
          (tall ? -x : y) * z,
          z,
          11,
          gold ? 1.33 : 0.82,
          gold ? 0.61 + 0.27 * light : 0.26 + 0.36 * light,
          gold ? 0.31 : 1.22,
          alpha,
          z * (0.00062 + light * 0.00124),
          tall ? a - PI / 2 : a,
          1.6,
          t,
          n,
        );
      }
    }
    for (let j = 0; j < 680; j++) {
      const x = jitter() * (aspect + 0.55),
        y = jitter() * 1.42,
        z = 24 + rand() * 24;
      const gold = rand() < 0.61;
      const s = rand() ** 3;
      put(
        x * z,
        y * z,
        z,
        12,
        1.33,
        gold ? 0.66 : 0.26,
        gold ? 0.24 : 1.14,
        (0.16 + rand() * 0.43) * (1 - 0.66 * s),
        (0.001 + 0.016 * s) * z,
        rand() * tau,
        1.03,
        rand(),
        rand() * 7,
      );
    }
  }
  if (next > data.length) throw Error('Scene exceeds splat allocation');
  return depthOrder(data, next / 16);
}
