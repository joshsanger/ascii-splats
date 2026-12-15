import { orbit } from '../lab/orbit.js';

export const trackRadius = 160 / (2 * Math.PI);
export const distanceAt = (time) => 2.86 * time;
const { sin, cos, abs, min, max } = Math;

// Orbit a fixed subject, not the centre of the original viewing frustum.
// The small off-axis composition disappears as the visitor moves in.
export function worldView(train, aspect, yaw, pitch, zoom) {
  const turn = yaw - (train ? 0.42 : 0);
  const tilt = pitch - (train ? 0.123 : 0.032);
  const wide = min(1, aspect / (train ? 1.12 : 0.75));
  const close = min(1, max(0, (zoom - 1) / 1.9));
  const camera = orbit(turn, tilt, 1, 1);
  let range = (train ? 11.9 : 10.4) / Math.pow(zoom, 0.66);
  const focal = (train ? 1.44 : 1.07) * (0.46 + 0.54 * wide) * (1 + 0.2 * close);
  // Pull back outside the sweep of the coaches when looking down the rails.
  if (train) {
    const behind = max(0, sin(turn - 0.22) * cos(tilt));
    range += max(0, 18 - range) * behind ** 12;
  }
  const lift = train ? 0 : 0.74 + (1 - close) * 1.46 * Math.max(0, cos(tilt));
  const shift = train ? -0.54 * (1 - close) : -1.81 * wide * (1 - close) * Math.max(0, cos(tilt));
  const eye = camera.eye.map((v) => (v * range) / 10);
  eye[0] += shift * cos(turn);
  eye[1] += lift;
  eye[2] -= shift * sin(turn);
  return { camera: { view: camera.view, eye, focal }, yaw: turn, pitch: tilt, dolly: (zoom - 1) * 4 };
}

// The generators emit spatially coherent runs (one stretch of track, tree,
// ridge, etc.). Bound runs without reordering them: equal-depth ties matter.
const block = 32;
function bounds(data) {
  const boxes = [];
  for (let start = 0; start < data.length; start += 16 * block) {
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity;
    let x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity;
    let motion = 0,
      margin = 0;
    const track = data[start + 3] >= 40;
    for (let j = start; j < min(data.length, start + 16 * block); j += 16) {
      const x = data[j],
        y = data[j + 1],
        z = data[j + 2],
        kind = data[j + 3];
      // Keep smoke, snow, articulated parts, and mixed coordinate frames.
      const onTrack = kind >= 40;
      if (onTrack !== track || kind === 19 || kind === 24 || (kind >= 31 && kind <= 37)) {
        motion = Infinity;
        break;
      }
      // Aurora: .058 lateral and .102 vertical wind plus .085 opening drop.
      if (kind === 14) motion = max(motion, 0.2 * Math.sqrt(x * x + z * z));
      if (kind === 30) motion = max(motion, 0.009);
      margin = max(margin, 3 * data[j + 7] * data[j + 15]);
      x0 = min(x0, x);
      y0 = min(y0, y);
      z0 = min(z0, z);
      x1 = max(x1, x);
      y1 = max(y1, y);
      z1 = max(z1, z);
    }
    boxes.push(
      motion === Infinity
        ? null
        : {
            x: (x0 + x1) / 2,
            y: (y0 + y1) / 2,
            z: (z0 + z1) / 2,
            extent: 0.5 * Math.hypot(x1 - x0, y1 - y0, z1 - z0) + motion + 0.001,
            track,
            margin,
          },
    );
  }
  return boxes;
}

// Back-to-front order for a world surrounding the camera. The static parts
// of the train stay in engine coordinates. The world rotates under it by
// exactly the distance travelled around the loop. No geometry is re-uploaded.
export function worldOrder(data, train) {
  const n = data.length / 16;
  const keys = new Uint16Array(n),
    bins = new Uint32Array(32768),
    ids = new Uint32Array(n);
  const visible = new Uint32Array(Math.ceil(n / block));
  let boxes, lastView, lastEye, lastTime, lastAspect, lastRadius, lastFocal, order;
  // Canvas fallback omits aspect: it needs the complete permutation.
  return (camera, time, aspect = 0, radius = 1) => {
    const { view, eye, focal } = camera;
    const x = view[2],
      y = view[5],
      z = view[8];
    if (
      lastView &&
      (!train || time === lastTime) &&
      aspect === lastAspect &&
      view.every((v, i) => v === lastView[i]) &&
      (!aspect || (radius === lastRadius && focal === lastFocal && eye.every((v, i) => v === lastEye[i])))
    )
      return order;
    lastView = view.slice();
    lastEye = aspect ? eye.slice() : null;
    lastTime = time;
    lastAspect = aspect;
    lastRadius = radius;
    lastFocal = focal;
    const travel = distanceAt(time),
      theta = travel / trackRadius,
      c = cos(theta),
      s = sin(theta);
    const wx = x * c - z * s,
      wz = x * s + z * c,
      shift = (z - wz) * trackRadius;
    const crank = -travel / 0.47,
      rod = 0.252 * (x * cos(crank) + y * sin(crank));
    const spin = new Map();
    // Expand the vertex shader's WORLD clip planes by each bounding sphere.
    // The shader still does its exact per-glyph test, including pulse margin.
    if (aspect) boxes ??= bounds(data);
    const sx = (0.5 * aspect) / focal,
      sy = 0.5 / focal;
    let blocks = 0;
    for (let i = 0; i < visible.length; i++) {
      const box = aspect && boxes[i];
      if (box) {
        const { extent, track } = box;
        const a = (track ? box.x * c + (box.z - trackRadius) * s : box.x) - eye[0];
        const b = box.y - eye[1];
        const d = (track ? (box.z - trackRadius) * c - box.x * s + trackRadius : box.z) - eye[2];
        const far = x * a + y * b + z * d + extent;
        const pad = box.margin * radius;
        if (
          far < 0.28 ||
          abs(view[0] * a + view[3] * b + view[6] * d) > extent + far * (sx + 0.17) + pad * (1 + sx) ||
          abs(view[1] * a + view[4] * b + view[7] * d) > extent + far * (sy + 0.17) + pad * (1 + sy)
        )
          continue;
      }
      visible[blocks++] = i * block;
    }
    bins.fill(0);
    for (let run = 0; run < blocks; run++) {
      const first = visible[run],
        end = min(n, first + block);
      for (let i = first; i < end; i++) {
        const j = i * 16;
        const a = data[j],
          b = data[j + 1],
          d = data[j + 2],
          kind = data[j + 3];
        let depth;
        if (train && kind >= 40) depth = wx * a + y * b + wz * d + shift;
        else if (kind === 31) {
          const r = data[j + 13],
            hub = data[j + 12],
            cy = r - 1.31;
          let w = spin.get(hub);
          if (!w) {
            const center = hub < -10.25 ? -12.835 : hub < -5.18 ? -7.715 : hub < -2.56 ? -3.835 : 0;
            const ca = cos(center / trackRadius),
              sa = sin(center / trackRadius),
              long = x * ca + z * sa;
            const angle = -travel / r;
            w = [
              ca,
              sa,
              hub - center,
              long * (cos(angle) - 1) + y * sin(angle),
              y * (cos(angle) - 1) - long * sin(angle),
            ];
            spin.set(hub, w);
          }
          depth =
            x * a + y * b + z * d + w[3] * (w[0] * a + w[1] * (d - trackRadius) - w[2]) + w[4] * (b - cy);
        } else if (kind === 34) {
          // Sort each translucent puff around its moving centre.
          const age = (time + 0.292 * data[j + 12] + 0.063 * data[j + 13]) % 4.38;
          depth =
            x * (1.61 - 2.86 * age) +
            y * (1.38 + 1.15 * min(1, age * 1.45) + age * 0.21) +
            z * (d + (0.5 * (2.86 * age) ** 2) / trackRadius);
        } else depth = x * a + y * b + z * d + (kind === 32 ? rod : 0);
        // 2 mm bins on the subject; coarser bins in the distant landscape.
        const ad = abs(depth);
        const k = 16384 - Math.sign(depth) * min(16383, ad < 16 ? ad * 512 : 8192 + (ad - 16) * 48);
        const key = k | 0;
        keys[i] = key;
        bins[key]++;
      }
    }
    let start = 0;
    for (let k = 0; k < bins.length; k++) {
      const size = bins[k];
      bins[k] = start;
      start += size;
    }
    for (let run = 0; run < blocks; run++) {
      const first = visible[run],
        end = min(n, first + block);
      for (let i = first; i < end; i++) ids[bins[keys[i]]++] = i;
    }
    // A new view signals a changed permutation without allocating storage.
    order = ids.subarray(0, start);
    return order;
  };
}
