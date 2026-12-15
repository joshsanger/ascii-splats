// Barramundi's normalized rest mesh faces -Z. Integrate the direction of a
// travelling wave along its spine, outwards from a fixed midpoint. Rotating
// the cross sections (rather than just offsetting X) keeps the tail's length.
export function swimCycle({ positions, normals }) {
  const frames = 60,
    duration = 2.4,
    stride = positions.length;
  const poses = new Float32Array(frames * 2 * stride);
  const segments = 128,
    mid = segments / 2,
    step = 7.2 / segments;
  const dx = new Float32Array(segments + 1),
    dz = new Float32Array(segments + 1);
  const x = new Float32Array(segments + 1),
    z = new Float32Array(segments + 1);
  for (let f = 0; f < frames; f++) {
    const phase = (Math.PI * 2 * f) / frames;
    const beat = 3 * phase + 0.22 * Math.sin(phase);
    const rise = 0.062 * Math.sin(phase);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = (0.038 + 0.57 * t ** 3) * Math.sin(beat - t * 6.4);
      dx[i] = Math.sin(angle);
      dz[i] = Math.cos(angle);
    }
    for (const sign of [-1, 1]) {
      for (let j = mid + sign; j >= 0 && j <= segments; j += sign) {
        const prev = j - sign,
          ds = (step * sign) / 2;
        x[j] = x[prev] + ds * (dx[j] + dx[prev]);
        z[j] = z[prev] + ds * (dz[j] + dz[prev]);
      }
    }
    const offset = 2 * f * stride;
    for (let i = 0; i < stride; i += 3) {
      const s = Math.max(0, Math.min(segments, positions[i + 2] / step + mid));
      const j = Math.min(segments - 1, Math.floor(s)),
        t = s - j;
      const sin = dx[j] * (1 - t) + dx[j + 1] * t,
        cos = dz[j] * (1 - t) + dz[j + 1] * t;
      const p = offset + i,
        n = p + stride;
      poses[p] = x[j] * (1 - t) + x[j + 1] * t + positions[i] * cos;
      poses[p + 1] = positions[i + 1] + rise;
      poses[p + 2] = z[j] * (1 - t) + z[j + 1] * t - positions[i] * sin;
      poses[n] = normals[i] * cos + normals[i + 2] * sin;
      poses[n + 1] = normals[i + 1];
      poses[n + 2] = normals[i + 2] * cos - normals[i] * sin;
    }
  }
  return { name: 'Swim', poses, frames, duration };
}
