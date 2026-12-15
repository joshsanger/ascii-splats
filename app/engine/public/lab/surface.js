import { Box3, Matrix3, Vector3 } from 'three';
import { randomStream } from '../afterglow/field.js';
import { paintSampler, spectrum } from './paint.js';
import { MAX_SPLATS, sampleSlots } from './share.js';

// A single, non-indexed triangle stream for both the reference and the sampler.
// Bake transforms before measuring area (including non-uniform node scales).
export function triangles(root, frame = null, texture = true, ink = 'model') {
  root.updateMatrixWorld(true);
  const parts = [];
  let count = 0;
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    if ((mesh.isSkinnedMesh && !mesh.skeleton) || mesh.isInstancedMesh)
      throw Error('Bake unsupported instances into a static mesh first.');
    const g = mesh.geometry;
    const length = g.index?.count ?? g.attributes.position.count;
    if (length % 3 || (count += length) > 3000000) throw Error('Use a triangle mesh with at most 1M faces.');
    if (!g.attributes.normal) g.computeVertexNormals();
    parts.push(mesh);
  });
  if (!count) throw Error('No triangles found.');
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3);
  const box = new Box3(),
    p = new Vector3(),
    n = new Vector3();
  const ranges = [],
    sampler = paintSampler(ink);
  let cursor = 0;
  for (const mesh of parts) {
    const { geometry: g, matrixWorld } = mesh;
    if (!frame && texture) ranges.push({ start: cursor, paint: sampler(mesh) });
    const normalMatrix = new Matrix3().getNormalMatrix(matrixWorld);
    const { position, normal } = g.attributes;
    for (let i = 0; i < (g.index?.count ?? position.count); i++) {
      const j = g.index ? g.index.getX(i) : i;
      n.fromBufferAttribute(normal, j);
      if (mesh.isSkinnedMesh) {
        // A direction has no translation. Transform two points with identical
        // joint weights and subtract before applying the node normal matrix.
        p.fromBufferAttribute(position, j);
        mesh.applyBoneTransform(j, n.add(p));
        mesh.applyBoneTransform(j, p);
        n.sub(p);
      } else mesh.getVertexPosition(j, p);
      p.applyMatrix4(matrixWorld);
      n.applyNormalMatrix(normalMatrix);
      // The gallery camera looks down +Z, unlike glTF's -Z.
      p.z *= -1;
      n.z *= -1;
      box.expandByPoint(p);
      p.toArray(positions, cursor);
      n.toArray(normals, cursor);
      cursor += 3;
    }
  }
  const center = frame?.center ?? box.getCenter(new Vector3());
  let radius = frame?.radius ?? 0;
  if (!frame)
    for (let i = 0; i < positions.length; i += 3)
      radius = Math.max(radius, p.fromArray(positions, i).distanceTo(center));
  if (!(radius > 0 && Number.isFinite(radius)) || !normals.every(Number.isFinite))
    throw Error('Invalid mesh coordinates.');
  for (let i = 0; i < positions.length; i += 3)
    p.fromArray(positions, i)
      .sub(center)
      .multiplyScalar(3.6 / radius)
      .toArray(positions, i);
  return { positions, normals, ranges, center, radius };
}

export function sampleSurface(
  { positions, normals, ranges = [] },
  count,
  seed = 467,
  { bindings, progressive = false, ink = 'model' } = {},
) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_SPLATS) throw Error('Invalid splat count.');
  const random = randomStream(seed);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const n = new Vector3(),
    t = new Vector3();
  const areas = new Float64Array(positions.length / 9);
  let area = 0;
  for (let i = 0; i < positions.length; i += 9) {
    a.fromArray(positions, i);
    b.fromArray(positions, i + 3).sub(a);
    c.fromArray(positions, i + 6).sub(a);
    area += b.cross(c).length() / 2;
    areas[i / 9] = area;
  }
  if (!(area > 0 && Number.isFinite(area))) throw Error('No triangles with nonzero area.');
  const data = new Float32Array(count * 16);
  const spacing = Math.sqrt(area / count);
  // A stable permutation gives every prefix coverage across the entire mesh.
  // As the camera moves closer, add more records without moving existing ink.
  const slots = sampleSlots(count, seed, progressive);
  let face = 0,
    part = 0;
  for (let k = 0; k < count; k++) {
    // Stratify over cumulative area, then sample uniformly *inside* a triangle.
    const target = ((k + random()) * area) / count;
    while (areas[face] <= target && face < areas.length - 1) face++;
    const i = face * 9,
      j = slots[k] * 16;
    const r = Math.sqrt(random()),
      u = 1 - r,
      v = random() * r,
      w = r - v;
    if (bindings) {
      const h = slots[k] * 3;
      bindings[h] = i;
      bindings[h + 1] = u;
      bindings[h + 2] = v;
    }
    for (let axis = 0; axis < 3; axis++) {
      const h = i + axis;
      data[j + axis] = u * positions[h] + v * positions[h + 3] + w * positions[h + 6];
      data[j + 12 + axis] = u * normals[h] + v * normals[h + 3] + w * normals[h + 6];
    }
    n.fromArray(data, j + 12);
    if (n.lengthSq() < 1e-8) {
      a.fromArray(positions, i);
      n.fromArray(positions, i + 6)
        .sub(a)
        .cross(b.fromArray(positions, i + 3).sub(a));
    }
    n.normalize().toArray(data, j + 12);
    // Contour-following strokes, switching pole near horizontal patches.
    t.set(0, 1, 0);
    if (Math.abs(n.y) > 0.995) t.set(1, 0, 0);
    t.cross(n)
      .normalize()
      .toArray(data, j + 4);
    data[j + 3] = random();
    data[j + 7] = spacing * (0.54 + 0.12 * random());
    const h = 0.5 + data[j + 1] / 7.2;
    const copper = Math.min(1, Math.max(0, 2.3 * h - 0.72 + 0.13 * Math.sin(6 * h + data[j])));
    data[j + 8] = 0.09 + 1.12 * copper;
    data[j + 9] = 0.55 + 0.23 * h;
    data[j + 10] = 0.98 - 0.65 * copper;
    while (part + 1 < ranges.length && ranges[part + 1].start <= i) part++;
    const range = ranges[part];
    const uv = range?.paint?.((i - range.start) / 3, u, v, w, data, j + 8);
    if (ink === 'prism' || ink === 'uv') spectrum(ink, uv, data, j);
    data[j + 11] = 0.97;
    data[j + 15] = 1.28 + random() * 0.46;
  }
  return data;
}
