import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, PlaneGeometry } from 'three';
import { encode, decode } from '../app/engine/public/lab/codec.js';
import { fromMesh, fromSDF } from '../app/engine/public/lab/convert.js';
import { morphInto, poseAt, poseStep } from '../app/engine/public/lab/motion.js';
import { depthBuckets, orbit } from '../app/engine/public/lab/orbit.js';
import { packRecords } from '../app/engine/public/lab/packing.js';
import { swimCycle } from '../app/engine/public/lab/swim.js';

const sphere = (count, options = {}) =>
  fromSDF((x, y, z) => Math.hypot(x, y, z) - 0.75, {
    resolution: 16,
    count,
    ink: 'prism',
    seed: 1852,
    ...options,
  });

test('ASPL v2 keeps the original shuffle and glyph stream even if the sampler evolves', async () => {
  const { field, recipe } = fromMesh(new Mesh(new PlaneGeometry()), { count: 8, seed: 467, progressive: true });
  const copy = await decode(await encode(field, '', { compact: true, recipe }));
  const bits = new Uint32Array(copy.field.buffer);
  assert.deepEqual(Array.from(bits.filter((_, i) => i % 16 === 3)), [
    1064590017, 1062607543, 1058006885, 1061128639, 1053952898, 1065159886, 1043960284, 1053031101,
  ]);
});

test('resident records use 24 bytes plus row padding and preserve seeds and attachment precision', () => {
  const { field, bindings } = sphere(1025, { cycle: swimCycle });
  for (const moving of [false, true]) {
    const { words, extent } = packRecords(field, moving ? bindings : null);
    assert.equal(words.byteLength, 3 * 512 * 24);
    const floats = new Float32Array(words.buffer);
    for (let i = 0; i < 1025; i++) {
      const h = i * 6,
        j = i * 16;
      assert.equal(floats[h + 3], field[j + 3]);
      if (moving) {
        assert.equal(words[h + 2] * 3, bindings[i * 3]);
        assert.equal(floats[h], bindings[i * 3 + 1]);
        assert.equal(floats[h + 1], bindings[i * 3 + 2]);
      } else {
        for (let d = 0; d < 3; d++) {
          const q = (words[h + (d >> 1)] >>> (16 * (d % 2))) & 65535;
          assert.ok(Math.abs(((q - 32768) * extent) / 32767 - field[j + d]) <= extent / 65534 + 1e-7);
        }
      }
    }
  }
});

test('scalar pose depths track the CPU snapshot through looping, morphs, cached draws and active prefixes', () => {
  const asset = sphere(4096, { cycle: swimCycle, progressive: true });
  const { animation, field } = asset;
  const order = depthBuckets(field, asset);
  const target = fromMesh(new Mesh(new PlaneGeometry()), { count: 4096 }).field;
  const posed = field.slice();
  const { view } = orbit(0.72, -0.42, 1, 1.6);
  assert.equal(poseStep(animation, animation.duration), 0);
  assert.ok(Math.abs(poseStep(animation, -animation.duration * 0.25) - animation.frames * 0.75) < 1e-6);
  for (const [time, mix, n] of [
    [0, 0, 4096],
    [0.337, 0, 4096],
    [0.337, 0.52, 4096],
    [0.337, 0.52, 151],
    [-0.002, 1, 2048],
    [2.399, 0, 4096],
  ]) {
    const step = poseStep(animation, time);
    poseAt(asset, time, posed, n);
    if (mix) morphInto(posed, target, mix, posed, n);
    const ids = order(view, n, false, step, target, mix);
    assert.equal(new Set(ids).size, n);
    let min = Infinity;
    for (const id of ids) {
      assert.ok(id < n);
      const j = id * 16;
      const depth = posed[j] * view[2] + posed[j + 1] * view[5] + posed[j + 2] * view[8];
      assert.ok(depth - min < 1 / 256 + 1e-6);
      min = Math.min(min, depth);
    }
    assert.equal(order(view, n, false, step, target, mix), null);
  }
});

test('compact progressive prefix keeps 72k exact seeds, colors, radius and credits within bounds', async () => {
  const { field, recipe } = sphere(240000, { progressive: true });
  const active = field.subarray(0, 72000 * 16);
  const credit = 'Fox · CC BY 4.0';
  const blob = await encode(active, credit, { compact: true, recipe });
  assert.ok(blob.size < 1000000);
  const copy = await decode(blob);
  assert.equal(copy.credit, credit);
  assert.deepEqual(copy.recipe, recipe);
  assert.equal(copy.field.length, active.length);
  for (let i = 0; i < active.length; i += 16) {
    assert.equal(copy.field[i + 3], active[i + 3]);
    assert.equal(copy.field[i + 11], active[i + 11]);
    assert.ok(Math.abs(copy.field[i + 7] / active[i + 7] - 1) < 0.002);
    for (let d = 0; d < 3; d++) {
      assert.ok(Math.abs(copy.field[i + d] - active[i + d]) < 0.000056);
      assert.ok(Math.abs(copy.field[i + 8 + d] - active[i + 8 + d]) < 0.004);
      assert.ok(Math.abs(copy.field[i + 12 + d] - active[i + 12 + d]) < 0.005);
    }
  }
  const reduced = await decode(await encode(field, credit, { compact: true, recipe }));
  assert.equal(reduced.field.length, active.length);
  assert.ok(Math.abs(reduced.field[7] / copy.field[7] - Math.sqrt(240000 / 72000)) < 1e-5);
});

test('compact stratification replays a fixed field and preserves literal seeds without a recipe', async () => {
  const { field, recipe } = sphere(85000);
  for (const [source, limit] of [
    [recipe, 72000],
    [null, 48000],
  ]) {
    const blob = await encode(field, 'a'.repeat(4096), { compact: true, recipe: source });
    assert.ok(blob.size < 1000000);
    const decoded = await decode(blob);
    assert.equal(decoded.field.length, limit * 16);
    for (let i = 0; i < limit; i++) {
      const k = Math.floor(((i + 0.5) * 85000) / limit);
      assert.equal(decoded.field[i * 16 + 3], field[k * 16 + 3]);
    }
    const again = await decode(await encode(decoded.field, '', { compact: true, recipe: decoded.recipe }));
    for (let j = 3; j < again.field.length; j += 16) assert.equal(again.field[j], decoded.field[j]);
  }
});

test('reject changed recipe data, bad sizes, invalid compact ranges and excessive replay capacity', async () => {
  const { field, recipe } = sphere(128, { progressive: true });
  const options = { compact: true, recipe };
  const blob = await encode(field, '', options);
  field[3] = 0;
  await assert.rejects(encode(field, '', options), /Seed/);
  const bytes = await blob.arrayBuffer();
  const header = new DataView(bytes, 0, 16);
  header.setUint32(8, 127, true);
  await assert.rejects(decode(new Blob([bytes])), /Oversized/);
  header.setUint32(8, 129, true);
  await assert.rejects(decode(new Blob([bytes])), /Truncated/);
  header.setUint32(8, 72001, true);
  await assert.rejects(decode(new Blob([bytes])), /header/);
  header.setUint32(8, 128, true);
  header.setUint16(6, 14, true);
  await assert.rejects(decode(new Blob([bytes])), /header/);
  const raw = await new Response(
    blob.slice(16).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  for (const [offset, bits] of [
    [0, 1000001],
    [8, 2],
    [16, 0x7fc00000],
  ]) {
    const body = new DataView(raw.slice());
    body.setUint32(offset, bits, true);
    const gzip = new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'));
    const bad = new Blob([blob.slice(0, 16), await new Response(gzip).blob()]);
    await assert.rejects(decode(bad), /Invalid compact/);
  }
  assert.throws(() => sphere(1000001), /count/);
});
