// Canvas 2D fallback for browsers without WebGL2. Reuse the 3D data and
// back-to-front order; approximate the projected ellipses with cached sprites.
import { splatAtlas, letterCount } from './glyphs.js';
import { sun, sunDrop } from './field.js';
import { distanceAt, worldOrder, trackRadius as R } from '../cinema/world.js';

function smoothstep(start, end, value) {
  const u = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

const side = 28;
const colors = [
  '#070920',
  '#0d1335',
  '#15235e',
  '#18389b',
  '#235fe2',
  '#5eaeff',
  '#b5dfef',
  '#fff7ef',
  '#140f2b',
  '#2a1d4b',
  '#403375',
  '#6654a2',
  '#8f70d7',
  '#ca9dec',
  '#f9c9de',
  '#fff7ee',
  '#2e102f',
  '#492143',
  '#703450',
  '#a6515a',
  '#ec7960',
  '#ff965c',
  '#ffb16b',
  '#ffdf9b',
  '#042131',
  '#063448',
  '#055974',
  '#008ba4',
  '#3ab7cb',
  '#6be4f0',
  '#adeeff',
  '#ebffff',
  '#330a2a',
  '#650b42',
  '#8b135f',
  '#ba206e',
  '#d53582',
  '#ff5997',
  '#ff96c0',
  '#fff1e5',
  '#031827',
  '#03403e',
  '#076458',
  '#0a8976',
  '#25b593',
  '#54dfba',
  '#91f0c2',
  '#d4ffe5',
];
function sprites(mix, glyphs) {
  const page = document.createElement('canvas');
  page.width = colors.length * side;
  page.height = (glyphs.length / 64) * side;
  const ctx = page.getContext('2d');
  const frame = ctx.createImageData(page.width, page.height);
  colors.forEach((color, i) => {
    const rgb = color
      .slice(1)
      .match(/../g)
      .map((hex) => parseInt(hex, 16));
    for (let j = 0; j < glyphs.length / 64; j++) {
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const u = (x + 0.5) / side - 0.5,
            v = (y + 0.5) / side - 0.5;
          const k = ((j * side + y) * page.width + i * side + x) * 4;
          const alpha = Math.exp(-9 * (u * u + v * v));
          const col = Math.floor(u * 14 + 3.5),
            row = 7 - Math.floor(v * 12 + 4);
          const ink = col >= 0 && col < 8 && row >= 0 && row < 8 && glyphs[j * 64 + row * 8 + col] ? mix : 0;
          for (let c = 0; c < 3; c++) frame.data[k + c] = rgb[c] * (1 - 0.19 * mix + ink * 1.82);
          frame.data[k + 3] = 255 * (alpha * (1 - 0.48 * mix) + ink * Math.sqrt(alpha));
        }
    }
  });
  ctx.putImageData(frame, 0, 0);
  return page;
}

export function software(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const glyphs = splatAtlas();
  let width,
    height,
    data = new Float32Array(0),
    texture,
    lastMix,
    sort;
  function resize() {
    const ratio = Math.min(1, Math.sqrt(1152000 / (canvas.clientWidth * canvas.clientHeight)));
    width = canvas.width = Math.round(canvas.clientWidth * ratio);
    height = canvas.height = Math.round(canvas.clientHeight * ratio);
  }
  let lastPulse, hit;
  function draw(state) {
    // The gallery creates a new array on release. Replay the same projection
    // once, nearest first, to find the sprite under the pointer.
    if (state.pulse !== lastPulse && state.pulse[2] < 2.4) hit = project(state, true);
    lastPulse = state.pulse;
    project(state, false);
  }
  function project(state, picking) {
    const { yaw, pitch, dolly, time, opening = 1, radius, typeMix, pulse, palette, scene, camera, study } = state;
    if (typeMix !== lastMix) {
      lastMix = typeMix;
      texture = sprites(typeMix, glyphs);
    }
    canvas.style.filter = ['none', 'hue-rotate(-48deg)', 'hue-rotate(51deg)'][palette];
    const { sin, cos } = Math,
      a = cos(yaw),
      b = sin(yaw),
      c = cos(pitch),
      d = sin(pitch);
    const dist = (13 - dolly) * 0.74,
      pivot = dist + dolly;
    const focal = height * (camera?.focal ?? 1 + dolly * 0.043);
    const travel = distanceAt(time);
    const ca = cos(travel / R),
      sa = sin(travel / R);
    const loop = (x, span) => x - span * Math.floor(x / span + 0.5);
    const drop = scene === 0 ? sunDrop(opening) : 0;
    const sd = a * c * (sun[2] - pivot) + (sun[1] - drop) * d + dist;
    const sx = width / 2 - (b * (sun[2] - pivot) * focal) / sd;
    const sy = height / 2 - (((sun[1] - drop) * c - a * d * (sun[2] - pivot)) * focal) / sd;
    const sky = study
      ? ctx.createLinearGradient(0, 0, 0, height)
      : ctx.createRadialGradient(sx, sy, 0, sx, sy, focal * 0.65);
    const skies = [
      ['#ffbf82', '#ff8563', '#5c2946', '#211737', '#090a1a'],
      ['#086070', '#06434d', '#052d40', '#04162c', '#01091c'],
      ['#641538', '#511135', '#360e3a', '#200928', '#080314'],
      ['#367653', '#194533', '#0c322d', '#052024', '#021018'],
      ['#144d62', '#103449', '#0b2539', '#08122b', '#020617'],
    ];
    if (study) {
      skies[0] = ['#060818', '#141424', '#080810', '#461404', '#09080a'];
      skies[1] = ['#1c214a', '#743765', '#fa9762', '#492443', '#06071a'];
    }
    skies[scene].forEach((color, i) => sky.addColorStop([0, 0.18, 0.31, 0.57, 1][i], color));
    ctx.fillStyle = sky;
    if (!picking) ctx.fillRect(0, 0, width, height);
    const order = sort?.(camera, time);
    const count = data.length / 16;
    const active = pulse[2] < 2.4 && !picking;
    let origin = active && hit;
    if (origin && hit.kind >= 40) {
      const angle = distanceAt(time - hit.time) / R;
      origin = {
        ...hit,
        x: cos(angle) * hit.x + sin(angle) * (hit.z - R),
        z: R - sin(angle) * hit.x + cos(angle) * (hit.z - R),
      };
    }
    for (let k = 0; k < count; k++) {
      const j = picking ? count - 1 - k : k;
      const i = 16 * (order ? order[j] : j);
      let x = data[i],
        y = data[i + 1],
        z = data[i + 2];
      const kind = data[i + 3],
        seed = data[i + 14];
      const layer = data[i + 13],
        t = data[i + 12];
      const phase = study ? 0 : (x / z) * 8 + layer * 2.3 + t * 5;
      let reveal = 1,
        red = data[i + 8],
        blue = data[i + 10];
      // Approximate the tracking studies with the same camera and moving
      // layers. Canvas sprites have a much smaller palette than the shaders.
      if (kind === 20) {
        const u = 0.970137 * x + 0.242556 * (y - 0.19),
          along = loop(u - time * 0.125, 24);
        x += 0.970137 * (along - u);
        y += 0.242556 * (along - u);
        const edge = along + layer + 0.16 + 0.12 * sin(y * 3 + time * 0.86);
        if (edge < 0.12) {
          const fire =
            (Math.max(0, -t) * 1.72 + 0.63 * Math.exp(-115 * edge * edge)) *
            Math.exp(-1.5 * (edge + 0.37) ** 2);
          blue = Math.max(0.025, t);
          red = blue * 0.77 + fire;
        }
      } else if (kind === 21 || kind === 22) {
        const age = (time * (kind === 21 ? 0.17 : 0.53) + layer) % 1;
        if (kind === 21) {
          x = x * (0.12 + 0.7 * age) - 0.41 - 0.55 * (t - 3) - age * age;
          y = y * (0.12 + 0.7 * age) + 0.49 + 0.407 * (t - 3);
        }
        x += age * 0.34 * sin(5 * age + time);
        y += age * 5;
        reveal = 1 - age;
      } else if (kind === 24) {
        y = 4.5 + loop(y - 4.5 - time * (0.34 + 0.36 * t), 9);
      } else if (kind === 19) {
        x += t * 0.27 * sin(t * 7 - time * 1.42);
      } else if (kind >= 40) {
        const rx = ca * x + sa * (z - R);
        z = R - sa * x + ca * (z - R);
        x = rx;
      } else if (kind === 31 && t > -2.56) {
        const dx = x - t,
          dy = y + 1.31 - layer,
          angle = -travel / layer;
        x = t + cos(angle) * dx - sin(angle) * dy;
        y = layer - 1.31 + sin(angle) * dx + cos(angle) * dy;
      } else if (kind === 32) {
        x += 0.252 * cos(-travel / 0.47);
        y += 0.252 * sin(-travel / 0.47);
      } else if (kind >= 34 && kind <= 37) {
        if (kind === 34) {
          const age = (time + 0.292 * t + 0.063 * layer) % 4.38,
            size = 0.118 + 0.69 * Math.sqrt(age);
          x = x * size + 1.61 - 2.86 * age;
          y = y * size + 1.34 + 1.12 * (1 - Math.exp(-age * 1.9)) + 0.21 * age;
          reveal = 1 - smoothstep(1.84, 4.36, age);
        } else if (kind <= 37) {
          const age = (time + t) % 1;
          x = x * age + 1.51 - 2.9 * age;
          y = y * age + (kind === 35 ? -0.86 : 1.36 + 2 * age);
          reveal = 1 - age;
        }
      }
      if (opening < 1) {
        if (kind === 1) y -= drop;
        else if (kind === 0 || kind === 2) {
          y -= z * 0.064 * (1 - smoothstep(0.05 * layer, 0.69 + 0.05 * layer, opening));
        } else if (kind === 4 || kind === 5) {
          const delay = 0.035 * layer + (kind === 5 ? 0.15 * t : 0);
          y -= z * (0.18 + 0.044 * cos(layer)) * (1 - smoothstep(delay, delay + 0.68, opening));
          reveal = smoothstep(delay, delay + 0.43, opening);
        } else if (kind === 14) {
          const delay = 0.13 + 0.35 * Math.min(1, Math.max(0, 0.5 + (x * height) / (z * width))) + 0.18 * t;
          reveal = smoothstep(delay, delay + 0.34, opening);
          y -= z * 0.085 * t * (1 - reveal);
        } else if (kind === 8 || kind === 9) {
          y -= z * 0.095 * (1 - smoothstep(0, 0.86, opening));
          reveal = smoothstep(0, 0.4, opening);
        }
      }
      if (kind === 14) {
        const wind = layer * 7 + time * 0.29;
        x += z * 0.029 * sin(wind);
        y += z * (0.026 * sin(1.4 * wind) + 0.012 * cos(layer * 16 - time * 0.33));
      }
      if (kind === 0 || kind === 2) {
        y +=
          z *
          (0.015 * (sin(phase + time * 0.55) + 0.46 * sin(phase * 2.27 - time * 0.38)) +
            0.009 * cos(time * 0.35 + data[i + 13] * 2 + data[i + 12] * 7));
        x += z * 0.021 * sin(time * 0.36 + data[i + 13] + data[i + 12] * 4 + phase * 0.26);
      }
      if (kind === 2 || kind === 3) y += z * 0.013 * sin(phase + time * 0.42 + seed * 23);
      if (kind === 4 || kind === 5) {
        const swim = time * 1.15 + layer;
        y += z * 0.028 * sin(swim);
        x +=
          z *
          (0.023 * sin(time * 0.61 + data[i + 13]) + (kind === 5 ? 0.041 * t * sin(t * 7 - 1.8 * swim) : 0));
      }
      if (kind === 8 || kind === 9) {
        if (kind === 8) {
          const beat = time * 2.65 - 0.24 * data[i + 13] - 0.17 * data[i + 12];
          let fold = 0.045 + (0.5 - 0.5 * cos(beat)) * (0.48 + 0.18 * sin(time * 1.14));
          if (opening < 1) {
            const delay = 0.055 * Math.min(layer, 1);
            fold = 1.4 + (fold - 1.4) * smoothstep(delay, 0.88 + delay, opening);
          }
          z += Math.abs(x) * sin(fold);
          x *= cos(fold);
        }
        x += 0.22 * sin(time * 0.64);
        y += 0.33 * sin(time * 1.28);
      }
      if (kind === 10) {
        x += z * 0.048 * sin(time * 0.33 + data[i + 13]);
        y += z * 0.048 * cos(time * 0.44 + data[i + 12] * 24);
      }
      if (kind === 11 || kind === 12) {
        const drift = data[i + 13] * 0.93 + time * 0.18 + data[i + 12] * 4;
        x += z * 0.024 * cos(drift);
        y += z * 0.031 * sin(drift * 1.37);
      }
      if (kind === 7) {
        let angle = 0.064 * sin(0.65 * time) + 0.078 * t * sin(0.7 * time + layer);
        if (opening < 1) {
          const delay = 0.28 * t + 0.055 * (1 - cos(layer)) * t;
          const unfurl = smoothstep(delay, 0.62 + delay, opening);
          x *= 0.32 + 0.68 * unfurl;
          y *= 0.32 + 0.68 * unfurl;
          angle -= 0.38 * (1 - unfurl) * t;
          reveal = smoothstep(delay, delay + 0.32, opening);
        }
        const bx = x * cos(angle) - y * sin(angle);
        y = x * sin(angle) + y * cos(angle);
        x = bx;
      }
      const px = x,
        py = y,
        pz = z;
      if (camera) {
        x -= camera.eye[0];
        y -= camera.eye[1];
        z -= camera.eye[2];
      } else z -= pivot;
      const depth = b * c * x + d * y + a * c * z + (camera ? 0 : dist);
      if (depth < 0.4) continue;
      let u = ((a * x - b * z) * focal) / depth,
        v = ((c * y - d * (b * x + a * z)) * focal) / depth;
      const h = ((data[i + 7] * focal) / depth) * radius * 4.3,
        w = h * data[i + 15];
      if (Math.abs(u) > width / 2 + w || Math.abs(v) > height / 2 + h) continue;
      if (picking) {
        const dx = (u - pulse[0] * height) / w,
          dy = (v - pulse[1] * height) / h;
        if (reveal * data[i + 11] * Math.exp(-9 * (dx * dx + dy * dy)) >= 0.16)
          return { x: px, y: py, z: pz, kind, time, scale: focal / (height * depth) };
        continue;
      }
      if (active) {
        const r = origin
          ? Math.hypot(px - origin.x, py - origin.y, pz - origin.z) * origin.scale
          : Math.hypot(u / height - pulse[0], v / height - pulse[1]);
        const amount = height * Math.exp(-(((r - pulse[2] * 0.52) * 17) ** 2) - pulse[2] * 1.48);
        u += amount * (seed - 0.5) * 0.11;
        v += amount * seed * 0.12;
      }
      const hue =
        kind === 14
          ? 40
          : kind === 13
            ? 0
            : scene === 3 && data[i + 9] > red && kind === 8
              ? 40
              : scene === 1 && red < blue
                ? 24
                : scene === 2 && ((data[i + 9] < 0.46 && kind === 7) || (kind >= 11 && blue > 1))
                  ? 32
                  : red > blue * 1.24
                    ? 16
                    : red < blue * 0.47
                      ? 0
                      : 8;
      const light =
        kind === 1 ? Math.floor(4.8 + data[i + 9] * 3) : Math.min(7, Math.floor(Math.max(red, blue) * 7));
      const ch =
        seed < 0.15
          ? letterCount + Math.floor((16 * seed) / 0.15)
          : Math.floor(((seed * 354.3) % 1) * letterCount);
      const panel = kind === 4 && data[i + 13] === 0 && data[i + 9] < 0.6;
      ctx.globalAlpha = Math.min(1, reveal * data[i + 11] * (panel ? 0.72 : 1));
      ctx.drawImage(
        texture,
        (hue + light) * side,
        ch * side,
        side,
        side,
        width / 2 + u - w / 2,
        height / 2 - v - h / 2,
        w,
        h,
      );
    }
    ctx.globalAlpha = 1;
  }
  return {
    resize,
    upload(field, surround) {
      lastPulse = null;
      sort = surround ? worldOrder(field, surround === 'train') : null;
      data = field;
    },
    draw,
    get count() {
      return data.length / 16;
    },
  };
}
