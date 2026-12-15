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

// Back-to-front order for a world surrounding the camera. The static parts
// of the train stay in engine coordinates. The world rotates under it by
// exactly the distance travelled around the loop. No geometry is re-uploaded.
export function worldOrder(data, train) {
  const n = data.length / 16;
  const keys = new Uint16Array(n),
    bins = new Uint32Array(32768),
    ids = new Uint32Array(n);
  let lastX, lastY, lastZ, lastTime, order;
  return (camera, time) => {
    const { view } = camera;
    const x = view[2],
      y = view[5],
      z = view[8];
    if (x === lastX && y === lastY && z === lastZ && (!train || time === lastTime)) return order;
    lastX = x;
    lastY = y;
    lastZ = z;
    lastTime = time;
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
    bins.fill(0);
    for (let i = 0, j = 0; i < n; i++, j += 16) {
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
        depth = x * a + y * b + z * d + w[3] * (w[0] * a + w[1] * (d - trackRadius) - w[2]) + w[4] * (b - cy);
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
    let start = 0;
    for (let k = 0; k < bins.length; k++) {
      const size = bins[k];
      bins[k] = start;
      start += size;
    }
    for (let i = 0; i < n; i++) ids[bins[keys[i]]++] = i;
    // A new view signals a changed permutation without allocating storage.
    order = ids.subarray(0);
    return order;
  };
}

export function worldBuffer(gl, data, train) {
  const order = worldOrder(data, train);
  const vao = gl.createVertexArray(),
    buffer = gl.createBuffer(),
    texture = gl.createTexture();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.length / 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 4, 0);
  gl.vertexAttribDivisor(0, 1);
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const stride = 2048 * 4,
    rows = Math.ceil(data.length / stride),
    full = Math.floor(data.length / stride);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2048, rows);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, full, gl.RGBA, gl.FLOAT, data);
  if (rows > full)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      full,
      (data.length % stride) / 4,
      1,
      gl.RGBA,
      gl.FLOAT,
      data.subarray(full * stride),
    );
  gl.activeTexture(gl.TEXTURE0);
  let last;
  return {
    vao,
    bind(u, camera, time) {
      const ids = order(camera, time);
      if (ids !== last) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, ids);
        last = ids;
      }
      gl.uniform1i(u.worldRecords, 2);
      if (train) {
        const angle = distanceAt(time) / trackRadius;
        gl.uniform3f(u.route, cos(angle), sin(angle), trackRadius);
      }
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteTexture(texture);
    },
  };
}
