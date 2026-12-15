import { DataUtils } from 'three';

// Octahedral unit vectors: fold the lower hemisphere into the four corners.
export function oct(x, y, z, bits) {
  const scale = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
  x *= scale;
  y *= scale;
  if (z < 0) {
    const old = x;
    x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
    y = (1 - Math.abs(old)) * (y < 0 ? -1 : 1);
  }
  const half = ((1 << bits) - 1) * 0.5;
  return Math.round((x + 1) * half) | (Math.round((y + 1) * half) << bits);
}

const rgb = (x) => Math.round(Math.min(1, Math.max(0, x / 2)) * 1023);

// Three RG32UI texels. Animated records substitute exact barycentric weights
// and a vertex index for position/normal. The seed is never quantized.
export function packRecords(field, bindings) {
  const words = new Uint32Array(Math.ceil(field.length / (16 * 512)) * 3072);
  const floats = new Float32Array(words.buffer);
  let extent = 0;
  if (!bindings)
    for (let j = 0; j < field.length; j += 16)
      extent = Math.max(extent, Math.abs(field[j]), Math.abs(field[j + 1]), Math.abs(field[j + 2]));
  const scale = 32767 / (extent || 1);
  for (let i = 0, j = 0, h = 0; i < field.length; i += 16, j += 6, h += 3) {
    if (bindings) {
      floats[j] = bindings[h + 1];
      floats[j + 1] = bindings[h + 2];
      words[j + 2] = bindings[h] / 3;
    } else {
      words[j] = Math.round(field[i] * scale + 32768) | (Math.round(field[i + 1] * scale + 32768) << 16);
      const tangent = oct(field[i + 4], field[i + 5], field[i + 6], 8);
      words[j + 1] = Math.round(field[i + 2] * scale + 32768) | (tangent << 16);
      words[j + 2] = oct(field[i + 12], field[i + 13], field[i + 14], 16);
    }
    floats[j + 3] = field[i + 3];
    // Generated splats follow contours; reconstruct the tangent from the
    // normal rather than magnifying 8-bit errors near a projected pole.
    const pole = Math.abs(field[i + 13]) > 0.995;
    const contour =
      !bindings &&
      Math.abs(pole ? field[i + 4] : field[i + 5]) < 1e-6 &&
      Math.abs(field[i + 4] * field[i + 12] + field[i + 5] * field[i + 13] + field[i + 6] * field[i + 14]) <
        1e-5;
    words[j + 4] =
      rgb(field[i + 8]) |
      (rgb(field[i + 9]) << 10) |
      (rgb(field[i + 10]) << 20) |
      (contour ? 1 << 30 : 0) |
      (pole ? 1 << 31 : 0);
    words[j + 5] =
      DataUtils.toHalfFloat(field[i + 7]) |
      (Math.round(field[i + 11] * 255) << 16) |
      (Math.round(
        field[i + 15] <= 2 ? (field[i + 15] - 1) * 224 : 224 + (31 * Math.log2(field[i + 15] / 2)) / 5,
      ) <<
        24);
  }
  return { words, extent };
}
