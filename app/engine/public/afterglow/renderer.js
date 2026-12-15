import { splatAtlas, letterCount } from './glyphs.js';
import { sun, sunDrop } from './field.js';
import { worldOrder } from '../cinema/world.js';
import { galleryBuffer } from './gallery-buffer.js';
import { em, smoothAtlas } from './lettering.js';
import vertex from './splat.vert.js';
import { pickFragment, pulseTarget, pulseVertex } from './pulse.js';
import fragment from './splat.frag.js';
import skyFragment from './sky.frag.js';
import printFragment from './print.frag.js';

export function program(gl, vs, fs) {
  const handle = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  // Avoid a GPU round trip per shader. Collect compile logs only on failure.
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(handle).map((shader) => gl.getShaderInfoLog(shader));
    throw Error([gl.getProgramInfoLog(handle), ...logs].join('\n'));
  }
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(handle, i).name;
    uniforms[name] = gl.getUniformLocation(handle, name);
  }
  return { handle, uniforms };
}

function font(gl, data, size, smooth) {
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    gl.R8,
    size,
    size,
    data.length / (size * size),
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    data,
  );
  if (smooth) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, param, gl.CLAMP_TO_EDGE);
}

export function renderer(gl, { indexed = false } = {}) {
  // Program variants share the VAO, one active field, the atlases and the
  // compositor target. Only link the variants actually visited in this tab.
  let world;
  const passes = new Map();
  function pipeline(study) {
    const key = world ? (study ? 'rail' : 'alpine') : study;
    if (passes.has(key)) return passes.get(key);
    const source = indexed
      ? vertex
          .replace('#version 300 es', '#version 300 es\n#define INDEXED')
          .replace('// @surface-records', indexed.source)
      : study
        ? vertex.replace('// @study', '#define STUDY\n' + study.motion)
        : vertex;
    const fullscreen = `#version 300 es
      void main(){gl_Position=vec4(float(gl_VertexID%2)*4.-1.,float(gl_VertexID/2)*4.-1.,0.,1.);}`;
    const vs = (world ? source.replace('#version 300 es', '#version 300 es\n#define WORLD') : source).replace(
      '// @pulse',
      pulseVertex,
    );
    const field = program(
      gl,
      vs,
      study ? fragment.replace('#version 300 es', '#version 300 es\n#define STUDY') : fragment,
    );
    const sky = program(gl, fullscreen, study?.sky ?? skyFragment);
    const print = program(gl, fullscreen, study?.print ?? printFragment);
    gl.useProgram(field.handle);
    gl.uniform1i(field.uniforms.lettering, 1);
    gl.uniform1i(field.uniforms.pulseHit, 5);
    let picker;
    const result = {
      field,
      sky,
      print,
      pick() {
        const source = vs.replace('#version 300 es', '#version 300 es\n#define PICK');
        return (picker ??= program(gl, source, pickFragment));
      },
    };
    passes.set(key, result);
    return result;
  }
  const hit = pulseTarget(gl);
  const empty = new Uint32Array(4);
  let lastX, lastY, lastAge;
  const target = gl.createFramebuffer(),
    image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, image);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
  font(gl, splatAtlas(), 8, false);
  gl.activeTexture(gl.TEXTURE1);
  font(gl, smoothAtlas(), em, true);
  gl.activeTexture(gl.TEXTURE0);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const gallery = indexed ? null : galleryBuffer(gl);
  const buffer = indexed ? gl.createBuffer() : null;
  if (indexed) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 4, 0);
    gl.vertexAttribDivisor(0, 1);
  }
  gl.bindVertexArray(null);
  // Accumulate coverage in the spare alpha channel without changing RGB.
  // The bloom mip chain then doubles as a soft, camera-correct occlusion mask.
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let total = 0,
    current,
    closeUp = false,
    pixelBudget = Infinity,
    resolutionScale = 1;
  // Limit sustained overdraw on integrated GPUs, without reducing the number
  // of splats or changing the geometry. Don't resize on a single slow frame.
  function easeLoad() {
    if (gl.canvas.width * gl.canvas.height <= 1000000) return;
    pixelBudget = Math.max(950000, gl.canvas.width * gl.canvas.height * 0.73);
    resize();
  }
  function resize() {
    const w = gl.canvas.clientWidth,
      h = gl.canvas.clientHeight;
    const budget = Math.min(pixelBudget, closeUp ? 4200000 : 1700000);
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(budget / (w * h)));
    resolutionScale = Math.max(1, dpr / Math.sqrt(1700000 / (w * h)));
    if (gl.canvas.width === Math.round(w * dpr) && gl.canvas.height === Math.round(h * dpr) && total) return;
    gl.canvas.width = Math.round(w * dpr);
    gl.canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      gl.canvas.width,
      gl.canvas.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
  }
  function upload(data, surround = null) {
    if (!indexed && current === data) return;
    current = data;
    lastAge = Infinity;
    total = (indexed ? data.field : data).length / 16;
    if (gallery) {
      world = surround && worldOrder(data, surround === 'train');
      return gallery.upload(data);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    indexed.set(data);
    gl.bufferData(gl.ARRAY_BUFFER, total * 4, gl.DYNAMIC_DRAW);
  }
  function reorder(indices) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, indices);
  }
  function draw({
    yaw,
    pitch,
    dolly,
    time,
    opening = 1,
    radius,
    typeMix,
    pulse,
    palette,
    scene = 0,
    camera,
    count = total,
    step = 0,
    mix = 0,
    study = null,
    original = false,
  }) {
    const { field, sky, print, pick } = pipeline(study);
    // Give close views more backing pixels. Hysteresis avoids repeatedly
    // reallocating the framebuffer around the transition on a trackpad.
    if (closeUp ? dolly < 0.45 : dolly > 1.3) {
      closeUp = !closeUp;
      resize();
    }
    const { sin, cos } = Math;
    const a = cos(yaw),
      b = sin(yaw),
      c = cos(pitch),
      d = sin(pitch);
    const view = camera?.view ?? [a, -b * d, b * c, 0, c, d, -b, -a * d, a * c];
    // Pull the orbit pivot closer when travelling through the ridges. The
    // near-field sheets then slide past us rather than crossing the camera.
    const dist = (13 - dolly) * 0.74;
    const eye = camera?.eye ?? [-dist * b * c, -dist * d, dolly + dist * (1 - a * c)];
    function use(p) {
      gl.useProgram(p.handle);
      const u = p.uniforms;
      gl.uniform2f(u.screen, gl.canvas.width, gl.canvas.height);
      gl.uniformMatrix3fv(u.view, false, view);
      gl.uniform3fv(u.eye, eye);
      gl.uniform1f(u.focal, camera?.focal ?? 1 + dolly * 0.043);
      return u;
    }
    const drop = scene === 0 ? sunDrop(opening) : 0;
    const ids = world?.(camera, time, gl.canvas.width / gl.canvas.height, radius);
    function drawField(pass) {
      gl.bindVertexArray(vao);
      const u = use(pass);
      if (indexed) indexed.bind(u, step, mix);
      if (!indexed && !study) gl.uniform1i(u.enhanced, !original);
      gl.uniform1i(u.letterCount, letterCount);
      gl.uniform3fv(u.pulse, pulse);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.opening, opening);
      gl.uniform1f(u.sunDrop, drop);
      gl.uniform1f(u.radius, radius);
      gl.uniform1f(u.typeMix, typeMix);
      gl.uniform1f(u.focus, 1);
      if (gallery) gallery.draw(u, count, ids, time);
      else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    gl.disable(gl.BLEND);
    // Gallery, cinema and lab may mutate the same pulse array. Re-pick only
    // when a new pulse starts, not when the camera or the animation moves.
    const [x, y, age] = pulse;
    if (age >= 0 && age < 2.4 && (age < lastAge || x !== lastX || y !== lastY)) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, hit);
      gl.viewport(0, 0, 1, 1);
      gl.clearBufferuiv(gl.COLOR, 0, empty);
      drawField(pick());
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    }
    lastX = x;
    lastY = y;
    lastAge = age >= 0 ? age : Infinity;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.bindVertexArray(null);
    const bg = use(sky);
    gl.uniform3f(bg.sun, sun[0], sun[1] - drop, sun[2]);
    gl.uniform1i(bg.sceneId, scene);
    if (!study && !indexed) gl.uniform1i(bg.surround, !!world);
    gl.uniform1f(bg.time, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    drawField(field);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.generateMipmap(gl.TEXTURE_2D);
    const composite = use(print);
    gl.uniform1f(composite.mipBias, Math.log2(resolutionScale));
    gl.uniform1i(composite.palette, palette);
    gl.uniform1i(composite.sceneId, scene);
    gl.uniform1f(composite.time, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    resize,
    upload,
    reorder,
    draw,
    easeLoad,
    get count() {
      return total;
    },
  };
}
