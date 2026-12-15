import { TAU, clamp, hash, ink } from './print.js';

const vermilion = ink([[255, 103, 50], [255, 55, 13], [252, 39, 5], [231, 22, 2], [153, 9, 0], [49, 0, 0]], 0.74);
const count = 192;

function curve(t, rx, ry, rz) {
  const x = 1.24 * (Math.sin(t) + 2 * Math.sin(2 * t));
  const y = Math.cos(t) - 2 * Math.cos(2 * t);
  const z = -1.14 * Math.sin(3 * t);
  const ay = y * Math.cos(rx) - z * Math.sin(rx);
  const az = y * Math.sin(rx) + z * Math.cos(rx);
  const bx = x * Math.cos(ry) + az * Math.sin(ry);
  return [bx * Math.cos(rz) - ay * Math.sin(rz), bx * Math.sin(rz) + ay * Math.cos(rz), az * Math.cos(ry) - x * Math.sin(ry)];
}

// A tiny orthographic ray caster. Project a chain of capsules, keeping the
// nearest surface and the direction of its centreline in each glyph cell.
export function knot(grid, { time, x, y, amount }) {
  const { cols, rows } = grid;
  const r = 0.45 + amount * 0.46;
  const path = [];
  const rx = y - 0.13 + 0.24 * Math.sin(time * 0.42);
  const ry = x - 0.12 + 0.31 * Math.sin(time * 0.32);
  const rz = -0.39 + 0.17 * Math.sin(time * 0.28);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let i = 0; i <= count; i++) {
    const point = curve(i * TAU / count + time * 0.075, rx, ry, rz);
    path.push(point);
    left = Math.min(left, point[0]); right = Math.max(right, point[0]);
    top = Math.min(top, point[1]); bottom = Math.max(bottom, point[1]);
  }
  const unit = Math.max((right - left + 2 * r + 0.14) / cols, (bottom - top + 2 * r + 0.14) / (rows * 1.4), 6.2 / (rows * 1.4));
  const dx = (left + right - cols * unit) / 2;
  const dy = (top + bottom - rows * unit * 1.4) / 2;
  const depth = new Float32Array(cols * rows).fill(-10);
  const near = new Float32Array(cols * rows);
  for (let i = 0; i < count; i++) {
    const [ax, ay, az] = path[i], [bx, by, bz] = path[i + 1];
    const u = bx - ax, v = by - ay, w = bz - az;
    const a = u * u + v * v;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - dx) / unit));
    const x1 = Math.min(cols, Math.ceil((Math.max(ax, bx) + r - dx) / unit));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - r - dy) / (unit * 1.4)));
    const y1 = Math.min(rows, Math.ceil((Math.max(ay, by) + r - dy) / (unit * 1.4)));
    for (let j = y0; j < y1; j++) for (let k = x0; k < x1; k++) {
      const px = (k + 0.5) * unit + dx - ax, py = (j + 0.5) * unit * 1.4 + dy - ay;
      const dot = px * u + py * v;
      const d = r * r - px * px - py * py;
      const det = a * d + dot * dot;
      if (det < 0) continue;
      const t = clamp((dot + w * Math.sqrt(det / (a + w * w))) / a);
      const h = d + (2 * dot - t * a) * t;
      if (h < 0) continue;
      const z = az + w * t + Math.sqrt(h);
      const index = j * cols + k;
      if (z > depth[index]) { depth[index] = z; near[index] = i + t; }
    }
  }
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const index = j * cols + k, z = depth[index];
    if (z === -10) continue;
    const px = (k + 0.5) * unit + dx, py = (j + 0.5) * 1.4 * unit + dy;
    const i = Math.floor(near[index]) % count, t = near[index] % 1;
    const [ax, ay, az] = path[i], [bx, by, bz] = path[i + 1];
    const nx = (px - ax - t * (bx - ax)) / r;
    const ny = (py - ay - t * (by - ay)) / r;
    const nz = (z - az - t * (bz - az)) / r;
    let shadow = 0;
    for (let s = 0; s < count; s += 4) {
      const ox = path[s][0] - px, oy = path[s][1] - py, oz = path[s][2] - z;
      const sq = ox * ox + oy * oy + oz * oz;
      shadow += Math.max(0, nx * ox + ny * oy + nz * oz) / (sq * sq + 0.05);
    }
    const diffuse = -nx * 0.36 - ny * 0.69 + nz * 0.61;
    const glint = Math.max(0, -nx * 0.24 - ny * 0.43 + nz * 0.87) ** 14;
    const flow = Math.sin(near[index] * TAU * 9 / count + time * 2 + ny * 2);
    const tone = 0.59 - 0.36 * diffuse - 0.19 * glint + Math.min(0.62, shadow * 0.145) - 0.066 * z + 0.025 * flow + 0.06 * (hash(k, j) - 0.5);
    const angle = Math.atan2(ay - by, bx - ax) + flow * 0.33;
    grid.mark(k, j, vermilion, tone, angle, 0.36, 0.35 + tone * 0.81);
  }
}
