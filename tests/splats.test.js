import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DataTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { encode, decode } from '../app/engine/public/lab/codec.js';
import { fromFile, fromMesh, fromSDF } from '../app/engine/public/lab/convert.js';
import { poseAt, pairFields, morphInto } from '../app/engine/public/lab/motion.js';
import { depthBuckets } from '../app/engine/public/lab/orbit.js';
import { swimCycle } from '../app/engine/public/lab/swim.js';
import manifest from '../package.json' with { type: 'json' };
import { Splats } from '../src/ascii-splats.js';

const sphere = (x, y, z) => Math.hypot(x, y, z) - 0.7;
const example = async (name) =>
  new File([await readFile(new URL(`../public/models/${name}.glb`, import.meta.url))], `${name}.glb`);

test('the browser API exposes the package version', () => {
  assert.match(Splats.version, /^\d+\.\d+\.\d+$/);
  assert.equal(Splats.version, manifest.version);
});

test('bundled sculptures and fish contain the expected geometry', async () => {
  for (const [name, faces] of [
    ['lion_head', 47214],
    ['horse_statue_01', 22388],
    ['fish', 3864],
  ]) {
    const a = await fromFile(await example(name), { texture: false, count: 1024 });
    assert.equal(a.positions.length / 9, faces);
    assert.ok(a.field.every(Number.isFinite));
  }
});

test('Run clip: a glyph follows the same barycentric attachment and loops back to the exact pose', async () => {
  const asset = await fromFile(await example('Fox'), {
    count: 2500,
    clip: 2,
    texture: false,
    progressive: true,
  });
  assert.deepEqual(asset.clips, ['Survey', 'Walk', 'Run']);
  const out = asset.field.slice();
  const frame = (t) => poseAt(asset, t, out, 2500);
  frame(0);
  const start = out.slice();
  frame(asset.animation.duration * 0.31);
  let changed = 0;
  for (let i = 0; i < 2500; i++) {
    const j = i * 16,
      h = i * 3,
      p = asset.bindings[h],
      u = asset.bindings[h + 1],
      v = asset.bindings[h + 2];
    const x = asset.positions[p] * u + asset.positions[p + 3] * v + asset.positions[p + 6] * (1 - u - v);
    assert.ok(Math.abs(x - out[j]) < 1e-5);
    if (Math.abs(out[j] - start[j]) > 0.01) changed++;
    assert.equal(out[j + 3], start[j + 3]);
    assert.ok(Math.abs(Math.hypot(out[j + 12], out[j + 13], out[j + 14]) - 1) < 1e-5);
  }
  assert.ok(changed > 250);
  frame(asset.animation.duration);
  assert.deepEqual(out, start);
});

test('Barramundi: swim loops in place with a larger tail beat than head movement', async () => {
  const fish = await fromFile(await example('fish'), { cycle: swimCycle, texture: false, count: 1600 });
  assert.deepEqual(fish.clips, ['Swim']);
  const out = fish.field.slice();
  const frame = (t) => poseAt(fish, t, out, 1600);
  frame(0);
  const start = out.slice();
  let head = 0,
    middle = 0,
    tail = 0;
  for (let step = 1; step < 24; step++) {
    frame((fish.animation.duration * step) / 24);
    for (let i = 0; i < out.length; i += 16) {
      const z = fish.field[i + 2],
        sway = Math.abs(fish.field[i] - out[i]);
      if (z < -2) head = Math.max(head, sway);
      if (Math.abs(z) < 0.2) middle = Math.max(middle, sway);
      if (z > 2) tail = Math.max(tail, sway);
      assert.equal(out[i + 3], start[i + 3]);
      assert.equal(out[i + 8], start[i + 8]);
    }
  }
  assert.ok(middle < 0.05 && head < 0.2 && tail > 0.5);
  frame(fish.animation.duration);
  assert.deepEqual(out, start);
});

test('UV spectrum follows UV coordinates, not the camera or reference geometry', () => {
  const plane = new Mesh(new PlaneGeometry());
  const options = { count: 100, ink: 'uv' };
  const a = fromMesh(plane, options);
  const uv = plane.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 0.4);
  const b = fromMesh(plane, options);
  assert.deepEqual(a.positions, b.positions);
  assert.deepEqual(a.normals, b.normals);
  for (let i = 0; i < a.field.length; i += 16) {
    assert.deepEqual(a.field.slice(i, i + 8), b.field.slice(i, i + 8));
    assert.notDeepEqual(a.field.slice(i + 8, i + 11), b.field.slice(i + 8, i + 11));
  }
  const { field } = fromSDF(sphere, { count: 250, ink: 'prism', resolution: 20 });
  assert.ok(field.every(Number.isFinite));
});

test('UVs are interpolated per sample, not averaged across a triangle', () => {
  const map = new DataTexture(new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255]), 2, 1);
  const plane = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map }));
  const { field } = fromMesh(plane, { count: 512 });
  for (let j = 0; j < field.length; j += 16) {
    const red = field[j] < 0;
    assert.ok(field[j + (red ? 8 : 10)] > 0.99);
    assert.equal(field[j + (red ? 10 : 8)], 0);
  }
});

test('stable progressive subsets are resorted on size or pose change, not on repeat draws', () => {
  const { field } = fromSDF(sphere, { count: 5000, resolution: 24, progressive: true });
  const order = depthBuckets(field),
    view = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  assert.equal(order(view, 250).length, 250);
  assert.equal(order(view, 250), null);
  assert.equal(order(view, 5000).length, 5000);
  assert.equal(order(view, 250, true).length, 250);
  const octants = new Set();
  for (let i = 0; i < 250 * 16; i += 16) octants.add([0, 1, 2].map((d) => Math.sign(field[i + d])).join());
  assert.equal(octants.size, 8);
});

test('morph is a permutation of target positions with the original glyph seeds', () => {
  const a = fromSDF(sphere, { count: 500, resolution: 20 }).field;
  const b = fromMesh(new Mesh(new PlaneGeometry()), { count: 500, seed: 77 }).field;
  const end = pairFields(a, b),
    out = a.slice();
  const coords = (f) =>
    Array.from({ length: f.length / 16 }, (_, i) => f.slice(i * 16, i * 16 + 3).join()).sort();
  morphInto(a, end, 1, out);
  assert.deepEqual(coords(out), coords(b));
  morphInto(a, end, 0.5, out);
  assert.ok(out.every(Number.isFinite));
  for (let j = 0; j < out.length; j += 16) assert.equal(a[j + 3], out[j + 3]);
  assert.throws(() => pairFields(a, b.slice(16)), /equal/);
});

test('ASPL v1 is lossless, compressed and bounded; credit survives file import', async () => {
  const { field } = fromSDF(sphere, { resolution: 16, count: 512 });
  const blob = await encode(field, 'Fox · CC BY 4.0');
  assert.ok(blob.size < field.byteLength);
  const copy = await fromFile(new File([blob], 'saved.asplat'));
  assert.equal(copy.credit, 'Fox · CC BY 4.0');
  assert.deepEqual(copy.field, field);
  const bad = await blob.arrayBuffer();
  new DataView(bad).setUint32(8, 1, true);
  await assert.rejects(decode(new Blob([bad])), /Oversized/);
  new DataView(bad).setUint32(8, 1000001, true);
  await assert.rejects(decode(new Blob([bad])), /header/);
  await assert.rejects(decode(blob.slice(0, blob.size - 9)));
  field[0] = NaN;
  await assert.rejects(encode(field), /Invalid/);
});
