import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh } from 'three';
import { source, distanceMesh } from '../app/engine/public/lab/sources.js';
import { triangles, sampleSurface } from '../app/engine/public/lab/surface.js';
import { depthBuckets, orbit } from '../app/engine/public/lab/orbit.js';

const near = (a, b, epsilon = 1e-5) => assert(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('stratifies by area, ignoring degenerate triangles; stays inside each face', () => {
  const positions = new Float32Array([
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 5, 0, 0, 2, 1, 0,
  ]);
  const mesh = { positions, normals: new Float32Array(positions.length) };
  const data = sampleSurface(mesh, 4000);
  assert.deepEqual(data, sampleSurface(mesh, 4000));
  for (let i = 0; i < 4000; i++) {
    const x = data[i * 16],
      y = data[i * 16 + 1];
    const u = i < 1000 ? x : (x - 2) / 3;
    assert(u >= 0 && y >= 0 && u + y <= 1.000001);
    near(data[i * 16 + 14], -1);
  }
  assert.throws(() => sampleSurface({ positions: new Float32Array(9) }, 10), /nonzero/);
});

test('distance fields sample a bounded zero set with outward normals', () => {
  const sphere = distanceMesh((x, y, z) => Math.hypot(x, y, z) - 0.72, 32);
  const data = sampleSurface(triangles(new Mesh(sphere)), 1000);
  for (let j = 0; j < data.length; j += 16) {
    const [x, y, z] = data.subarray(j, j + 3);
    near(Math.hypot(x, y, z), 3.6, 0.05);
    assert(x * data[j + 12] + y * data[j + 13] + z * data[j + 14] > 3.45);
  }
  assert.throws(() => distanceMesh(() => 1, 8), /zero crossing/);
});

for (const name of ['teapot', 'knot', 'chain', 'lattice']) {
  test(`${name}: sample attributes and camera-relative ordering`, async () => {
    const data = sampleSurface(triangles(await source(name)), 12000);
    assert(data.every(Number.isFinite));
    for (let j = 0; j < data.length; j += 16) {
      const [x, y, z] = data.subarray(j + 4, j + 7);
      near(Math.hypot(x, y, z), 1);
      near(x * data[j + 12] + y * data[j + 13] + z * data[j + 14], 0);
      assert(data[j + 7] > 0 && data[j + 15] >= 1);
    }
    const order = depthBuckets(data);
    for (const yaw of [0, 1.1, Math.PI, -2]) {
      const { view } = orbit(yaw, -0.3, 1, 1.6);
      const ids = order(view);
      assert.equal(new Set(ids).size, 12000);
      let previous = Infinity;
      for (const id of ids) {
        const i = id * 16;
        const depth = data[i] * view[2] + data[i + 1] * view[5] + data[i + 2] * view[8];
        assert(depth <= previous + 1 / 256);
        previous = Math.min(previous, depth);
      }
      assert.equal(order(orbit(yaw, -0.3, 2, 0.6).view), null);
    }
  });
}

function glb(extra = {}) {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, scale: [2, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
    ...extra,
  });
  const utf8 = Buffer.from(json);
  const text = Buffer.alloc(Math.ceil(utf8.length / 4) * 4, 0x20);
  utf8.copy(text);
  return new File(
    [
      new Uint32Array([0x46546c67, 2, 64 + text.length, text.length, 0x4e4f534a]),
      text,
      new Uint32Array([36, 0x004e4942]),
      new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    ],
    'test.glb',
  );
}
test('GLB: applies transforms, keeps UTF-8 credits and rejects unsupported meshes', async () => {
  const { positions } = triangles(await source(glb()));
  near(positions[3] - positions[0], 2 * (positions[7] - positions[1]));
  const credited = await source(glb({ asset: { version: '2.0', copyright: 'Example · CC BY 4.0' } }));
  assert.equal(credited.userData.credit, 'Example · CC BY 4.0');
  const mesh = new Mesh(new BoxGeometry());
  mesh.isSkinnedMesh = true;
  assert.throws(() => triangles(mesh), /static mesh/);
});

test('GLB: rejects external buffers and images even with texturing disabled', async () => {
  await assert.rejects(source(glb({ buffers: [{ uri: 'outside.bin', byteLength: 36 }] })), /self-contained/);
  await assert.rejects(source(glb({ images: [{ uri: 'https://example.invalid/texture.png' }] })), /self-contained/);
  await assert.rejects(source(glb({ images: [{ uri: 'texture.png' }] }), { texture: false }), /self-contained/);
});

test('GLB: rejects oversized files, truncated chunks and excessive decoded accessor sizes', async () => {
  const file = glb();
  await assert.rejects(source(new File([file.slice(0, file.size - 1)], 'short.glb')), /GLB 2\.0/);
  await assert.rejects(source(new File(['{"asset":{"version":"2.0"}}'], 'text.glb')), /GLB 2\.0/);
  const block = new Blob([new Uint8Array(1024 ** 2)]);
  await assert.rejects(source(new File(Array(33).fill(block), 'large.glb')), /32 MiB/);
  await assert.rejects(source(glb({
    accessors: [{ componentType: 5126, count: 6_000_000, type: 'VEC3' }],
  })), /accessors exceed 64 MiB/);
});

test('OBJ and STL: local triangle imports, handling Z-up on STL', async () => {
  const obj = new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'], 'test.obj');
  const stl = new File(
    [
      'solid test\nfacet normal 0 -1 0\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 0 1\nendloop\nendfacet\nendsolid test',
    ],
    'test.stl',
  );
  const a = triangles(await source(obj)),
    b = triangles(await source(stl));
  a.positions.forEach((v, i) => near(v, b.positions[i]));
  await assert.rejects(source(new File([], 'test.zip')), /GLB, OBJ or STL/);
});
