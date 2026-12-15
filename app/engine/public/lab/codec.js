import { MAX_SPLATS as limit, readShare, shareBody, shareBytes, shareLimit } from './share.js';

const stride = 16,
  headerSize = 16;
const utf8 = new TextEncoder();
function validate(field) {
  if (
    !(field instanceof Float32Array) ||
    field.length % stride ||
    !field.length ||
    field.length > limit * stride ||
    !field.every(Number.isFinite)
  )
    throw Error('Invalid splat records.');
  for (let i = 0; i < field.length; i += stride) {
    if (
      Math.max(Math.abs(field[i]), Math.abs(field[i + 1]), Math.abs(field[i + 2])) > 64 ||
      field[i + 3] < 0 ||
      field[i + 3] > 1 ||
      field[i + 7] <= 0 ||
      field[i + 7] > 64 ||
      field[i + 11] < 0 ||
      field[i + 11] > 1 ||
      field[i + 15] < 1 ||
      field[i + 15] > 64 ||
      Math.hypot(field[i + 4], field[i + 5], field[i + 6]) < 1e-6
    )
      throw Error('Invalid splat attributes.');
  }
}

// ASPL v1: fixed little-endian header, UTF-8 attribution, then gzip of
// column-major float32 values. Deinterleaving makes constants compress well.
// ASPL v2 is opt-in: size-capped, quantized records with exact glyph seeds.
export async function encode(field, credit = '', { compact = false, recipe = null } = {}) {
  validate(field);
  const share = compact ? shareBody(field, recipe) : null;
  const count = share?.count ?? field.length / stride;
  const info = utf8.encode(credit);
  if (info.length > 4096) throw Error('Credit too long.');
  const header = new DataView(new ArrayBuffer(headerSize));
  header.setUint32(0, 0x4153504c);
  header.setUint16(4, compact ? 2 : 1, true);
  header.setUint16(6, share?.width ?? stride, true);
  header.setUint32(8, count, true);
  header.setUint32(12, info.length, true);
  const data = share?.data ?? new DataView(new ArrayBuffer(field.byteLength));
  if (!compact)
    for (let d = 0; d < stride; d++)
      for (let i = 0; i < count; i++) data.setFloat32(4 * (d * count + i), field[i * stride + d], true);
  const body = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
  const blob = new Blob([header, info, await new Response(body).blob()], {
    type: 'application/octet-stream',
  });
  if (compact && blob.size >= 1000000) throw Error('Share exceeds 1 MB.');
  return blob;
}

export async function decode(blob) {
  if (!(blob instanceof Blob) || blob.size < headerSize || blob.size > 65000000)
    throw Error('Invalid .asplat size.');
  const header = new DataView(await blob.slice(0, headerSize).arrayBuffer());
  const version = header.getUint16(4, true),
    width = header.getUint16(6, true);
  const count = header.getUint32(8, true),
    length = header.getUint32(12, true);
  if (
    header.getUint32(0) !== 0x4153504c ||
    !(
      (version === 1 && width === stride) ||
      (version === 2 && (width === 13 || width === 20) && count <= shareLimit(width === 13))
    ) ||
    !count ||
    count > limit ||
    length > 4096 ||
    headerSize + length >= blob.size ||
    (version === 2 && blob.size >= 1000000)
  )
    throw Error('Unsupported .asplat header.');
  const credit = await blob.slice(headerSize, headerSize + length).text();
  const bytes = new Uint8Array(version === 2 ? shareBytes(count, width) : count * stride * 4);
  const reader = blob
    .slice(headerSize + length)
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  let cursor = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (cursor + value.length > bytes.length) {
      await reader.cancel();
      throw Error('Oversized .asplat body.');
    }
    bytes.set(value, cursor);
    cursor += value.length;
  }
  if (cursor !== bytes.length) throw Error('Truncated .asplat body.');
  const data = new DataView(bytes.buffer);
  if (version === 2) {
    const result = readShare(data, count, width);
    validate(result.field);
    return { ...result, credit };
  }
  const field = new Float32Array(count * stride);
  for (let d = 0; d < stride; d++)
    for (let i = 0; i < count; i++) field[i * stride + d] = data.getFloat32(4 * (d * count + i), true);
  validate(field);
  return { field, credit };
}
