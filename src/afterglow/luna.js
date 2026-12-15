// Luna moth. Sweep each pair of wings from the thorax to a curved margin.
// The wing coordinates are also the material coordinates: the vein pattern,
// eyespots and border stay on the surface as it folds.
const { sin, cos, atan2, hypot, PI } = Math;
const tau = 2 * PI;
const bell = (x) => Math.exp(-x * x);
const forewing = [
  [0.026, 0.12, 0.17, 0.282, 0.37, 0.238, 0.555, 0.346],
  [0.555, 0.346, 0.572, 0.217, 0.471, 0.084, 0.342, 0.009],
  [0.342, 0.009, 0.263, -0.047, 0.135, -0.073, 0.02, -0.039],
];
const hindwing = [
  [0.342, 0.04, 0.365, -0.058, 0.309, -0.19, 0.208, -0.25],
  [0.208, -0.25, 0.122, -0.257, 0.047, -0.171, 0.012, -0.086],
];

function curve(points, t) {
  const s = 1 - t;
  const axis = (i) =>
    s * s * s * points[i] +
    3 * s * s * t * points[i + 2] +
    3 * s * t * t * points[i + 4] +
    t * t * t * points[i + 6];
  return [axis(0), axis(1)];
}

export function luna(put, rand, aspect) {
  const depth = 17,
    scale = Math.min(1, aspect * 0.78),
    unit = depth * scale;
  const jitter = () => rand() - 0.5;
  function pair(x, y, z, kind, r, g, b, a, size, angle, stretch, t, layer) {
    for (const side of [-1, 1]) {
      put(
        side * x * unit,
        (y + 0.047) * unit,
        depth + z * unit,
        kind,
        r,
        g,
        b,
        a,
        size * unit,
        side === 1 ? angle : PI - angle,
        stretch,
        t,
        layer,
      );
    }
  }
  for (const hind of [false, true]) {
    const outline = hind ? hindwing : forewing;
    const root = hind ? 0.003 : 0.056;
    // Sample the fan in proportion to its area, then oversample the hem.
    const spans = [];
    let area = 0,
      last = outline[0].slice(0, 2);
    for (const segment of outline) {
      for (let j = 1; j <= 160; j++) {
        const end = curve(segment, j / 160);
        area += Math.abs((last[0] - 0.01) * (end[1] - root) - (last[1] - root) * (end[0] - 0.01));
        spans.push({ last, end, area });
        last = end;
      }
    }
    const total = hind ? 13900 : 27700;
    let span = 0;
    for (let i = 0; i < total; i++) {
      const sample = ((i + rand()) * area) / total;
      while (spans[span].area < sample) span++;
      const { last, end } = spans[span];
      const f = rand(),
        dx = last[0] + f * (end[0] - last[0]) - 0.01,
        dy = last[1] + f * (end[1] - last[1]) - root;
      const angle = atan2(dy, dx);
      const t = rand() < 0.115 ? 1 - 0.018 * rand() : Math.sqrt(rand());
      const veins = angle * 48 + 2.4 * t + sin(angle * 5 + t * 2);
      const cell = 0.5 + 0.5 * cos(veins);
      const scallop = (hind ? 0.034 : 0.015) * cell * t ** 7;
      const x = 0.01 + dx * (t - scallop),
        y = root + dy * (t - scallop);
      const z =
        (hind ? 0.045 : -0.009) +
        0.065 * sin(PI * t) +
        0.019 * sin(7 * angle) * t +
        0.007 * cell +
        jitter() * 0.007;
      const texture = 0.66 + 0.55 * rand() + 0.1 * sin(veins * 9);
      const shade = texture * (0.55 + 0.45 * sin(t * PI)) * (1 - 0.76 * cell ** 9);
      const gold = bell((t - 0.968) / 0.012) + 0.24 * cell ** 20;
      const band = bell((t - 0.88 - 0.025 * sin(veins)) / 0.023);
      const edge = bell((t - 0.998) / 0.009);
      const base = bell(t / 0.39);
      const blue = bell((t - 0.72) / 0.33);
      const light = shade * (1 - 0.69 * bell((t - 0.937) / 0.034)) * (hind ? 0.8 : 1);
      let r = light * (0.05 + 0.86 * base) + 0.96 * gold + 0.82 * edge + 0.09 * band;
      let g = light * (0.92 + 0.23 * base) + 0.6 * gold + 0.34 * edge + 0.41 * band;
      let b = light * (0.39 + 0.52 * blue) + 0.12 * gold + 0.14 * edge + 0.46 * band;
      // Inlaid indigo eyes with a crescent of reflected sky and two gold rings.
      const ex = x - (hind ? 0.164 : 0.263),
        ey = y - (hind ? -0.115 : 0.127);
      const d = hypot(ex + 0.19 * ey, ey * 1.23) / (hind ? 0.055 : 0.061);
      if (d < 1.16) {
        const goldRing = bell((d - 0.82) / 0.095) + 0.55 * bell((d - 1.09) / 0.04);
        const iris = bell((d - 0.53) / 0.158) * (0.58 - 0.42 * sin(atan2(ey, ex)));
        const glint = bell(hypot(ex + 0.009, ey - 0.008) / 0.009);
        r = 0.035 + 1.38 * goldRing + 1.55 * glint;
        g = 0.026 + 0.71 * goldRing + 0.96 * iris + 1.45 * glint;
        b = 0.105 + 0.12 * goldRing + 1.3 * iris + glint;
      }
      pair(x, y, z, 8, r, g, b, 0.85, 0.0021 + rand() * 0.00165, angle, 1.58, t, hind ? 1 : 0);
    }
  }
  // Twisted hindwing streamers and feathery antennae.
  for (let i = 0; i < 3700; i++) {
    const t = rand(),
      v = jitter() * 2;
    const [x, y] = curve([0.218, -0.209, 0.174, -0.323, 0.085, -0.372, 0.199, -0.471], t);
    const width = 0.029 * (1 - t) ** 2 + 0.012 * sin(PI * t) ** 2 + 0.002;
    const edge = Math.abs(v) ** 5;
    pair(
      x + v * width,
      y,
      0.04 + 0.056 * sin(t * 6) + v * 0.013,
      8,
      0.12 + edge,
      0.77 - 0.38 * t + 0.23 * edge,
      0.58 + 0.34 * t,
      0.84,
      0.0019,
      -1.64 + t * t,
      1.9,
      t,
      2,
    );
  }
  for (let i = 0; i < 3600; i++) {
    const t = rand(),
      a = rand() * tau;
    const fur = bell((t - 0.75) / 0.18);
    const radius = (0.013 + 0.021 * fur + 0.002 * sin(63 * t)) * sin(PI * t) ** 0.45 * (0.8 + 0.42 * rand());
    const light = 0.44 + rand() * 0.44 + 0.37 * fur + 0.14 * cos(63 * t);
    pair(
      Math.abs(radius * cos(a)),
      t * 0.304 - 0.182,
      -0.044 + radius * sin(a),
      9,
      light * 1.21,
      light * 0.78,
      light * 0.39,
      0.92,
      0.0021,
      -1.57 + jitter(),
      1.95,
      t,
      0,
    );
  }
  for (let i = 0; i < 1450; i++) {
    const t = rand(),
      comb = rand() ** 2 * 0.024 * sin(PI * t);
    const [x, y] = curve([0.012, 0.103, 0.042, 0.184, 0.136, 0.215, 0.104, 0.256], t);
    pair(x - comb, y + comb * 0.7, -0.044 + 0.03 * t, 9, 1.25, 0.78, 0.39, 0.82, 0.0013, 2.32, 1.75, t, 0);
  }
  // Out-of-focus lights distributed through the forest, beyond the wings.
  for (let i = 0; i < 630; i++) {
    const z = 25 + rand() * 36,
      size = rand() ** 3;
    put(
      jitter() * (aspect + 0.65) * z,
      jitter() * 1.45 * z,
      z,
      10,
      1.16,
      0.96,
      0.24,
      (0.23 + rand() * 0.62) * (1 - 0.88 * size),
      (0.0011 + 0.018 * size) * z,
      0,
      1,
      rand(),
      rand() * tau,
    );
  }
}
