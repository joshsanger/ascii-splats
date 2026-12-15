import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { generate } from '../src/afterglow/generate.js';
import { scenes, sceneKeys } from '../src/afterglow/library.js';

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

import { worldOrder, worldView } from '../src/cinema/world.js';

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
