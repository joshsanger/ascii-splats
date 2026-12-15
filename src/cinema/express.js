import { field, hash, mix, scale, tau, noise } from './field.js';
import { locomotive } from './locomotive.js';
import { fir, range } from './landscape.js';
import { trackRadius as R } from './world.js';

const { sin, cos, sqrt, abs, floor, hypot } = Math;
const shade = [0.052, 0.049, 0.098],
  slate = [0.173, 0.158, 0.266],
  silver = [0.55, 0.564, 0.712];

// An unbroken circuit of masonry spans. The underside follows the same
// semicircle as the arch stones and the deck carries a pair of steel rails.
function viaduct({ dot, rand }) {
  function stone(s, y, offset, size, color, stretch = 1.23, tilt = 0, cross = false) {
    const a = s / R,
      r = R - offset;
    dot(
      40,
      r * sin(a),
      y,
      R - r * cos(a),
      size,
      color,
      1,
      0,
      1,
      stretch,
      tilt,
      0,
      a + (cross ? Math.PI / 2 : 0),
    );
  }
  for (let section = 0; section < 32; section++) {
    const mid = section * 5 + 2.5;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 45; j++)
        for (let i = 0; i < 43; i++) {
          const x = (i * 5) / 43 - 2.5,
            y = -1.61 - j * 0.132;
          if (hypot(x, Math.max(0, y + 4.15)) < 2.09) continue;
          const block = hash(floor((i + (floor(j / 3) % 2) * 2) / 4), floor(j / 3));
          const value = (0.54 + 0.46 * block + 0.17 * rand()) * (j % 3 === 0 ? 0.69 : 1);
          const c = mix(slate, shade, Math.min(1, j / 36));
          stone(mid + x, y, 0.89 * side, 0.108, scale(c, value));
        }
      for (let j = 0; j < 3; j++)
        for (let i = 0; i <= 84; i++) {
          const t = (i * Math.PI) / 84,
            r = 2.073 + j * 0.085;
          const col = scale(
            [0.29, 0.228, 0.326],
            (0.68 + 0.24 * hash(i >> 2, 3) + 0.21 * sin(t)) * (i % 4 ? 0.93 : 0.6),
          );
          stone(mid + r * cos(t), -4.15 + r * sin(t), 0.951 * side, 0.066, col, 1.32, t + 1.57);
        }
      for (let i = 0; i < 64; i++) {
        const u = mid - 2.5 + (i * 5) / 64;
        stone(u, -1.319, 0.516 * side, 0.047, silver, 1.7);
        stone(u, -1.412, 0.516 * side, 0.067, shade, 1.6);
        stone(u, -1.515, side, 0.067, [0.535, 0.302, 0.212]);
        stone(u, -1.61, side, 0.083, shade);
        stone(u, -1.744, side, 0.065, slate);
        if (i % 4 === 0) stone(u, -1.579, 1.071 * side, 0.041, silver);
      }
    }
    for (let i = 0; i < 43; i++) {
      const u = mid - 2.5 + (i * 5) / 43;
      for (let j = -6; j <= 6; j++)
        stone(u, -1.54, j * 0.153, 0.117, i % 3 ? shade : [0.245, 0.149, 0.123], 1.44, 0, true);
    }
    for (let i = 0; i <= 60; i++) {
      const t = (i * Math.PI) / 60;
      for (let j = -5; j <= 5; j++)
        stone(mid + 2.11 * cos(t), -4.15 + 2.11 * sin(t), j * 0.161, 0.101, shade, 1.48, 0, true);
    }
    for (const edge of [-1, 1])
      for (let i = 0; i < 23; i++)
        for (let j = -5; j <= 5; j++)
          stone(mid + 2.115 * edge, -4.15 - i * 0.16, j * 0.167, 0.115, shade, 1.42, 0, true);
  }
}

function valley(scene) {
  const { dot, rand } = scene;
  range(scene, false);
  // Sloping, forested central island and a lake below the train. Leave a
  // clear channel under both sides of the viaduct for the camera.
  for (let r = 0.05; r < 43;) {
    const step = r < 13 ? 0.207 : 0.411;
    const n = Math.ceil((tau * r) / step);
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + 0.46 * rand())) / n,
        x = sin(a) * r,
        z = cos(a) * r;
      const top = r < 13 ? Math.max(0, 13 - r) * (0.55 + 0.24 * noise(x * 0.31, z * 0.31)) : 0;
      const c = top
        ? mix([0.055, 0.045, 0.116], [0.29, 0.148, 0.244], top * 0.078)
        : mix([0.039, 0.044, 0.117], [0.388, 0.186, 0.31], noise(x * 0.82, z * 1.7) * 0.59);
      dot(41, x, -7.38 + top, z + R, step * 0.81, c, 1, 0, 1, 1.38, 0, 0, -a);
    }
    r += step;
  }
  for (let i = 0; i < 356; i++) {
    const a = i * 2.4,
      r = i < 196 ? 34 + rand() * 5 : 4 + rand() * 9;
    const x = sin(a) * r,
      z = cos(a) * r;
    const top = r < 13 ? (13 - r) * (0.55 + 0.24 * noise(x * 0.31, z * 0.31)) : 0;
    fir(scene, x, -7.46 + top, z + R, 1.68 + rand() * 4.91, 0, false);
  }
  // The sun is fixed in the world, not attached to the lens. It moves
  // behind the engine each time the train rounds the bend.
  for (let i = 0; i < 3150; i++) {
    const a = rand() * tau,
      r = 9.2 * sqrt(rand());
    dot(43, 3 + r * cos(a), 9 + r * sin(a), R + 89, 0.353, [1.35, 1.01, 0.61], 0.94);
  }
  for (let i = 0; i < 6900; i++) {
    const a = rand() * tau,
      y = rand(),
      r = sqrt(1 - y * y) * 111;
    dot(43, r * sin(a), 111 * y, R + r * cos(a), 0.053 + 0.14 * rand() ** 3, [1, 0.88, 0.76], rand() * 0.82);
  }
  for (let j = 0; j < 69; j++) {
    const theta = rand() * tau,
      y = 5 + rand() * 25,
      span = 0.08 + rand() * 0.13;
    for (let i = 0; i < 141; i++) {
      const u = 2 * rand() - 1,
        a = theta + u * span;
      dot(
        43,
        75 * sin(a),
        y + 0.75 * sin(3 * u + j) + 1.65 * (rand() - 0.5) * (1 - u * u),
        R + 75 * cos(a),
        0.26 + 0.31 * rand(),
        j % 3 ? [1, 0.561, 0.406] : [0.43, 0.217, 0.38],
        0.48 * (1 - u * u),
        0,
        0,
        2.26,
        0.032,
        0,
        -a,
      );
    }
  }
}

export function express() {
  const scene = field(9201);
  locomotive(scene);
  viaduct(scene);
  valley(scene);
  return scene.finish(false);
}
