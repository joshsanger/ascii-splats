import { BufferGeometry, Float32BufferAttribute, LoadingManager, Mesh, TorusKnotGeometry } from 'three';
import { TeapotGeometry } from 'three/addons/geometries/TeapotGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { surfaceNets } from './surfacenets.js';

// Negative inside. Keep the zero set away from the walls of [-1,1]³.
export function chain(x, y, z) {
  // Distance to three disjoint, interlocked tori. The middle link lies
  // perpendicular to the outer pair; tilt all three for the opening view.
  const a = (y + z) * Math.SQRT1_2;
  const b = (y - z) * Math.SQRT1_2;
  const outer = Math.hypot(Math.hypot(Math.abs(x) - 0.5, a) - 0.33, b);
  const inner = Math.hypot(Math.hypot(x, b) - 0.33, a);
  return Math.min(outer, inner) - 0.071;
}

export function lattice(x, y, z) {
  const shell = Math.hypot(x, y, z) - 0.89;
  const { sin, cos } = Math;
  x *= 7;
  y *= 7;
  z *= 7;
  const gyroid = sin(x) * cos(y) + sin(y) * cos(z) + sin(z) * cos(x);
  return Math.max(shell, (Math.abs(gyroid) - 0.36) / 10);
}

export function distanceMesh(distance, size = 72) {
  // Cache lattice corners: neighbouring cells reuse the same eight samples.
  const values = new Float32Array(size ** 3);
  const point = (i) => (2 * i) / (size - 1) - 1;
  let i = 0;
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) values[i++] = distance(point(x), point(y), point(z));
  const { positions, cells } = surfaceNets(
    [size, size, size],
    (x, y, z) => values[x + size * (y + size * z)],
  );
  if (!cells.length) throw Error('No zero crossing inside the sampling volume.');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions.flat().map(point), 3));
  geometry.setIndex(cells.flat());
  geometry.computeVertexNormals();
  return geometry;
}

// GLTFLoader also accepts plain glTF JSON. Check the binary container first so
// a renamed or partially copied file is rejected before parsing any assets.
function checkGlb(buffer) {
  const bytes = new DataView(buffer);
  const length = bytes.byteLength;
  const invalid = () => Error('Invalid GLB 2.0 container.');
  if (
    length < 20 ||
    bytes.getUint32(0, true) !== 0x46546c67 ||
    bytes.getUint32(4, true) !== 2 ||
    bytes.getUint32(8, true) !== length ||
    bytes.getUint32(16, true) !== 0x4e4f534a
  ) throw invalid();
  for (let offset = 12; offset < length;) {
    if (length - offset < 8) throw invalid();
    const size = bytes.getUint32(offset, true);
    if (size % 4 || size > length - offset - 8) throw invalid();
    offset += 8 + size;
  }
}

const componentBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

export async function source(item, { texture = true, ink = 'model' } = {}) {
  if (item === 'teapot') return new Mesh(new TeapotGeometry(1, 18));
  if (item === 'knot') return new Mesh(new TorusKnotGeometry(1, 0.28, 320, 32, 2, 3));
  if (item === 'lattice') return new Mesh(distanceMesh(lattice));
  if (item === 'chain') return new Mesh(distanceMesh(chain));
  if (item.size > 32 * 1024 ** 2) throw Error('Choose a model smaller than 32 MiB.');
  const ext = item.name.split('.').pop().toLowerCase();
  if (ext === 'obj') return new OBJLoader().parse(await item.text());
  if (ext === 'stl') {
    const mesh = new Mesh(new STLLoader().parse(await item.arrayBuffer()));
    mesh.rotation.x = -Math.PI / 2; // Z-up print files
    return mesh;
  }
  if (ext === 'glb') {
    const buffer = await item.arrayBuffer();
    checkGlb(buffer);
    // Only GLTFLoader's own blob URLs for embedded images may resolve.
    const manager = new LoadingManager().setURLModifier((url) => {
      if (!url.startsWith('blob:')) throw Error('External resources disabled.');
      return url;
    });
    const loader = new GLTFLoader(manager);
    loader.register(({ json }) => ({
      name: 'EmbeddedBaseColor',
      beforeRoot() {
        if ([...(json.buffers ?? []), ...(json.images ?? [])].some((asset) => Object.hasOwn(asset, 'uri')))
          throw Error('Use a self-contained GLB.');
        // Sparse and zero-filled accessors can expand beyond the embedded BIN chunk.
        let accessorBytes = 0;
        for (const { count, type, componentType } of json.accessors ?? []) {
          const size = componentBytes[componentType] * componentCount[type];
          if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(size))
            throw Error('Invalid GLB accessor.');
          accessorBytes += count * size;
          if (accessorBytes > 64 * 1024 ** 2) throw Error('GLB accessors exceed 64 MiB.');
        }
        // Don't decode normal, metallic, emissive or occlusion maps for an ink pass.
        if (json.materials)
          json.materials = json.materials.map(({ pbrMetallicRoughness: p = {} }) => ({
            pbrMetallicRoughness: {
              baseColorFactor: p.baseColorFactor,
              baseColorTexture: texture && ink !== 'copper' ? p.baseColorTexture : undefined,
            },
          }));
      },
    }));
    const { scene, animations, asset } = await loader.parseAsync(buffer, '');
    if (typeof asset.copyright === 'string') scene.userData.credit = asset.copyright;
    scene.animations = animations;
    return scene;
  }
  throw Error('Choose a GLB, OBJ or STL.');
}
