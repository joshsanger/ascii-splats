import { polarSky } from './polar-sky.js';

// Coordinates are fractions of the home view's height. The aurora, crags
// and near treeline occupy separate depth ranges for the orbit camera.
const { sin, cos, abs, floor, exp, PI } = Math;
const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const summits = [
  // centre, altitude, west and east gradients, direction of the dividing ridge
  [-1.08, 0.058, 1, 0.81, 0.12],
  [-0.79, -0.017, 0.85, 1.14, -0.32],
  [-0.632, 0.022, 1.5, 0.87, 0.21],
  [-0.475, -0.035, 0.72, 1.31, 0.1],
  [-0.37, -0.034, 1.76, 0.84, 0.13],
  [-0.247, 0.016, 0.94, 1.36, 0.05],
  [-0.139, 0.119, 1.34, 1.63, -0.22],
  [-0.077, 0.024, 1.74, 1.24, 0.18],
  [0.026, -0.055, 1.83, 0.88, -0.12],
  [0.174, -0.09, 0.9, 1.16, 0.11],
  [0.285, 0.008, 1.29, 0.93, -0.11],
  [0.377, 0.064, 0.82, 1.32, 0.17],
  [0.432, -0.001, 1.36, 0.96, 0.04],
  [0.594, -0.055, 1, 0.74, -0.24],
  [0.78, 0.038, 1.36, 1.13, 0.1],
  [1.12, 0.025, 1.1, 1.18, 0.23],
];

export function borealis(put, aspect) {
  const span = Math.min(1.34, Math.max(0.43, aspect / 1.6));
  const { rand, width, jitter, table } = polarSky(aspect, put);
  function noise(x, y = 0) {
    const i = floor(x),
      j = floor(y),
      k = i + 137 * j;
    return mix(
      mix(table[k & 4095], table[(k + 1) & 4095], x - i),
      mix(table[(k + 137) & 4095], table[(k + 138) & 4095], x - i),
      y - j,
    );
  }
  function crags(x) {
    return (
      0.044 * noise(x * 19) +
      0.029 * noise(x * 43) +
      0.018 * noise(x * 92) +
      0.011 * noise(x * 176) +
      0.006 * noise(x * 313)
    );
  }
  // Long, folded curtains. Sample each ray vertically, with a sharp green
  // lower hem and a much softer violet crown. Wind moves whole rays together.
  for (let band = 0; band < 2; band++) {
    const cols = band ? 680 : 1120;
    for (let i = 0; i < cols; i++) {
      const u = width * ((i + 0.93 * jitter()) / cols - 0.5);
      const k = u / span;
      const fold = sin(k * 7.4 + 0.54) + 0.36 * sin(k * 13.2 - 0.23);
      const x = u + span * (band ? 0.049 * sin(k * 15 + 1) : 0.071 * sin(9 * k + 1) + 0.017 * sin(19 * k));
      const base = band
        ? 0.164 - 0.058 * cos(k * 5.7 + 0.8) + 0.04 * sin(11 * k)
        : 0.222 + 0.081 * fold + 0.046 * sin(k * 3.2 - 2.1);
      const z = band ? 77 + 6 * sin(6 * k) : 56 + 7 * fold;
      const height = (band ? 0.23 : 0.34) * (0.71 + 0.22 * cos(k * 11) + 0.32 * rand());
      const glow =
        (band ? 0.35 : 0.95) * (0.46 + 0.48 * rand() + 0.37 * noise(95 * k)) * (0.82 + 0.18 * sin(22 * k));
      for (let row = 0; row < 22; row++) {
        const t = (row + rand()) / 22,
          h = t ** 1.55;
        const violet = clamp((t - 0.36) * 2.4);
        const px = x + (x * 0.14 - 0.063) * h + 0.004 * jitter();
        const py = base + height * h + (0.012 + 0.035 * rand() ** 3) * jitter();
        const alpha = glow * (0.46 + 0.48 * sin(t * PI)) * (1 - t ** 1.6);
        put(
          px * z,
          py * z,
          z,
          14,
          0.06 + 0.39 * violet,
          0.97 - 0.74 * violet,
          0.56 + 0.48 * violet,
          clamp(alpha * 0.84),
          z * (0.0022 + 0.0027 * t),
          Math.atan2(height, x * 0.14 - 0.063),
          1.9 + 3.3 * t,
          t,
          u + band * 2,
        );
      }
    }
  }
  // A distant, hazy divide visible through the lower passes.
  const gap = Math.sqrt(width / 2.68);
  for (let x = -width / 2; x < width / 2; x += 0.007 * gap) {
    const u = x / span,
      top = -0.057 + 0.055 * noise(u * 7, 52) + crags(u + 6);
    for (let y = top; y > -0.315; y -= 0.008 * gap) {
      const z = 38 + 1.7 * noise(u * 8),
        rim = exp((y - top) * 22);
      put(
        x * z,
        y * z,
        z,
        13,
        0.042 + 0.1 * rim,
        0.081 + 0.18 * rim,
        0.19 + 0.23 * rim,
        0.98,
        0.0066 * gap * z,
        0,
        1.16,
        0,
        0,
      );
    }
  }
  // Fan rock strata down from asymmetric summits. A broken, meandering
  // knife edge separates the green-lit snow face from the blue shadow face.
  const step = 0.00445 * gap;
  for (let x = -width / 2; x < width / 2; x += step) {
    const u = x / span;
    let peak,
      top = -Infinity;
    for (const p of summits) {
      const h = p[1] - abs(u - p[0]) * (u < p[0] ? p[2] : p[3]);
      if (h > top) {
        peak = p;
        top = h;
      }
    }
    top += crags(u);
    const [cx, alt, , , lean] = peak;
    for (let y = top; y > -0.58; y -= step) {
      const d = Math.max(0, alt - y),
        v = u - cx;
      const ridge = v - (lean - 0.34) * d + 0.047 * noise(d * 13, cx * 71) + 0.019 * noise(d * 54, cx * 53);
      const fan = ridge / (0.065 + d);
      const strata =
        0.51 * noise(fan * 8, d * 9) + 0.31 * noise(fan * 23, d * 15) + 0.22 * noise(fan * 54, d * 39);
      const lit = clamp(0.5 + ridge * 68 + strata * 2.3);
      const frost = clamp(1.22 - 4.6 * d + strata * 3.4 + noise(u * 29, y * 45) * 0.8);
      const rim = exp((y - top) * 120);
      const light = (0.09 + 0.93 * lit) * (0.135 + 0.865 * frost) * (0.91 + 0.52 * strata + 0.3 * jitter());
      const shadow = 0.28 * frost + 0.18 * rim;
      const z = 26 - 14 * d - 1.6 * exp(-abs(ridge) * 17) + strata * 0.6;
      const angle = Math.atan2(-1, span * (lean - 0.34 + fan));
      put(
        (x + step * 0.42 * jitter()) * z,
        (y + step * 0.44 * jitter()) * z,
        z,
        13,
        0.018 + 0.54 * light + 0.19 * shadow,
        0.034 + 0.88 * light + 0.46 * shadow,
        0.094 + 0.94 * light + shadow,
        0.99,
        step * z * 0.62,
        angle,
        1.35,
        d,
        0,
      );
    }
  }
  // Dark overlapping foothills and a broken conifer silhouette frame the valley.
  for (let layer = 0; layer < 2; layer++) {
    const line = (x) =>
      -0.365 -
      0.093 * layer +
      (0.25 + 0.095 * layer) * abs(x / span - 0.13 + layer * 0.26) +
      0.064 * noise(5 * x, layer * 9) +
      0.42 * crags(x + layer);
    const spacing = (0.009 + 0.003 * layer) * gap;
    for (let x = -width / 2; x < width / 2; x += spacing) {
      const top = Math.min(0.01, line(x));
      for (let y = top; y > -0.76; y -= spacing) {
        const z = 13 - layer * 6 + (y - top) * 3;
        const fog = (layer ? 0.28 : 1) * (0.54 + 0.46 * exp((y - top) * 9));
        put(
          x * z,
          y * z,
          z,
          13,
          0.009 + 0.025 * fog,
          0.014 + 0.076 * fog,
          0.033 + 0.13 * fog,
          1,
          spacing * z * 0.91,
          0,
          1.12,
          0,
          0,
        );
      }
    }
    for (let i = 0; i < 138; i++) {
      const x = jitter() * (aspect + 0.31),
        base = Math.min(0.01, line(x)) - 0.011;
      const h = (0.032 + 0.105 * rand() ** 3) * (layer ? 1 : 0.51);
      const z = 12 - layer * 6 + rand() * 0.32;
      const light = layer ? 0.5 : 1;
      for (let j = 0; j < 26; j++) {
        const t = j / 26,
          y = base + h * (1 - t);
        const size = 0.00046 + h * (0.004 + 0.021 * t);
        put(
          x * z,
          y * z,
          z,
          13,
          0.012 * light,
          0.04 * light,
          0.074 * light,
          1,
          size * z,
          PI * 0.5,
          2.9,
          0,
          0,
        );
        for (const side of [-1, 1]) {
          const reach = h * t ** 0.73 * (0.049 + rand() * 0.04 + 0.076 * (j % 3 === 0));
          put(
            (x + reach * side * 0.56) * z,
            (y - reach * 0.31) * z,
            z,
            13,
            0.014 * light,
            0.048 * light,
            0.085 * light,
            0.98,
            size * z,
            -side * 0.55,
            1.1 + reach / (2.34 * size),
            0,
            0,
          );
        }
      }
    }
  }
}
