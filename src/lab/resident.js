import pose from './pose.glsl?raw';
import records from './records.glsl?raw';
import { packRecords } from './packing.js';

// Texture units 0 and 1 belong to the compositor and glyph masks. All other
// textures change only at set()/setTarget(), never while playing a clip.
export function resident(gl) {
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const linear = !!gl.getExtension('OES_texture_float_linear');
  const poseSource = (linear ? '#define LINEAR_POSE\n' : '') + pose;
  const textures = new Map();
  let extent = 1,
    targetExtent = 1,
    rows = 0;
  function store(unit, width, height, data, isPose = false) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (!textures.has(unit)) textures.set(unit, gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, textures.get(unit));
    const filter = isPose && linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    if (isPose) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32UI, width, height, 0, gl.RG_INTEGER, gl.UNSIGNED_INT, data);
    gl.activeTexture(gl.TEXTURE0);
  }
  function upload(unit, data, bindings) {
    const packed = packRecords(data, bindings);
    store(unit, 1536, packed.words.length / 3072, packed.words);
    return packed.extent;
  }
  function setTarget(field) {
    if (field) targetExtent = upload(3, field);
    else store(3, 1, 1, null);
  }
  function fitsClip({ animation, positions }) {
    return !animation || Math.ceil(positions.length / 3072) * (animation.frames + 1) <= maxSize;
  }
  function set(asset) {
    const { field, animation, bindings, positions } = asset;
    extent = upload(2, field, animation && bindings);
    setTarget(null);
    if (!animation) {
      rows = 0;
      store(4, 1, 1, null, true);
      return;
    }
    // Adjacent rows are adjacent times. Repeat the first pose after the last
    // so a hardware linear lookup also interpolates correctly across the seam.
    const { frames, poses } = animation;
    rows = frames + 1;
    const len = positions.length,
      height = Math.ceil(len / 3 / 1024) * rows;
    const pixels = new Float32Array(2048 * height * 4);
    for (let f = 0; f < rows; f++) {
      const start = (f % frames) * 2 * len;
      for (let i = 0, v = 0; i < len; i += 3, v++) {
        const j = (((v >>> 10) * rows + f) * 1024 + (v & 1023)) * 8;
        for (let d = 0; d < 3; d++) {
          pixels[j + d] = poses[start + i + d];
          pixels[j + 4 + d] = poses[start + len + i + d];
        }
      }
    }
    store(4, 2048, height, pixels, true);
  }
  function bindPose(u, step) {
    gl.uniform1i(u.poses, 4);
    gl.uniform1i(u.poseRows, rows);
    gl.uniform1f(u.poseStep, step);
  }
  function bind(u, step, mix) {
    bindPose(u, step);
    gl.uniform1i(u.records, 2);
    gl.uniform1i(u.destination, 3);
    gl.uniform2f(u.extents, extent, targetExtent);
    gl.uniform1f(u.morph, mix);
  }
  return {
    source: poseSource + records,
    poseSource,
    bind,
    bindPose,
    set,
    setTarget,
    fitsClip,
    updatePose(field) {
      extent = upload(2, field);
    },
  };
}
