import { Color, Vector2 } from 'three';

// Decode at most one canvas per distinct base-color image, never per triangle.
function raster(image) {
  if (
    image.data &&
    image.data.length === image.width * image.height * 4 &&
    image.data.BYTES_PER_ELEMENT === 1
  )
    return image;
  const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

// A cyclic ramp lets both axes wrap. Prism uses the rest shape for broad
// color bands and the UVs for fine variation so seams don't dominate the face.
const ramp = [
  [0.12, 0.37, 1.12],
  [0.03, 1.02, 1.05],
  [0.25, 1.06, 0.7],
  [1.15, 0.81, 0.23],
  [1.19, 0.31, 0.14],
  [1.08, 0.12, 0.56],
  [0.62, 0.21, 1.16],
  [0.24, 0.23, 1.12],
];
export function spectrum(ink, uv, data, j) {
  const x = data[j],
    y = data[j + 1],
    z = data[j + 2];
  const u = uv?.x ?? 0.5 + x / 7.2,
    v = uv?.y ?? 0.5 + y / 7.2;
  const tone = 0.28 * data[j + 8] + 0.57 * data[j + 9] + 0.15 * data[j + 10];
  const hue =
    ink === 'uv'
      ? u + 0.62 * v
      : 0.19 +
        0.107 * y -
        0.063 * x +
        0.084 * Math.sin(x * 1.4 + z * 1.9 - y * 0.7) +
        0.031 * Math.sin(6.2831853 * (u + v)) +
        0.12 * (tone - 0.5);
  const phase = (hue - Math.floor(hue)) * ramp.length;
  const i = Math.floor(phase),
    t = phase - i;
  const a = ramp[i],
    b = ramp[(i + 1) % ramp.length];
  const brightness = 0.31 + 0.81 * Math.min(1, tone);
  for (let c = 0; c < 3; c++) {
    const channel = a[c] * (1 - t) + b[c] * t;
    data[j + 8 + c] = channel * brightness + (ink === 'uv' ? 0 : 0.14 * data[j + 8 + c]);
  }
}

export function paintSampler(ink) {
  const cache = new Map(),
    uv = new Vector2(),
    color = new Color();
  return (mesh) => {
    const { geometry, material } = mesh;
    const map = material?.map;
    const coord = geometry.attributes[map?.channel ? `uv${map.channel}` : 'uv'];
    const colors = geometry.attributes.color;
    const factor = material?.color ?? new Color(1, 1, 1);
    const useUV = coord && (ink === 'prism' || ink === 'uv');
    if (!useUV && !colors && !(map && coord) && factor.r === 1 && factor.g === 1 && factor.b === 1)
      return null;
    let image;
    if (map && coord) {
      if (!cache.has(map.image)) cache.set(map.image, raster(map.image));
      image = cache.get(map.image);
      if (map.matrixAutoUpdate) map.updateMatrix();
    }
    const index = (i) => (geometry.index ? geometry.index.getX(i) : i);
    return (first, u, v, w, out, offset) => {
      const a = index(first),
        b = index(first + 1),
        c = index(first + 2);
      const sample = (attr, axis) =>
        u * attr.getComponent(a, axis) + v * attr.getComponent(b, axis) + w * attr.getComponent(c, axis);
      color.copy(factor);
      if (colors) {
        color.r *= sample(colors, 0);
        color.g *= sample(colors, 1);
        color.b *= sample(colors, 2);
      }
      // Gallery colors are display-referred. Modulate the sRGB texels with
      // the converted linear glTF factor and vertex color at the sample UV.
      color.convertLinearToSRGB();
      if (image || useUV) uv.set(sample(coord, 0), sample(coord, 1));
      if (image) {
        map.transformUv(uv);
        const x = Math.min(image.width - 1, Math.floor(uv.x * image.width));
        const y = Math.min(image.height - 1, Math.floor(uv.y * image.height));
        const p = (x + y * image.width) * 4;
        color.r *= image.data[p] / 255;
        color.g *= image.data[p + 1] / 255;
        color.b *= image.data[p + 2] / 255;
      }
      color.toArray(out, offset);
      return useUV ? uv : null;
    };
  };
}
