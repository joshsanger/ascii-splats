import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { generate } from '../app/engine/public/afterglow/generate.js';
import { depthOrder } from '../app/engine/public/afterglow/field.js';
import { distanceAt, trackRadius, worldOrder, worldView } from '../app/engine/public/cinema/world.js';
import { scenes, sceneKeys } from '../app/engine/public/afterglow/library.js';

test('gallery keeps stable links and previews', () => {
  assert.deepEqual(sceneKeys, [
    'solar-tide',
    'pelagia',
    'nightbloom',
    'luna',
    'borealis',
    'slow-burn',
    'night-express',
  ]);
  for (const key of sceneKeys) assert(existsSync(new URL(`../public/scenes/${key}.webp`, import.meta.url)));
});

test('depth packing preserves exact order, signed layers and generation-order ties', () => {
  const depths = [2, 1, -0, -5, 0, -1, 3, -5, 2, 1 + 2 ** -23, -1 - 2 ** -23, 1 + 2 ** -40];
  for (const Type of [Float32Array, Float64Array]) {
    const field = new Type(16 * (depths.length + 1));
    for (let i = 0; i < depths.length; i++) {
      field[16 * i] = i;
      field[16 * i + 2] = depths[i];
    }
    const expected = depths.map((_, i) => i).sort((a, b) => field[16 * b + 2] - field[16 * a + 2]);
    const ids = (sorted) => Array.from(sorted.filter((_, i) => i % 16 === 0));
    assert.deepEqual(ids(depthOrder(field, depths.length)), expected);
    if (Type === Float32Array) {
      const layers = new Float32Array([99, ...depths]).subarray(1);
      for (let i = 0; i < depths.length; i++) field[16 * i + 2] = 0;
      assert.deepEqual(ids(depthOrder(field, depths.length, layers)), expected);
    }
  }
});

for (const train of [false, true]) {
  test(`${train ? 'Train' : 'Alpine'} culling preserves visible glyphs and stable bucket order`, () => {
    const data = generate(train ? { study: 'train' } : { id: 4 });
    const full = worldOrder(data, train),
      clipped = worldOrder(data, train);
    for (const [aspect, yaw, pitch, zoom, time] of [
      [1.6, 0, 0, 1, 0],
      [1.6, 0, 0, 5, 9],
      [0.46, Math.PI, -0.4, 2, 21],
      [0.46, -1.5, -1.31, 1, 44],
    ]) {
      const { camera } = worldView(train, aspect, yaw, pitch, zoom);
      const ids = clipped(camera, time, aspect, 1.55);
      assert.ok(ids.length < data.length / 16);
      assert.equal(clipped(camera, time, aspect, 1.55), ids);
      const kept = new Uint8Array(data.length / 16);
      for (const i of ids) kept[i] = 1;
      assert.deepEqual(
        full(camera, time).filter((i) => kept[i]),
        ids,
      );
      // Independently project every rejected centre using the shader's clipping margin.
      const { view: v, eye, focal } = camera;
      const angle = distanceAt(time) / trackRadius,
        c = Math.cos(angle),
        s = Math.sin(angle);
      for (let i = 0; i < kept.length; i++) {
        if (kept[i]) continue;
        const j = i * 16,
          kind = data[j + 3];
        let x = data[j],
          y = data[j + 1],
          z = data[j + 2];
        if (kind >= 40) [x, z] = [c * x + s * (z - trackRadius), c * (z - trackRadius) - s * x + trackRadius];
        x -= eye[0];
        y -= eye[1];
        z -= eye[2];
        const depth = v[2] * x + v[5] * y + v[8] * z;
        const margin = 3 * 1.55 * data[j + 7] * data[j + 15];
        const outside = (k, slope) =>
          Math.abs(v[k] * x + v[k + 3] * y + v[k + 6] * z) > depth * (slope + 0.17) + margin * (1 + slope);
        assert.ok(depth < 0.28 || outside(0, aspect / (2 * focal)) || outside(1, 0.5 / focal));
      }
    }
  });
}

test('Borealis surrounds the camera and reverses its order on a half turn', () => {
  const field = generate({ id: 4, aspect: 1.6 });
  assert(field.every(Number.isFinite));
  const groups = new Map();
  for (let j = 0; j < field.length; j += 16) {
    const kind = field[j + 3];
    const quadrant = (field[j] > 0 ? 1 : 0) + (field[j + 2] > 0 ? 2 : 0);
    groups.set(kind, (groups.get(kind) ?? 0) | (1 << quadrant));
  }
  for (const kind of [13, 14, 15, 16, 18, 26]) assert.equal(groups.get(kind), 15);
  const order = worldOrder(field, false);
  for (const yaw of [0, Math.PI / 2, Math.PI]) {
    const camera = worldView(false, 1.6, yaw, 0, 1).camera;
    const ids = order(camera, 0);
    assert.equal(new Set(ids).size, field.length / 16);
    assert.equal(order(camera, 1), ids);
    let previous = Infinity;
    for (const id of ids) {
      const j = id * 16,
        v = camera.view;
      const d = field[j] * v[2] + field[j + 1] * v[5] + field[j + 2] * v[8];
      assert(d <= previous + 0.022);
      previous = d;
    }
  }
});
// The original gallery fields retain their fixed depth order.
for (const aspect of [1.6, 390 / 844]) {
  scenes.forEach(([name, , study], id) => {
    // The tracking studies use signed, layer-local depth (see cinema.test.js).
    if (study) return;
    test(`${name}, aspect ${aspect}: complete, ordered splat buffer`, () => {
      const field = generate({ id, aspect, original: true });
      assert(field instanceof Float32Array);
      assert.equal(field.length % 16, 0);
      if (id === 0 && aspect === 1.6) assert.equal(field.length / 16, 121220);
      assert(field.every(Number.isFinite));
      let previous = Infinity;
      let visible = 0;
      for (let i = 0; i < field.length; i += 16) {
        const z = field[i + 2];
        assert(z > 0 && z <= previous);
        previous = z;
        assert(field[i + 7] > 0 && field[i + 15] >= 1);
        assert(field[i + 11] >= 0 && field[i + 11] <= 1);
        if (Math.abs(field[i]) * 2 < z * aspect && Math.abs(field[i + 1]) * 2 < z) visible++;
      }
      assert(visible > 10000);
    });
  });
}
