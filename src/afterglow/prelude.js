import { randomStream } from './field.js';
import { polarSky } from './polar-sky.js';

// Paint once while the worker builds the scene. CSS handles the crossfade.
export function paintPrelude(host, scene) {
  if (scene !== 'luna' && scene !== 'borealis') return;
  const canvas = document.createElement('canvas');
  const aspect = host.clientWidth / host.clientHeight;
  const h = (canvas.height = Math.min(960, host.clientHeight, 1600 / aspect));
  const w = (canvas.width = Math.round(aspect * h));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.globalCompositeOperation = 'lighter';
  if (scene === 'borealis') {
    ctx.fillStyle = '#cedfff';
    polarSky(aspect, (x, y, z, kind, r, g, b, opacity, sigma) => {
      const u = w / 2 + (x / z) * h;
      const v = (0.5 - y / z) * h;
      if (u < 0 || u > w || v < 0 || v > h * 0.54) return;
      const size = Math.max(1, (2 * sigma * h) / z);
      ctx.globalAlpha = opacity * Math.min(1, (0.54 - v / h) * 5);
      ctx.fillRect(u - size / 2, v - size / 2, size, size);
    });
  } else {
    const rand = randomStream(3545);
    for (let i = 0; i < 250 * Math.sqrt(aspect); i++) {
      const x = rand() * w,
        y = rand() * h;
      const depth = rand() ** 4;
      const radius = 2 + 29 * depth;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, '#fff997');
      glow.addColorStop(0.13, '#eedf7080');
      glow.addColorStop(0.35, '#b6ea4d35');
      glow.addColorStop(1, '#89cb4000');
      ctx.fillStyle = glow;
      ctx.globalAlpha = (0.14 + rand() ** 3 * 0.84) * (1 - depth * 0.82);
      ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
  }
  host.append(canvas);
}
