import { renderer } from '../afterglow/renderer.js';
import { reference } from './reference.js';
import { orbit, depthBuckets } from './orbit.js';
import { pairFields, poseAt, poseStep, morphInto } from './motion.js';
import { resident } from './resident.js';

export function activeCount(capacity, base, zoom) {
  return Math.min(capacity, Math.max(1, Math.round(base * Math.max(1, zoom) ** 2)));
}

// A viewer owns its canvas. The caller owns animation scheduling and time.
export function createViewer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true });
  if (!gl) throw Error('ASCII Splats requires WebGL 2.');
  const surface = resident(gl);
  const splats = renderer(gl, { indexed: surface }),
    mesh = reference(gl, surface);
  let asset,
    order,
    target,
    last,
    cpuPose,
    capacity = 0;
  function set(data) {
    asset = data;
    capacity = data.field.length / 16;
    order = depthBuckets(data.field, data);
    target = null;
    last = null;
    // On a minimum-size WebGL2 device a very large, short clip can exceed
    // the texture height. Retain CPU playback for that case only.
    cpuPose = surface.fitsClip(data)
      ? null
      : {
          ...data,
          positions: data.positions.slice(),
          normals: data.normals.slice(),
          field: data.field.slice(),
        };
    if (data.positions) mesh.upload(data);
    splats.upload(cpuPose ? { field: cpuPose.field } : data);
  }
  function setTarget(data, { paired = false } = {}) {
    if (!data && !target) return;
    if (data && data.field.length !== asset.field.length)
      throw Error('Morph fields must have equal sample counts.');
    target = data ? (paired ? data.field : pairFields(asset.field, data.field)) : null;
    surface.setTarget(target);
  }
  function draw({
    yaw = 0,
    pitch = -0.26,
    zoom = 1,
    fit = 1,
    seconds = 0,
    split = 0,
    mix = 0,
    base = capacity,
    radius = 1,
    typeMix = 1,
    pulse = [0, 0, 3],
  } = {}) {
    if (!asset) throw Error('Set a surface before drawing.');
    const camera = orbit(yaw, pitch, zoom * fit, canvas.clientWidth / canvas.clientHeight);
    const count = asset.progressive ? activeCount(capacity, base, zoom) : capacity;
    if (!target) mix = 0;
    if (!asset.positions || mix > 0) split = 0;
    const clip = asset.animation;
    const step = clip ? poseStep(clip, seconds) : 0;
    if (cpuPose && (last?.seconds !== seconds || last.count < count)) {
      poseAt(cpuPose, seconds, cpuPose.field, count);
      surface.updatePose(cpuPose.field);
      mesh.upload(cpuPose);
    }
    const scale = Math.sqrt(capacity / count) * radius;
    last = { seconds, count, scale, mix, target };
    if (split < 1) {
      const indices = order(camera.view, count, false, step, target, mix);
      if (indices) splats.reorder(indices);
      splats.draw({
        camera,
        yaw,
        pitch,
        dolly: (zoom - 1) * 4,
        scene: 5,
        time: seconds,
        radius: scale,
        typeMix,
        palette: 0,
        pulse,
        count,
        step,
        mix,
      });
    }
    if (split > 0) mesh.draw(camera, split, step);
    return count;
  }
  function snapshot({ progressiveLimit = capacity } = {}) {
    if (!last) throw Error('Draw the surface before saving.');
    // Materialize full CPU records only at export, never on a motion frame.
    const { seconds, mix, scale, target } = last;
    // Skip baking and copying the unseen tail of large progressive shares.
    if (!Number.isInteger(progressiveLimit) || progressiveLimit < 1) throw Error('Invalid snapshot limit.');
    const count = asset.progressive ? Math.min(last.count, progressiveLimit) : last.count;
    const field = asset.field.slice(0, count * 16);
    if (asset.animation)
      poseAt(
        { ...asset, positions: asset.positions.slice(), normals: asset.normals.slice() },
        seconds,
        field,
        count,
      );
    if (mix > 0) morphInto(field, target, mix, field, count);
    const radiusScale = scale * Math.sqrt(last.count / count);
    for (let j = 7; j < field.length; j += 16) field[j] *= radiusScale;
    return field;
  }
  splats.resize();
  return { set, setTarget, draw, snapshot, resize: splats.resize };
}
