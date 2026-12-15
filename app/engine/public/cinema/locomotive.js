import { noise, clamp, mix, scale, tau } from './field.js';
import { trackRadius } from './world.js';

const { sin, cos, abs, exp, sqrt, floor } = Math;
const night = [0.033, 0.034, 0.082],
  iron = [0.129, 0.167, 0.253],
  steel = [0.46, 0.56, 0.69];
const red = [0.66, 0.086, 0.073],
  gold = [1.09, 0.59, 0.191],
  light = [1.46, 1.01, 0.49];
const rail = -1.31,
  axle = rail + 0.47;

// Build each vehicle in its own rigid frame tangent to the circular track.
// Side fittings come in pairs. Cross sections and turned parts span both sides.
export function locomotive({ dot, rand }) {
  let center = 0,
    both = true;
  function emit(x, y, z, r, c, k, a, b, alpha, ratio, angle) {
    const turn = center / trackRadius;
    const dx = x - center,
      radial = trackRadius - z;
    dot(
      k,
      dx * cos(turn) + radial * sin(turn),
      y,
      trackRadius - radial * cos(turn) + dx * sin(turn),
      r,
      c,
      alpha,
      a,
      b,
      ratio,
      angle,
      0,
      turn,
    );
  }
  function mark(x, y, z, r, c, k = 30, a = 0, b = 0, alpha = 1, ratio = 1.15, angle = 0) {
    emit(x, y, z, r, c, k, a, b, alpha, ratio, angle);
    if (both) emit(x, y, -z, r, c, k, a, b, alpha, ratio, angle);
  }
  function line(x, y, X, Y, z, r, c, k = 30, a = 0, b = 0) {
    const n = Math.max(1, Math.ceil(Math.hypot(X - x, Y - y) / (1.34 * r)));
    for (let i = 0; i <= n; i++)
      mark(x + ((X - x) * i) / n, y + ((Y - y) * i) / n, z, r, c, k, a, b, 1, 1.25, Math.atan2(Y - y, X - x));
  }
  function plane(x, y, X, Y, z, c, step = 0.045) {
    const w = Math.ceil((X - x) / step),
      h = Math.ceil((Y - y) / step);
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const color = typeof c === 'function' ? c(i / w, j / h) : c;
        mark(
          x + (i * (X - x)) / w,
          y + (j * (Y - y)) / h,
          z,
          step * 0.85,
          scale(color, 0.84 + 0.21 * rand()),
        );
      }
  }
  function circle(x, y, r, z, size, c, k = 30, a = 0, b = 0) {
    const n = Math.ceil((tau * r) / (size * 1.28));
    for (let i = 0; i < n; i++)
      mark(
        x + r * cos((tau * i) / n),
        y + r * sin((tau * i) / n),
        z,
        size,
        c,
        k,
        a,
        b,
        1,
        1.23,
        (tau * i) / n + 1.57,
      );
  }
  function wheel(x, r, drive = false) {
    const y = rail + r;
    for (let j = 0.04; j < r; j += 0.042) circle(x, y, j, -0.48, 0.037, night);
    for (let j = 0; j < 3; j++) circle(x, y, r - 0.017, -0.466 - 0.032 * j, 0.029, iron);
    circle(x, y, r, -0.558, 0.029, steel);
    circle(x, y, r - 0.052, -0.56, 0.032, drive ? red : iron);
    for (let i = 0; i < (drive ? 12 : 7); i++) {
      const a = (tau * i) / (drive ? 12 : 7);
      line(
        x,
        y,
        x + (r - 0.07) * cos(a),
        y + (r - 0.07) * sin(a),
        -0.564,
        drive ? 0.023 : 0.018,
        drive ? [0.72, 0.16, 0.09] : steel,
        31,
        x,
        r,
      );
      if (drive) mark(x + 0.35 * cos(a), y + 0.35 * sin(a), -0.59, 0.017, gold, 31, x, r);
    }
    mark(x, y, -0.59, 0.079, iron);
    circle(x, y, r * 0.21, -0.599, 0.02, gold);
    mark(x, y, -0.609, 0.037, steel);
  }
  function window(x, y, w, h) {
    plane(x - 0.036, y - 0.038, x + w + 0.036, y + h + 0.032, -0.576, night);
    plane(x, y, x + w, y + h, -0.602, (u, v) => mix([0.91, 0.23, 0.022], light, 0.13 + 0.81 * v), 0.035);
    line(x, y + h * 0.75, x + w, y + h * 0.75, -0.618, 0.012, red);
    line(x, y - 0.032, x + w, y - 0.032, -0.62, 0.014, gold);
  }
  function deck(x, X, base, top, half, roofColor) {
    both = false;
    for (let i = 0; i <= 18; i++) {
      const u = i / 9 - 1,
        z = u * half;
      line(x, base, X, base, z, 0.061, night);
      line(
        x,
        top + 0.093 * (1 - u * u),
        X,
        top + 0.093 * (1 - u * u),
        z,
        0.054,
        scale(roofColor, 0.62 + 0.39 * (1 - u * u)),
      );
      for (const end of [x, X]) line(end, base, end, top, z, 0.052, iron);
    }
    both = true;
  }
  for (let j = 0; j < 2; j++) {
    const x = -10.2 - 5.12 * j;
    center = x + 2.485;
    deck(x, x + 4.97, -0.61, 0.91, 0.56, steel);
    for (let i = -7; i <= 7; i++) line(x - 0.062, -0.55, x - 0.062, 0.65, i * 0.035, 0.031, night);
    for (const y of [-0.22, 0.53]) mark(x - 0.1, y, -0.363, 0.062, y < 0 ? red : light);
    plane(x, -0.61, x + 4.97, 0.72, -0.51, (u, v) => (v < 0.45 ? scale(red, 0.63 + 0.22 * v) : iron), 0.059);
    plane(x - 0.05, 0.74, x + 5.02, 0.92, -0.59, night);
    line(x + 4.96, -0.58, x + 5.24, -0.58, -0.11, 0.082, night);
    line(x, 0.94, x + 4.97, 0.94, -0.62, 0.02, steel);
    for (let i = 0; i < 10; i++) window(x + 0.14 + 0.48 * i, 0.018, 0.327, 0.509);
    for (const y of [-0.54, -0.09, 0.61]) line(x, y, x + 4.97, y, -0.647, 0.017, gold);
    for (const u of [0.45, 1.07, 3.91, 4.52]) wheel(x + u, 0.27);
  }
  // Coal tender with gold lining and a loose mound of coal.
  center = -3.835;
  deck(-5.08, -2.59, -0.61, 0.24, 0.54, night);
  plane(-5.08, -0.61, -2.59, 0.31, -0.54, (u, v) => mix(night, [0.107, 0.23, 0.265], v));
  for (let i = 0; i < 640; i++) {
    const x = rand() * 2 - 1;
    mark(
      -3.8 + x,
      0.34 + (0.15 + 0.32 * (1 - x * x)) * rand(),
      -0.44 * rand(),
      0.047,
      scale(iron, 0.28 + rand() * 0.57),
    );
  }
  line(-2.64, -0.57, -2.35, -0.57, -0.09, 0.085, night);
  for (const y of [0.32, -0.53]) line(-5.09, y, -2.58, y, -0.601, 0.026, red);
  for (const y of [0.192, -0.424]) line(-4.96, y, -2.71, y, -0.62, 0.014, gold);
  for (const x of [-4.96, -2.71]) line(x, -0.424, x, 0.192, -0.62, 0.014, gold);
  for (let i = 0; i < 22; i++) {
    const u = i / 21;
    const dx = 0.74 * u;
    for (const dir of [-1, 1])
      line(
        -3.84 + dir * dx,
        0.014 - u * 0.08,
        -3.84 + dir * dx,
        -0.262 + u * 0.195,
        -0.616,
        0.017,
        scale(gold, 0.73 + u * 0.26),
      );
  }
  circle(-3.84, -0.112, 0.226, -0.662, 0.019, gold);
  mark(-3.84, -0.112, -0.685, 0.146, red);
  mark(-3.84, -0.112, -0.718, 0.061, light);
  for (const x of [-4.71, -4.09, -3.51, -2.93]) wheel(x, 0.26);
  center = 0;
  line(-2.55, -0.66, 2.4, -0.66, -0.3, 0.081, night);
  // Cab and curved roof.
  deck(-2.42, -1.02, -0.49, 1.014, 0.51, night);
  for (let i = 0; i < 14; i++)
    line(-2.49, 0.235, -2.49, 0.84, -0.126 - i * 0.024, 0.024, scale(light, i === 7 ? 0.32 : 0.81));
  plane(-2.42, -0.49, -1.02, 1.025, -0.54, (u, v) => scale(red, 0.59 + 0.42 * v));
  both = false;
  for (let i = 0; i < 24; i++) {
    const z = i * 0.045 - 0.534;
    line(-1.029, -0.45, -1.029, 1.08, z, 0.037, iron);
    if (i > 1 && i < 22) line(-1.008, 0.662, -1.008, 0.94, z, 0.032, scale(gold, i % 10 === 0 ? 0.21 : 0.94));
  }
  both = true;
  for (let j = 0; j < 3; j++) window(-2.287 + 0.411 * j, 0.237, 0.286, 0.585);
  for (const x of [-2.42, -1.026]) line(x, -0.47, x, 1.03, -0.602, 0.022, gold);
  for (const y of [0.105, 0.931]) line(-2.42, y, -1.026, y, -0.609, 0.021, gold);
  both = false;
  for (let i = 0; i <= 28; i++) {
    const z = i * 0.05 - 0.7;
    line(
      -2.59,
      1.08 + 0.165 * (1 - z * z * 2),
      -0.885,
      1.08 + 0.165 * (1 - z * z * 2),
      z,
      0.04,
      scale(iron, 1.17 - 0.68 * z),
    );
  }
  for (const z of [-0.72, 0.72]) line(-2.61, 1.07, -0.861, 1.07, z, 0.029, gold);
  for (let i = 0; i < 40; i++)
    mark(-0.877, 1.09 + 0.17 * sin((i * Math.PI) / 40), -0.715 + i * 0.035, 0.027, gold);
  // Pressure vessel. Thin rings are sampled along the cylinder, not decals.
  for (let i = 0; i <= 84; i++) {
    const x = -1.03 + (3.14 * i) / 84;
    const band = [-0.82, -0.22, 0.43, 1.1, 1.4, 2.049].some((t) => abs(x - t) < 0.032);
    for (let j = 0; j < 112; j++) {
      const t = (tau * j) / 112;
      const r = 0.552 + (band ? 0.019 : 0);
      const glint = exp(-(((sin(t) - 0.66) * 9) ** 2));
      const color = band
        ? scale(gold, 0.53 + 0.43 * sin(t) + 0.34 * glint)
        : mix(night, x > 1.4 ? steel : [0.162, 0.397, 0.463], 0.32 + 0.19 * sin(t) + 0.42 * glint);
      mark(x, 0.059 + r * sin(t), -r * cos(t), 0.032, scale(color, 0.89 + 0.18 * rand()));
    }
  }
  // Smokebox door, lantern and projecting beam.
  for (let r = 0.02; r <= 0.55; r += 0.034)
    for (let t = 0; t < tau; t += 0.028 / r) {
      mark(
        2.13,
        0.059 + r * sin(t),
        r * cos(t),
        0.03,
        abs(r - 0.48) < 0.02 ? gold : scale(iron, 0.52 + 0.32 * sin(t)),
      );
    }
  for (let i = 0; i < 16; i++)
    mark(2.169, 0.06 + 0.376 * sin((tau * i) / 16), 0.376 * cos((tau * i) / 16), 0.029, steel);
  mark(2.19, 0.05, -0.055, 0.118, red);
  mark(2.22, 0.05, -0.055, 0.062, gold);
  for (let i = -5; i <= 5; i++) plane(2.055, 0.33, 2.347, 0.612, i * 0.039, night);
  for (let i = 0; i < 190; i++) {
    const t = rand() * tau,
      r = 0.167 * sqrt(rand());
    mark(2.385, 0.479 + r * sin(t), r * cos(t), 0.031, light, 33);
  }
  for (let i = 0; i < 700; i++) {
    const d = rand() ** 1.31,
      phi = rand() * tau,
      rad = (0.15 + 0.57 * d) * sqrt(rand());
    mark(
      2.37 + 4.15 * d,
      0.47 - 0.38 * d + rad * sin(phi),
      rad * cos(phi),
      0.051 + 0.074 * d,
      light,
      33,
      0,
      0,
      0.157 * (1 - d) ** 2,
      1.71,
      -0.12,
    );
  }
  // Flared funnel, steam domes, bell, whistle.
  function stack(x, base, height, profile, color) {
    const rows = Math.ceil(height / 0.032);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        r = profile(t);
      for (let i = 0; i < 48; i++) {
        const a = (i * tau) / 48;
        const c = t > 0.92 || t < 0.09 ? gold : color;
        mark(
          x + r * sin(a),
          base + t * height,
          -r * cos(a),
          0.026,
          scale(c, 0.36 + 0.56 * (0.5 + 0.5 * sin(a)) + 0.43 * exp(-((a + 0.41) ** 2) * 17)),
        );
      }
    }
  }
  stack(1.61, 0.58, 0.85, (t) => (t < 0.5 ? 0.132 : 0.15 + 0.177 * sin((t - 0.5) * 3.68)), iron);
  for (const x of [-0.493, 0.39])
    stack(x, 0.56, 0.389, (t) => 0.215 * sqrt(1 - t ** 4), [0.188, 0.326, 0.379]);
  stack(0.943, 0.595, 0.285, (t) => 0.057 + 0.085 * (1 - t) ** 2, gold);
  stack(-0.867, 0.62, 0.434, () => 0.047, gold);
  for (let i = -9; i <= 9; i++) line(-2.5, -0.54, 2.59, -0.54, i * 0.066, 0.067, iron);
  both = true;
  for (const y of [-0.147, 0.195]) line(-0.992, y, 1.96, y, -0.595, 0.019, gold);
  for (let i = 0; i < 24; i++) mark(-1.005 + 0.126 * i, -0.288, -0.593, 0.016, steel);
  plane(-2.53, -0.603, 2.59, -0.445, -0.53, night);
  for (const y of [-0.58, -0.436]) line(-2.55, y, 2.61, y, -0.649, 0.025, red);
  line(-2.55, -0.386, 2.61, -0.386, -0.655, 0.013, gold);
  // Brass '07' on the cab.
  both = false;
  for (const side of [1, -1]) {
    const z = -0.644 * side;
    for (let t = 0; t < tau; t += 0.19)
      mark(-1.72 + side * (-0.136 + 0.077 * cos(t)), -0.141 + 0.129 * sin(t), z, 0.018, light);
    line(-1.72 + side * 0.03, -0.011, -1.72 + side * 0.22, -0.011, z, 0.019, light);
    line(-1.72 + side * 0.22, -0.011, -1.72 + side * 0.07, -0.264, z, 0.019, light);
  }
  both = true;
  for (const x of [-2.063, -1.495]) wheel(x, 0.262);
  for (const x of [-0.835, 0.167, 1.169]) wheel(x, 0.47, true);
  for (const x of [1.961, 2.47]) wheel(x, 0.235);
  for (let j = 0; j < 6; j++) {
    const z = -0.53 + 0.095 * j;
    line(2.49, -0.618, 3.026, -1.236, z, 0.034, red);
    line(3.026, -1.236, 2.432, -1.236, z, 0.029, gold);
  }
  // One rigid coupling bar translated by the same crank throw as the spokes.
  line(-0.835, axle, 1.169, axle, -0.688, 0.048, iron, 32);
  line(-0.835, axle + 0.016, 1.169, axle + 0.016, -0.715, 0.023, steel, 32);
  for (const x of [-0.835, 0.167, 1.169]) {
    mark(x, axle, -0.754, 0.071, gold, 32);
    mark(x, axle, -0.79, 0.036, night, 32);
  }
  // Successive steam pulses. Each mass has a lit upper rim and a cool shadow.
  for (let i = 0; i < 7950; i++) {
    const puff = floor(rand() * 15),
      t = rand() * tau,
      r = sqrt(rand());
    const x = cos(t) * r,
      y = sin(t) * r;
    const billow = 0.79 + 0.17 * sin(t * 5 + puff) + 0.084 * cos(t * 9 - puff);
    const color = mix(
      [0.198, 0.19, 0.326],
      [1.028, 0.718, 0.565],
      clamp(0.41 + 0.47 * y + 0.28 * x + 0.39 * (noise(x * 3 + puff, y * 4) - 0.5)),
    );
    dot(
      34,
      x * billow,
      y * billow,
      (rand() - 0.5) * 1.56 * sqrt(1 - r * r),
      0.037 + 0.047 * rand(),
      color,
      0.42 + 0.42 * rand(),
      puff,
      rand(),
    );
  }
  for (let i = 0; i < 940; i++)
    dot(
      37,
      rand() - 0.5,
      rand() - 0.5,
      rand() - 0.5,
      0.037 + 0.026 * rand(),
      [0.823, 0.643, 0.537],
      0.18 * rand(),
      rand(),
      rand(),
    );
  for (let i = 0; i < 1150; i++)
    dot(
      35,
      rand(),
      rand() - 0.5,
      (rand() - 0.5) * 1.6,
      0.024 + 0.031 * rand(),
      [0.72, 0.719, 0.865],
      rand() * 0.46,
      rand(),
      rand(),
    );
  for (let i = 0; i < 370; i++)
    dot(36, rand(), rand(), 0.2, 0.01 + 0.022 * rand(), light, 0.81, rand(), rand());
}
