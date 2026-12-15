// CPU-only, not FPS. Compare the same depth buckets with/without gathering
// sorted records into a second contiguous buffer for each camera angle.
import { source } from '../app/engine/public/lab/sources.js';
import { triangles, sampleSurface } from '../app/engine/public/lab/surface.js';
import { depthBuckets, orbit } from '../app/engine/public/lab/orbit.js';

const mesh = triangles(await source('teapot'));
const views = Array.from({ length: 90 }, (_, i) => orbit((i * Math.PI) / 45, -0.26, 1, 1.6).view);
for (const count of [36000, 144000]) {
  const field = sampleSurface(mesh, count);
  const sorted = new Float32Array(field.length);
  const order = depthBuckets(field);
  const times = [[], []];
  for (let pass = 0; pass < 4; pass++) {
    for (const view of views) {
      const start = performance.now();
      const ids = order(view);
      const ready = performance.now();
      for (let i = 0; i < count; i++) {
        const offset = ids[i] * 16;
        for (let j = 0; j < 16; j++) sorted[i * 16 + j] = field[offset + j];
      }
      const end = performance.now();
      if (pass) {
        times[0].push(ready - start);
        times[1].push(end - start);
      }
    }
  }
  for (const [i, series] of times.entries()) {
    series.sort((a, b) => a - b);
    const ms = (q) => series[Math.floor(q * series.length)].toFixed(2);
    console.log(
      `${count} ${i ? 'repacked' : 'indices'}: ${ms(0.5)} ms median, ${ms(0.95)} ms p95, ${count * (i ? 64 : 4)} bytes/orbit frame`,
    );
  }
}
