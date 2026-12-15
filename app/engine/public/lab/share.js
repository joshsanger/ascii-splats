import { randomStream } from '../afterglow/field.js';
import { oct } from './packing.js';

// The shuffle and six LCG calls per sample are part of the ASPL 2 wire format.
// Store a recipe only after proving it reproduces every float32 glyph seed.
export function sampleSlots(count, seed, progressive) {
  const slots = Uint32Array.from({ length: count }, (_, i) => i);
  if (progressive) {
    const shuffle = randomStream(seed ^ 0x53ad);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(shuffle() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
  }
  return slots;
}

function seeds({ capacity, seed, progressive }, count) {
  const result = new Float32Array(count);
  const slots = progressive ? sampleSlots(capacity, seed, true) : null,
    rand = randomStream(seed);
  let next = 0;
  for (let i = 0; i < capacity; i++) {
    rand();
    rand();
    rand();
    const value = rand();
    if (slots) {
      if (slots[i] < count) result[slots[i]] = value;
    } else if (i === Math.floor(((next + 0.5) * capacity) / count)) result[next++] = value;
    rand();
    rand();
  }
  return result;
}

export const MAX_SPLATS = 1000000;
const channels = [0, 1, 2, 7, 15, 8, 9, 10];
const header = 80;
export const shareLimit = (recipe) => (recipe ? 72000 : 48000);
export const shareBytes = (count, width) => header + count * width;

function unfold(q, bits, out, j) {
  const mask = (1 << bits) - 1;
  let x = (2 * (q & mask)) / mask - 1,
    y = (2 * ((q >>> bits) & mask)) / mask - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const old = x;
    x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
    y = (1 - Math.abs(old)) * (y < 0 ? -1 : 1);
  }
  const inv = 1 / Math.sqrt(x * x + y * y + z * z);
  out[j] = x * inv;
  out[j + 1] = y * inv;
  out[j + 2] = z * inv;
}

// Choose a well-distributed subset only for the explicitly capped share mode.
// Progressive fields already have a uniform prefix. Otherwise take an evenly
// stratified subset, applying the same selection when replaying the seeds.
export function shareBody(input, recipe) {
  const original = input.length / 16;
  if (
    recipe &&
    (!Number.isInteger(recipe.seed) ||
      !Number.isInteger(recipe.capacity) ||
      recipe.capacity < original ||
      recipe.capacity > MAX_SPLATS)
  )
    throw Error('Invalid seed recipe.');
  const count = Math.min(original, shareLimit(recipe));
  const width = recipe ? 13 : 20;
  const data = new DataView(new ArrayBuffer(shareBytes(count, width)));
  const replay = recipe && seeds(recipe, count);
  const scale = Math.sqrt(original / count);
  const field = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const k = recipe?.progressive ? i : Math.floor(((i + 0.5) * original) / count);
    const j = i * 16;
    for (let d = 0; d < 16; d++) field[j + d] = input[k * 16 + d];
    field[j + 7] = Math.min(64, field[j + 7] * scale);
    if (replay && (field[j + 3] !== replay[i] || field[j + 11] !== input[11]))
      throw Error('Seed or opacity differs from source. Use lossless export.');
  }
  data.setUint32(0, recipe?.capacity ?? 0, true);
  data.setUint32(4, recipe?.seed ?? 0, true);
  data.setUint32(8, recipe?.progressive ? 1 : 0, true);
  data.setFloat32(12, field[11], true);
  const low = [],
    mult = [];
  for (const [i, d] of channels.entries()) {
    let lo = Infinity,
      hi = -Infinity;
    for (let j = d; j < field.length; j += 16) {
      lo = Math.min(lo, field[j]);
      hi = Math.max(hi, field[j]);
    }
    data.setFloat32(16 + 8 * i, lo, true);
    data.setFloat32(20 + 8 * i, hi, true);
    low[d] = lo;
    mult[d] = hi === lo ? 0 : (i < 3 ? 65535 : i < 5 ? 63 : 255) / (hi - lo);
  }
  const quant = (j, d) => Math.round((field[j + d] - low[d]) * mult[d]);
  for (let i = 0, j = 0, p = header; i < count; i++, j += 16, p += width) {
    for (let d = 0; d < 3; d++) data.setUint16(p + 2 * d, quant(j, d), true);
    const normal = oct(field[j + 12], field[j + 13], field[j + 14], 10);
    data.setUint32(p + 6, normal | (quant(j, 7) << 20) | (quant(j, 15) << 26), true);
    for (let d = 0; d < 3; d++) data.setUint8(p + 10 + d, quant(j, d + 8));
    if (!recipe) {
      data.setFloat32(p + 13, field[j + 3], true);
      data.setUint8(p + 17, Math.round(255 * field[j + 11]));
      data.setUint16(p + 18, oct(field[j + 4], field[j + 5], field[j + 6], 8), true);
    }
  }
  return { data, count, width };
}

export function readShare(data, count, width) {
  const capacity = data.getUint32(0, true),
    seed = data.getUint32(4, true),
    progressive = !!data.getUint32(8, true);
  const recipe = width === 13 ? { capacity, seed, progressive } : null;
  if (
    count > shareLimit(recipe) ||
    data.getUint32(8, true) > 1 ||
    (recipe ? capacity < count || capacity > MAX_SPLATS : capacity !== 0 || seed !== 0 || progressive)
  )
    throw Error('Invalid compact capacity.');
  const replay = recipe && seeds(recipe, count);
  const field = new Float32Array(count * 16),
    low = [],
    step = [];
  for (const [i, d] of channels.entries()) {
    low[d] = data.getFloat32(16 + 8 * i, true);
    const hi = data.getFloat32(20 + 8 * i, true);
    if (!Number.isFinite(low[d]) || !Number.isFinite(hi) || low[d] > hi)
      throw Error('Invalid compact range.');
    step[d] = (hi - low[d]) / (i < 3 ? 65535 : i < 5 ? 63 : 255);
  }
  for (let i = 0, j = 0, p = header; i < count; i++, j += 16, p += width) {
    for (let d = 0; d < 3; d++) field[j + d] = low[d] + step[d] * data.getUint16(p + 2 * d, true);
    const q = data.getUint32(p + 6, true);
    unfold(q, 10, field, j + 12);
    field[j + 7] = low[7] + step[7] * ((q >>> 20) & 63);
    field[j + 15] = low[15] + step[15] * (q >>> 26);
    for (let d = 0; d < 3; d++) field[j + 8 + d] = low[d + 8] + step[d + 8] * data.getUint8(p + 10 + d);
    if (recipe) {
      field[j + 3] = replay[i];
      field[j + 11] = data.getFloat32(12, true);
      const x = field[j + 12],
        y = field[j + 13],
        z = field[j + 14],
        pole = Math.abs(y) > 0.995;
      const inv = 1 / Math.hypot(z, pole ? y : x);
      field[j + 4] = pole ? 0 : z * inv;
      field[j + 5] = pole ? -z * inv : 0;
      field[j + 6] = (pole ? y : -x) * inv;
    } else {
      field[j + 3] = data.getFloat32(p + 13, true);
      field[j + 11] = data.getUint8(p + 17) / 255;
      unfold(data.getUint16(p + 18, true), 8, field, j + 4);
    }
  }
  return { field, recipe };
}
