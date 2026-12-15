import test from 'node:test';
import assert from 'node:assert/strict';
import { ember } from '../app/engine/public/cinema/ember.js';
import { express } from '../app/engine/public/cinema/express.js';

for (const build of [ember, express]) {
  test(`${build.name}: repeatable, finite instanced glyphs with valid material inputs`, () => {
    const field = build();
    assert.deepEqual(field, build());
    assert.equal(field.length % 16, 0);
    assert.ok(field.length / 16 < (build === express ? 410000 : 200000));
    assert.ok(field.every(Number.isFinite));
    const kinds = new Set(),
      wheels = new Set();
    const sides = new Set();
    let ash = 0,
      seams = 0;
    for (let j = 0; j < field.length; j += 16) {
      const kind = field[j + 3];
      kinds.add(kind);
      assert.ok(Math.abs(Math.hypot(field[j + 4], field[j + 5], field[j + 6]) - 1) < 1e-5);
      assert.ok(field[j + 7] > 0 && field[j + 15] >= 1);
      assert.ok(field[j + 11] >= 0 && field[j + 11] <= 1);
      assert.ok(field[j + 14] >= 0 && field[j + 14] <= 1);
      if (kind === 20) {
        if (field[j + 12] < 0) seams++;
        else ash++;
      }
      if (kind === 31) {
        // Spokes rotate about their axle, not the engine origin.
        const x = field[j + 12],
          r = field[j + 13];
        const center = x < -10.25 ? -12.835 : x < -5.18 ? -7.715 : x < -2.56 ? -3.835 : 0;
        const radius = 160 / (2 * Math.PI),
          turn = center / radius;
        const dx = field[j] * Math.cos(turn) + (field[j + 2] - radius) * Math.sin(turn) - (x - center);
        assert.ok(r > 0 && Math.hypot(dx, field[j + 1] + 1.31 - r) <= r);
        if (center === 0) sides.add(Math.sign(field[j + 2]));
        wheels.add(x);
      }
      if (kind === 40)
        assert.ok(Math.abs(Math.hypot(field[j], field[j + 2] - 80 / Math.PI) - 80 / Math.PI) < 1.1);
    }
    if (build === ember) {
      assert.deepEqual(kinds, new Set([20, 21, 22, 23]));
      assert.ok(ash > seams && seams > 1000);
    } else {
      assert.deepEqual(kinds, new Set([30, 31, 32, 33, 34, 35, 36, 37, 40, 41, 43]));
      assert.equal(wheels.size, 19);
      assert.deepEqual(sides, new Set([-1, 1]));
    }
  });
}
