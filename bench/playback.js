// Optional Chrome/Playwright benchmark. Run against one or more local Vite servers.
// Reuse one browser, not one GL context: check the actual GPU on each page.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const urls = process.argv.slice(2);
if (!urls.length) urls.push('http://127.0.0.1:44100');
const browser = await chromium.launch({ channel: 'chrome' });
const manual = !!process.env.NO_FLOAT_LINEAR;
let renderer;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.route('**/playback.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>',
    }),
  );
  page.on('pageerror', (e) => console.error(e));
  for (const url of urls) {
    await page.goto(new URL('/playback.html', url).href);
    const device = await page.evaluate(async (manual) => {
      const { createViewer } = await import('/assets/app/engine/public/lab/viewer.js');
      const { fromFile, fromSDF } = await import('/assets/app/engine/public/lab/convert.js');
      const { swimCycle } = await import('/assets/app/engine/public/lab/swim.js');
      const { orbit, depthBuckets } = await import('/assets/app/engine/public/lab/orbit.js');
      const { poseAt, poseStep, pairFields, morphInto } = await import('/assets/app/engine/public/lab/motion.js');
      const { encode, decode } = await import('/assets/app/engine/public/lab/codec.js');
      const canvas = document.querySelector('canvas');
      const gl = canvas.getContext('webgl2', { depth: true, alpha: false, antialias: false });
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      if (manual) {
        const get = gl.getExtension.bind(gl);
        gl.getExtension = (name) => (name === 'OES_texture_float_linear' ? null : get(name));
      }
      let bytes = 0;
      for (const method of ['bufferSubData', 'bufferData', 'texSubImage2D', 'texImage2D']) {
        const call = gl[method].bind(gl);
        gl[method] = (...a) => {
          // The baseline streams RGBA32F rectangles and typed-array buffer updates.
          if (method === 'bufferSubData') bytes += a[2].byteLength;
          if (method === 'bufferData') bytes += a[1].byteLength ?? 0;
          if (method === 'texSubImage2D') bytes += a[4] * a[5] * 16;
          if (method === 'texImage2D') bytes += a[8]?.byteLength ?? 0;
          return call(...a);
        };
      }
      const viewer = createViewer(canvas);
      const tick = () => new Promise(requestAnimationFrame);
      const median = (a) => (a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(3) : null);
      const pixels = (w = 1, h = 1) => {
        const out = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return out;
      };
      window.measure = async ({ name, count, morph = false, split = 0 }) => {
        const response = await fetch('/models/' + name + '.glb');
        if (!response.ok) throw Error(name);
        const file = new File([await response.blob()], name + '.glb');
        const asset = await fromFile(file, {
          ink: 'prism',
          progressive: true,
          count,
          cycle: name === 'fish' ? swimCycle : null,
          clip: name === 'Fox' ? 2 : 0,
        });
        viewer.set(asset);
        const target = morph
          ? pairFields(
              asset.field,
              fromSDF((x, y, z) => Math.hypot(x, y, z) - 0.8, { count, resolution: 28 }).field,
            )
          : null;
        if (target) viewer.setTarget({ field: target }, { paired: true });
        const params = (i) => ({
          seconds: i / 60,
          yaw: (name === 'lion_head' ? 0 : 1.18) + i * 0.008,
          fit: name === 'lion_head' ? 1.05 : 1.5,
          pitch: -0.16,
          split,
          mix: morph ? i / 70 : 0,
        });
        const draw = (i) => viewer.draw(params(i));
        // CPU-only pass: mirror the corresponding revision's pose and order work.
        // No GL calls here, so queue stalls are not mistaken for sorting time.
        const resident = !!poseStep;
        const { animation, field } = asset;
        const current = resident ? field : field.slice();
        const posed = !resident && animation ? field.slice() : field;
        const order = depthBuckets(current, asset);
        const prep = [];
        for (let i = 0; i < 46; i++) {
          const { seconds, yaw, pitch, mix } = params(i);
          const view = orbit(yaw, pitch, 1, 1.6).view;
          const start = performance.now();
          if (!resident) {
            if (animation) poseAt(asset, seconds, posed, count);
            if (mix) morphInto(posed, target, mix, current, count);
            else if (animation) current.set(posed);
          }
          order(view, count, false, resident && animation ? poseStep(animation, seconds) : 0, target, mix);
          if (i >= 6) prep.push(performance.now() - start);
        }
        for (let i = 0; i < 6; i++) draw(i);
        pixels();
        bytes = 0;
        const queries = [],
          batches = [],
          intervals = [];
        for (let i = 0; i < 8; i++) {
          const query = timer && gl.createQuery();
          if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          const start = performance.now();
          for (let j = 0; j < 5; j++) draw(i * 5 + j + 6);
          if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT);
          pixels(); // drain once per batch, outside the GPU timer
          batches.push((performance.now() - start) / 5);
          queries.push(query);
          await tick();
        }
        const upload = bytes / 40;
        const gpu = [];
        if (timer && !gl.getParameter(timer.GPU_DISJOINT_EXT))
          for (const q of queries) {
            if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
              gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 5e6);
          }
        if (timer) for (const q of queries) gl.deleteQuery(q);
        let last = await tick();
        for (let i = 0; i < 46; i++) {
          draw(i);
          const now = await tick();
          if (i >= 6) intervals.push(now - last);
          last = now;
        }
        const result = {
          name,
          count,
          morph,
          split,
          upload,
          prepMs: median(prep),
          batchMs: median(batches),
          gpuMs: median(gpu),
          rafMs: median(intervals),
          rafMeanMs: +(intervals.reduce((a, b) => a + b) / intervals.length).toFixed(2),
        };
        if (resident && count === 72000) {
          // Compare exactly the same view and pose, not a second animation tick.
          const view = { ...params(20), split: 0 };
          viewer.draw(view);
          const snapshot = viewer.snapshot();
          const blob = await encode(snapshot, 'benchmark', { compact: true, recipe: asset.recipe });
          const copy = await decode(blob);
          result.shareBytes = blob.size;
          if (copy.field.length !== snapshot.length || blob.size >= 1000000)
            throw Error('Compact size/count');
          for (let j = 3; j < snapshot.length; j += 16)
            if (copy.field[j] !== snapshot[j]) throw Error('Seed mismatch');
          const capture = (zoom) => {
            viewer.draw({ ...view, zoom });
            return pixels(canvas.width, canvas.height);
          };
          const before = [capture(1), capture(3)];
          viewer.set(copy);
          result.rgbMAE = [1, 3].map((zoom, i) => {
            const after = capture(zoom);
            let error = 0;
            for (let j = 0; j < after.length; j++)
              if (j % 4 !== 3) error += Math.abs(before[i][j] - after[j]);
            return +(error / (after.length * 0.75 * 255)).toFixed(6);
          });
        }
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL error');
        return result;
      };
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
        size: [canvas.width, canvas.height],
        resident: !!poseStep,
        linear: !!gl.getExtension('OES_texture_float_linear'),
        timer: !!timer,
      };
    }, manual);
    console.log(url, device);
    assert.deepEqual(device.size, [1440, 900]);
    if (urls.length > 1) assert(device.renderer, 'Cannot verify matching hardware');
    renderer ??= device.renderer;
    assert.equal(device.renderer, renderer, 'GPU switched between runs');
    const cases = [
      { name: 'fish', count: 72000, split: 0.45 },
      { name: 'Fox', count: 240000 },
      { name: 'Fox', count: 72000 },
      { name: 'lion_head', count: 72000 },
      { name: 'lion_head', count: 72000, morph: true },
    ];
    if (device.resident && process.env.STRESS) cases.push({ name: 'fish', count: 1000000 });
    for (const options of cases) {
      const result = await page.evaluate((opts) => window.measure(opts), options);
      console.log(JSON.stringify(result));
      if (device.resident) assert.equal(result.upload, options.count * 4);
    }
  }
} finally {
  await browser.close();
}
