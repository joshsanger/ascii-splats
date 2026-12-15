import { randomStream } from '../afterglow/field.js';

export const tau = Math.PI * 2;
export const clamp = (x) => Math.max(0, Math.min(1, x));
export function smooth(x) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const scale = (rgb, k) => rgb.map((v) => v * k);
export function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    s = smooth(x - i),
    t = smooth(y - j);
  return (
    (1 - t) * (hash(i, j) * (1 - s) + hash(i + 1, j) * s) +
    t * (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s)
  );
}

// Build once in a worker. Motion is bounded within depth layers so the
// tracking camera can reuse this back-to-front order without frame uploads.
export function field(seed) {
  const rand = randomStream(seed);
  let data = new Float32Array(65536 * 16),
    depth = new Float32Array(65536),
    count = 0;
  function dot(
    kind,
    x,
    y,
    z,
    size,
    color,
    alpha = 1,
    u = 0,
    v = 0,
    stretch = 1.1,
    angle = 0,
    layer = z,
    azimuth = 0,
  ) {
    if (count === depth.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
      const keys = new Float32Array(depth.length * 2);
      keys.set(depth);
      depth = keys;
    }
    depth[count] = layer;
    const j = count++ * 16;
    data[j] = x;
    data[j + 1] = y;
    data[j + 2] = z;
    data[j + 3] = kind;
    data[j + 4] = Math.cos(angle) * Math.cos(azimuth);
    data[j + 5] = Math.sin(angle);
    data[j + 6] = Math.cos(angle) * Math.sin(azimuth);
    data[j + 7] = size;
    data[j + 8] = color[0];
    data[j + 9] = color[1];
    data[j + 10] = color[2];
    data[j + 11] = alpha;
    data[j + 12] = u;
    data[j + 13] = v;
    data[j + 14] = rand();
    data[j + 15] = stretch;
  }
  function finish(sorted = true) {
    if (!sorted) return data.slice(0, count * 16);
    const ids = new Uint32Array(count);
    for (let i = 0; i < count; i++) ids[i] = i;
    ids.sort((a, b) => depth[b] - depth[a]);
    const result = new Float32Array(count * 16);
    for (let i = 0; i < count; i++) for (let j = 0; j < 16; j++) result[i * 16 + j] = data[ids[i] * 16 + j];
    return result;
  }
  return { rand, dot, finish };
}
