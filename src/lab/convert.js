import { Mesh } from 'three';
import { distanceMesh, source } from './sources.js';
import { triangles, sampleSurface } from './surface.js';
import { bakeClip } from './motion.js';
import { decode } from './codec.js';
import { MAX_SPLATS } from './share.js';

export function fromMesh(
  root,
  {
    count = 36000,
    seed = 467,
    texture = true,
    ink = 'model',
    clip = 0,
    progressive = false,
    motion = true,
    cycle,
  } = {},
) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_SPLATS) throw Error('Invalid splat count.');
  const mesh = triangles(root, null, texture && ink !== 'copper', ink);
  const { positions, normals, ranges } = mesh;
  const painted = ranges.some((r) => r.paint);
  const action = motion && root.animations?.[clip];
  const animation = motion && cycle ? cycle(mesh) : action ? bakeClip(root, mesh, action) : null;
  const bindings = animation ? new Float32Array(count * 3) : null;
  const field = sampleSurface(mesh, count, seed, { bindings, progressive, ink });
  const clips = animation
    ? cycle
      ? [animation.name]
      : root.animations.map((c, i) => c.name || `Clip ${i + 1}`)
    : [];
  return {
    positions,
    normals,
    field,
    animation,
    bindings,
    clips,
    painted,
    progressive,
    recipe: { capacity: count, seed, progressive },
    credit: root.userData.credit,
    warning: action && !animation ? 'Clip exceeds the pose budget; showing rest pose.' : '',
  };
}

export function fromSDF(distance, options = {}) {
  const size = options.resolution ?? 72;
  if (!Number.isInteger(size) || size < 4 || size > 160) throw Error('Resolution must be 4–160.');
  return fromMesh(new Mesh(distanceMesh(distance, size)), options);
}

export async function fromFile(file, options) {
  if (/\.asplat$/i.test(file.name)) return decode(file);
  return fromMesh(await source(file, options), options);
}
