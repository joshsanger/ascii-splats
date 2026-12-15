// Compose in a reference frustum, then keep all centres, tangents and radii
// in world space. The camera can actually pass through the nearer sheets.
export const sun = [0, 7.2, 51];

// Keep the disc and its background glow together as they clear the horizon.
export function sunDrop(opening) {
  return sun[1] * (1 - opening) ** 2 * (1 + 2 * opening);
}
const { sin, cos, exp, PI } = Math;
const tau = PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const hill = (x) => exp(-x * x);
export function randomStream(seed = 467) {
  let state = seed;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}

// Depth, crest profile, foreground fall, crest shear, glyph pitch, hue.
// Cubic control points run from the left shoulder to the right shoulder.
const folds = [
  [36, [0.42, 0.36, 0.438, 0.485, 0.477, 0.43, 0.38, 0.42, 0.34], 0.26, 0.17, 4.2, 0.7],
  [26, [0.35, 0.32, 0.411, 0.501, 0.527, 0.466, 0.42, 0.31, 0.22], 0.31, -0.26, 5, 0.38],
  [18, [0.33, 0.355, 0.48, 0.538, 0.568, 0.482, 0.361, 0.282, 0.38], 0.37, -0.22, 5.8, 0.15],
  [12, [0.43, 0.445, 0.437, 0.495, 0.62, 0.651, 0.53, 0.45, 0.452], 0.42, 0.31, 6.9, 0.54],
  [8, [0.67, 0.684, 0.701, 0.692, 0.632, 0.568, 0.493, 0.48, 0.507], 0.51, -0.43, 8.6, 0.25],
  [5.25, [0.59, 0.554, 0.6, 0.72, 0.799, 0.841, 0.79, 0.64, 0.59], 0.52, 0.28, 10.6, 0.03],
  [3.1, [0.91, 0.8, 0.88, 1.04, 0.926, 0.789, 0.732, 0.727, 0.83], 0.57, -0.46, 13.8, 0.15],
];
function profile(knots, u) {
  const x = 4 + 4.75 * u;
  const i = Math.floor(x),
    f = x - i;
  const k = (n) => knots[Math.max(0, Math.min(knots.length - 1, i + n))];
  const a = k(-1),
    b = k(0),
    c = k(1),
    d = k(2);
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

// Stable radix sort of finite Float32 depths, including signed study layers.
// Flip positive bits for descending order; negatives already sort by magnitude.
function depthIndices(depth, count, stride, offset) {
  const bits = new Uint32Array(depth.buffer, depth.byteOffset, depth.length);
  const keys = new Uint32Array(count);
  let src = new Uint32Array(count),
    dst = new Uint32Array(count);
  for (let i = 0, j = offset; i < count; i++, j += stride) {
    const word = depth[j] === 0 ? 0 : bits[j]; // +0 and -0 tie
    keys[i] = word ^ (word >>> 31 ? 0 : 0x7fffffff);
    src[i] = i;
  }
  const bins = new Uint32Array(2048);
  for (let shift = 0; shift < 32; shift += 11) {
    bins.fill(0);
    for (let i = 0; i < count; i++) bins[(keys[i] >>> shift) & 2047]++;
    let cursor = 0;
    for (let i = 0; i < bins.length; i++) {
      const size = bins[i];
      bins[i] = cursor;
      cursor += size;
    }
    for (let i = 0; i < count; i++) {
      const id = src[i];
      dst[bins[(keys[id] >>> shift) & 2047]++] = id;
    }
    [src, dst] = [dst, src];
  }
  return src;
}

// One contiguous upload, sorted once. Equal depth retains generation order.
export function depthOrder(data, count, layers) {
  let indices;
  if (layers) indices = depthIndices(layers, count, 1, 0);
  else if (data instanceof Float32Array) indices = depthIndices(data, count, 16, 2);
  else {
    // Solar Tide's near-coincident flecks require double precision.
    indices = new Uint32Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    indices.sort((a, b) => data[b * 16 + 2] - data[a * 16 + 2]);
  }
  const result = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const src = indices[i] * 16;
    for (let j = 0; j < 16; j++) result[i * 16 + j] = data[src + j];
  }
  return result;
}

export function createField(aspect) {
  const rand = randomStream();
  const span = Math.max(0.54, Math.min(1.32, aspect / 1.6));
  const extent = aspect * 0.62 + 0.62;
  // Sort in double precision before packing to preserve the original solar
  // disc's alpha order even for near-coincident specks.
  let data = new Float64Array(16 * 132000),
    cursor = 0;
  // Layout: mean.xyz, type; tangent.xyz, sigma; albedo.rgb, alpha;
  // strand coordinate, sheet, seed, aspect ratio of the ellipsoid.
  function add(x, y, z, kind, slope, radius, r, g, b, alpha, t, sheet, aspect) {
    if (cursor === data.length) {
      const next = new Float64Array(data.length * 2);
      next.set(data);
      data = next;
    }
    data[cursor++] = x;
    data[cursor++] = y;
    data[cursor++] = z;
    data[cursor++] = kind;
    data[cursor++] = 1;
    data[cursor++] = slope;
    data[cursor++] = 0;
    data[cursor++] = radius;
    data[cursor++] = r;
    data[cursor++] = g;
    data[cursor++] = b;
    data[cursor++] = alpha;
    data[cursor++] = t;
    data[cursor++] = sheet;
    data[cursor++] = rand();
    data[cursor++] = aspect;
  }
  // The solar disc is itself particulate, including sparse escaping flecks.
  const radius = 0.13 * Math.min(1, aspect * 1.6);
  for (let i = 0; i < 2240; i++) {
    const a = rand() * tau,
      r = Math.sqrt(rand()) + (i < 250 ? rand() ** 4 * 0.22 : 0);
    const x = cos(a) * r,
      y = sin(a) * r;
    const f = clamp(0.5 - y * 0.5);
    const s = ((2.1 + rand() * 1.95) * radius) / 100;
    add(
      x * radius * sun[2],
      sun[1] + y * radius * sun[2],
      sun[2] - 0.7 * Math.sqrt(Math.max(0, 1 - r * r)),
      1,
      0.07 * sin(x * 6),
      s * sun[2],
      1.45,
      1.01 - 0.62 * f,
      0.72 - 0.55 * f,
      r <= 1 ? 0.94 : 0.24,
      r,
      0,
      1.25,
    );
  }
  for (let layer = 0; layer < folds.length; layer++) {
    const [depth, knots, drop, shear, spacing, warm] = folds[layer];
    const gap = spacing / 795;
    const rows = Math.ceil((drop / gap) * 0.88);
    const altitude = (u, t) => {
      const k = u / span;
      const v = k - t * shear + sin(k * 7 + layer) * t * 0.06;
      return (
        profile(knots, v) +
        drop * t ** 1.46 +
        (0.016 * sin(11 * v + layer * 2 + t * 6) +
          0.007 * sin(v * 22 + t * 13 + layer) +
          0.003 * sin(v * 60 + t * 8)) *
          (0.5 + t) +
        t * 0.043 * cos(6 * k + layer + t * 5)
      );
    };
    for (let j = 0; j < rows; j++) {
      const t = j / rows;
      const z = depth * (1 - 0.31 * t);
      for (let k = -extent; k < extent; k += gap) {
        const u = k + (rand() - 0.5) * gap * 0.42 + gap * 1.35 * sin(j * 0.33 + k * 5);
        const p = t + ((rand() - 0.5) * 0.21) / rows;
        const v = altitude(u, Math.max(0, p)) + (rand() - 0.5) * 0.15 * gap;
        const slope = (altitude(u - 0.002, t) - altitude(u + 0.002, t)) / 0.004;
        const bend = u / span - shear * t;
        const ripple = sin(48 * t + 6 * sin(7 * bend + layer) + bend * 9) * 0.5 + 0.5;
        const seam = sin(115 * t + sin(13 * bend) * 5 + layer * 4) * 0.5 + 0.5;
        const ridge = exp(-t * (6.4 + 2.8 * sin(6 * bend)));
        const silk = 0.42 * hill((t - 0.48 - 0.15 * sin(6 * bend + layer)) / 0.102);
        const shine = (ridge + 0.087 + 0.147 * ripple ** 6 + 0.09 * seam ** 5 + silk) * (1 - t * 0.9);
        const sunlit = hill((bend + 0.06 * sin(layer * 4 + t * 9)) / (0.36 + 0.16 * sin(layer)));
        const peach = clamp(
          warm * 0.23 + sunlit * (1.18 - layer * 0.11) + 0.21 * sin(bend * 6 + layer * 1.23),
        );
        const brightness = shine * (0.7 + rand() * 0.57);
        const glint = rand() ** 20 * 1.2 * shine;
        const shadow = 0.013 + 0.036 * (1 - layer / 6);
        const red = shadow + brightness * (0.16 + peach * 1.09) + glint;
        const green = shadow * 0.91 + brightness * (0.42 + peach * 0.22) + glint * 0.81;
        const blue = shadow * 3.4 + brightness * (1.11 - peach * 0.76) + glint * 0.73;
        const rad = gap * z * (0.43 + rand() * 0.116);
        add(u * z, (0.5 - v) * z, z, 0, slope, rad, red, green, blue, 0.94, t, layer, 1.2 + rand() * 0.45);
        if (j < 4 && rand() < 0.34) {
          const height = rand() ** 3 * (0.054 + layer * 0.01);
          add(
            u * z,
            (0.5 - v + height) * z,
            z,
            2,
            slope,
            rad * (0.3 + rand() * 0.58),
            red + 0.22,
            green + 0.13,
            blue,
            0.32 + rand() * 0.5,
            t,
            layer,
            1.15,
          );
        }
      }
    }
  }
  // Free motes give the camera a point of reference between surfaces.
  for (let i = 0; i < 3600; i++) {
    const z = 2.5 + rand() ** 0.65 * 60;
    const u = (rand() - 0.5) * extent * 2,
      v = rand() * 1.5 - 0.25;
    const s = (0.00048 + rand() ** 5 * 0.0028) * (1 + 2 / z);
    const sunlit = hill(u / span / 0.56);
    add(
      u * z,
      (0.5 - v) * z,
      z,
      3,
      0,
      s * z,
      0.54 + 0.6 * sunlit,
      0.67,
      0.95 - 0.32 * sunlit,
      0.13 + rand() ** 2 * 0.66,
      rand(),
      0,
      1.04,
    );
  }
  // Camera movement is constrained to the front hemisphere. Sort the layers
  // by their slicing planes, including all the motes that lie between them.
  return depthOrder(data, cursor / 16);
}
