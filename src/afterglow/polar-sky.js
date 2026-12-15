import { randomStream } from './field.js';

// The loading sky and the distant splats share the same stars. Keep the
// terrain noise draw first so the rest of the seeded landscape is unchanged.
export function polarSky(aspect, put) {
  const rand = randomStream(8741);
  const width = Math.min(aspect, 3.6) + 1.08;
  const jitter = () => rand() - 0.5;
  const table = Float32Array.from({ length: 4096 }, jitter);
  for (let i = 0; i < 4300; i++) {
    const z = 95 + rand() * 20,
      s = rand() ** 9;
    put(
      jitter() * width * z,
      (rand() * 0.95 - 0.21) * z,
      z,
      15,
      0.79,
      0.91,
      1.18,
      0.26 + 0.74 * rand(),
      z * (0.00048 + 0.00155 * s),
      0,
      1,
      0,
      0,
    );
  }
  return { rand, width, jitter, table };
}
