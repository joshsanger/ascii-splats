import { field, noise, hash, smooth, mix, scale, tau } from './field.js';

const { floor, abs, exp, sin, cos, sqrt } = Math;
// Distances to the nearest two warped charcoal scales give both the
// individual plate relief and a branching network of glowing seams.
function fracture(x, y) {
  let d = 10,
    second = 10,
    tile = 0,
    center = 0;
  for (let j = floor(y) - 1; j <= floor(y) + 1; j++)
    for (let i = floor(x) - 1; i <= floor(x) + 1; i++) {
      const a = i + 0.14 + 0.72 * hash(i, j),
        b = j + 0.14 + 0.72 * hash(i + 31, j - 21);
      const r = (x - a) ** 2 + (y - b) ** 2;
      if (r < d) {
        second = d;
        d = r;
        tile = hash(i + 9, j + 13);
        center = a - x;
      } else second = Math.min(second, r);
    }
  return [sqrt(second) - sqrt(d), tile, center];
}

export function ember() {
  const { dot, rand, finish } = field(9127);
  // Top and front share one grain coordinate across the split edge. Work
  // around elliptical knots, then carve fine fibres back into the flow.
  for (let j = 0; j < 135; j++)
    for (let i = 0; i < 498; i++) {
      const x = -12 + ((i + 0.47 * (rand() - 0.5)) * 24) / 498;
      const s = 2.22 - (j + 0.5 * (rand() - 0.5)) * 0.045;
      const front = s < -2.1;
      // Blend the end of the stave into its wrapped continuation. The join
      // eventually travels through the shot during uninterrupted playback.
      const join = smooth((x - 8) / 4);
      const grainNoise = (rate, y) => {
        const n = noise(x * rate, y);
        return join ? n + (noise((x - 24) * rate, y) - n) * join : n;
      };
      const dx = ((x + 15.6) % 12) - 6,
        dy = s - 0.29 - 0.2 * sin(0.6 * x - (14.4 - 2 * tau) * join);
      const knot = sqrt(dx * dx + dy * dy * 4.8);
      const small = grainNoise(3, s * 9),
        fine = grainNoise(14, s * 32);
      const wave = x * 1.8 + s * 0.7 - (43.2 - 7 * tau) * join;
      const w =
        s +
        0.12 * sin(wave) +
        0.1 * sin(x * 0.73 + s * 2 - (17.52 - 3 * tau) * join) +
        0.25 * grainNoise(0.64, s * 1.1) +
        0.04 * small;
      const flow = w - (0.58 * dy * exp(-knot * knot * 0.44)) / (abs(dy) + 0.17);
      const band = sin(flow * 23 + 1.4 * grainNoise(0.4, s * 2.2) + 0.31 * fine);
      const thread = grainNoise(1.25, flow * 37);
      let light =
        0.3 + 0.38 * thread + 0.28 * grainNoise(0.53, flow * 7) + 0.11 * small + 0.09 * fine + 0.11 * band;
      light *= 1 - 0.76 * smooth((band - 0.49) * 2.25);
      const ring = knot + 0.033 * small + 0.018 * fine;
      if (ring < 0.86)
        light = 0.42 + 0.17 * sin(ring * 19) + 0.14 * noise(x * 8, s * 12) + 0.12 * smooth((ring - 0.42) * 3);
      light *= 1 - 0.98 * exp(-((ring - 0.83) ** 2) * 143);
      light *= 1 - 0.98 * exp(-dy * dy * 157 - dx * dx * 1.95);
      const base = mix([0.122, 0.051, 0.025], [0.93, 0.657, 0.392], smooth((light - 0.12) * 1.09));
      const side = front ? 0.29 + 0.13 * small + 0.12 * thread : 1;
      const wood = scale(base, side * (0.85 + 0.14 * noise(x * 1.2, s * 1.9) + 0.15 * fine));
      const X = x * 1.54 + 0.25 * noise(x * 1.5, s * 2) + 0.081 * fine;
      const Y = w * 2.69 + 0.065 * fine + 0.22 * noise(x * 2, s * 3);
      const [edge, tile, center] = fracture(X, Y);
      const ridge = smooth(edge * 5),
        fissure = smooth((0.147 - edge) * 7.3);
      const ash =
        (0.05 + 0.28 * tile ** 2 + 0.17 * small + 0.15 * rand()) *
        (0.2 + 0.8 * ridge) *
        (0.59 + 0.48 * fine) *
        side;
      const heat = fissure > 0.03 ? -(0.17 + 0.9 * fissure) * (0.64 + 0.45 * rand()) : ash;
      const offset =
        center * 0.53 + 0.64 * s + 0.64 * (noise(0.85 * x, s * 1.6) - 0.5) + 0.22 * tile + 0.13 * small;
      const relief = 0.024 * band + 0.023 * small + 0.018 * fine + 0.108 * (grainNoise(0.65, s) - 0.5);
      const depth = front ? -2.1 - s : -relief;
      const v = front ? -2.1 + relief : s;
      const a = 0.245;
      const across = 0.77 * v - 0.638 * depth;
      const px = cos(a) * x - sin(a) * across,
        py = sin(a) * x + cos(a) * across + 0.19,
        pz = 0.638 * v + 0.77 * depth;
      const tilt = a + 0.17 * cos(wave) + 0.58 * dx * dy * exp(-knot * knot);
      dot(20, px, py, pz, 0.028 + 0.006 * rand(), wood, 0.99, heat, offset, 1.21 + 0.37 * rand(), tilt);
    }
  // Fine spirals of ash, hotter fast sparks and out-of-focus dust.
  for (let i = 0; i < 5100; i++) {
    const plume = i % 7,
      r = rand() ** 1.5,
      angle = rand() * tau;
    dot(
      21,
      r * cos(angle),
      r * sin(angle),
      -1.96 - r * 0.56,
      0.032 + 0.077 * rand(),
      [0.5, 0.59, 0.73],
      0.066 + 0.097 * rand(),
      plume,
      rand(),
      1.18 + rand() * 0.6,
      1.2,
    );
  }
  for (let i = 0; i < 580; i++) {
    const v = (rand() - 0.5) * 4;
    dot(
      22,
      -0.67 * v + (rand() - 0.7) * 2,
      0.63 * v + 0.2,
      0.63 * v - 0.27,
      0.011 + rand() ** 3 * 0.035,
      [1.95, 0.36, 0.045],
      0.93,
      rand(),
      rand(),
      1.1 + rand() * 1.3,
      1.35,
    );
  }
  for (let i = 0; i < 650; i++)
    dot(
      23,
      24 * rand() - 12,
      10 * rand() - 5,
      rand() * 10 - 5,
      0.014 + rand() ** 4 * 0.066,
      [0.96, 0.59, 0.33],
      0.25 * rand(),
      rand(),
      rand(),
    );
  return finish();
}
