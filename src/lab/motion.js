import { AnimationMixer } from 'three';
import { triangles } from './surface.js';

// Bake the *mesh*, not N copies of the splats. All poses share the same
// rest-space center, scale, triangle order and barycentric attachments.
export function bakeClip(root, rest, clip) {
  const frames = Math.min(
    60,
    Math.ceil(clip.duration * 24),
    Math.floor(1500000 / (rest.positions.length / 3)),
  );
  if (frames < 2 || !Number.isFinite(frames)) return null;
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  const stride = rest.positions.length;
  const poses = new Float32Array(frames * stride * 2);
  try {
    for (let i = 0; i < frames; i++) {
      mixer.setTime((i * clip.duration) / frames);
      const { positions, normals } = triangles(root, rest);
      if (positions.length !== stride) throw Error('Changing mesh topology is unsupported.');
      poses.set(positions, 2 * i * stride);
      poses.set(normals, (2 * i + 1) * stride);
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    root.updateMatrixWorld(true);
  }
  return { poses, frames, duration: clip.duration };
}

function orient(out, j, x, y, z) {
  let length = Math.sqrt(x * x + y * y + z * z);
  if (length < 1e-6) {
    x = 0;
    y = 0;
    z = -1;
    length = 1;
  }
  x /= length;
  y /= length;
  z /= length;
  out[j + 12] = x;
  out[j + 13] = y;
  out[j + 14] = z;
  const pole = Math.abs(y) > 0.995;
  const inverse = 1 / Math.sqrt(z * z + (pole ? y * y : x * x));
  out[j + 4] = pole ? 0 : z * inverse;
  out[j + 5] = pole ? -z * inverse : 0;
  out[j + 6] = (pole ? y : -x) * inverse;
}

// Share loop semantics across sorting, shader playback and snapshot baking.
export function poseStep({ frames, duration }, seconds) {
  const phase = (seconds % duration) / duration;
  return ((phase < 0 ? phase + 1 : phase) * frames) % frames;
}

export function poseAt({ animation, bindings, positions, normals }, seconds, out, count) {
  const { poses, frames } = animation;
  const step = poseStep(animation, seconds);
  const start = Math.floor(step) % frames,
    t = step - Math.floor(step);
  const len = positions.length,
    a = 2 * start * len,
    b = 2 * ((start + 1) % frames) * len;
  for (let i = 0; i < len; i++) {
    positions[i] = poses[a + i] * (1 - t) + poses[b + i] * t;
    normals[i] = poses[a + len + i] * (1 - t) + poses[b + len + i] * t;
  }
  for (let k = 0; k < count; k++) {
    const j = k * 16,
      h = k * 3,
      i = bindings[h],
      u = bindings[h + 1],
      v = bindings[h + 2],
      w = 1 - u - v;
    for (let axis = 0; axis < 3; axis++) {
      const p = i + axis;
      out[j + axis] = positions[p] * u + positions[p + 3] * v + positions[p + 6] * w;
      out[j + 12 + axis] = normals[p] * u + normals[p + 3] * v + normals[p + 6] * w;
    }
    orient(out, j, out[j + 12], out[j + 13], out[j + 14]);
  }
}

// Match spatial neighborhoods instead of pairing random far-away samples.
function spatialOrder(field) {
  const keys = new Uint32Array(field.length / 16);
  const ids = new Uint32Array(keys.length);
  function spread(v) {
    let n = Math.max(0, Math.min(1023, Math.floor(v * 128 + 512)));
    n = (n | (n << 16)) & 0x030000ff;
    n = (n | (n << 8)) & 0x0300f00f;
    n = (n | (n << 4)) & 0x030c30c3;
    return (n | (n << 2)) & 0x09249249;
  }
  for (let i = 0; i < ids.length; i++) {
    const j = i * 16;
    keys[i] = spread(field[j]) | (spread(field[j + 1]) << 1) | (spread(field[j + 2]) << 2);
    ids[i] = i;
  }
  return ids.sort((a, b) => keys[a] - keys[b]);
}

export function pairFields(from, to) {
  if (from.length !== to.length) throw Error('Morph fields must have equal sample counts.');
  const a = spatialOrder(from),
    b = spatialOrder(to),
    paired = new Float32Array(to.length);
  for (let i = 0; i < a.length; i++) {
    const j = 16 * a[i],
      h = 16 * b[i];
    for (let d = 0; d < 16; d++) paired[j + d] = to[h + d];
    paired[j + 3] = from[j + 3];
  }
  return paired;
}

export function morphInto(from, target, t, out, count = from.length / 16) {
  for (let j = 0; j < count * 16; j += 16) {
    for (let d = 0; d < 16; d++) out[j + d] = from[j + d] * (1 - t) + target[j + d] * t;
    orient(out, j, out[j + 12], out[j + 13], out[j + 14]);
  }
  return out;
}
