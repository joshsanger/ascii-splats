import test from 'node:test';
import assert from 'node:assert/strict';
import { scenes, sceneOrder } from '../app/engine/public/afterglow/library.js';
import { scores } from '../app/engine/public/afterglow/scores.js';

test('Nightbloom opens first and navigation visits every score once', () => {
  assert.equal(scenes[sceneOrder[0]][0], 'Nightbloom');
  assert.deepEqual(
    [...sceneOrder].sort(),
    scenes.map((_, id) => id),
  );
  assert.deepEqual(
    scores.map((score) => score.name),
    scenes.map(([name]) => name),
  );
});

for (const score of scores) {
  test(`${score.name}: melody variations fit the meter and chord voicing`, () => {
    const steps = score.bass.length;
    assert.match(score.bass, /^[.12]+$/);
    for (const part of [score.kick, score.rim, score.hats]) {
      assert.equal(part.length, steps);
      assert.match(part, /^[.x]+$/);
    }
    for (const [chord, a, b] of score.bars) {
      assert.equal(chord.length, 6);
      assert(chord.every(Number.isFinite));
      assert.notEqual(a, b);
      for (const melody of [a, b]) {
        assert.equal(melody.length, steps);
        assert.match(melody, /^[.1-9]+$/);
      }
    }
    assert((score.echo * 30) / score.bpm < 2);
  });
}
