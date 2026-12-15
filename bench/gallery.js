// Run against one or more local Remix servers with the same Chrome and drawing buffer.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const urls = process.argv.slice(2);
if (!urls.length) urls.push('http://127.0.0.1:44100');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.route('**/gallery-bench', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>',
    }),
  );
  let device;
  const frames = new Map();
  for (const url of urls) {
    await page.goto(new URL('/gallery-bench', url).href);
    const info = await page.evaluate(async () => {
      // /workers serves the same source modules at stable URLs even in production.
      const root = '/workers/app/engine/public/';
      const { renderer } = await import(root + 'afterglow/renderer.js');
      const { generate } = await import(root + 'afterglow/generate.js');
      const { scenes } = await import(root + 'afterglow/library.js');
      const { studyView } = await import(root + 'cinema/view.js');
      const { worldView } = await import(root + 'cinema/world.js');
      const gl = document.querySelector('canvas').getContext('webgl2', {
        alpha: false,
        depth: false,
        antialias: false,
        powerPreference: 'high-performance',
      });
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const scene = renderer(gl);
      scene.resize();
      const width = gl.drawingBufferWidth,
        height = gl.drawingBufferHeight,
        aspect = width / height;
      let instances = 0, bytes = 0;
      const draw = gl.drawArraysInstanced.bind(gl),
        upload = gl.bufferSubData.bind(gl);
      gl.drawArraysInstanced = (mode, first, count, n) => {
        instances += n;
        draw(mode, first, count, n);
      };
      gl.bufferSubData = (...args) => {
        bytes += args[2].byteLength;
        upload(...args);
      };
      const elements = gl.drawElementsInstanced.bind(gl),
        update = gl.texSubImage2D.bind(gl);
      gl.drawElementsInstanced = (mode, count, type, offset, n) => {
        instances += (n * count) / 6;
        elements(mode, count, type, offset, n);
      };
      gl.texSubImage2D = (...args) => {
        bytes += args[4] * args[5] * (args[6] === gl.RED_INTEGER ? 4 : 16);
        update(...args);
      };
      const tick = () => new Promise(requestAnimationFrame);
      const median = (a) => (a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2) : null);
      const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      window.measure = async ({ id, orbit, zoom }) => {
        const [name, , study] = scenes[id];
        const data = generate({ id, study, aspect });
        scene.upload(data, id === 4 ? 'alpine' : study === 'train' ? 'train' : null);
        function frame(i) {
          const yaw = orbit ? i * 0.024 : 0;
          const view = study
            ? studyView(id === 6, aspect, yaw, 0, zoom)
            : id === 4
              ? worldView(false, aspect, yaw, 0, zoom)
              : { yaw, pitch: 0, dolly: 0 };
          scene.draw({
            scene: id,
            ...view,
            time: 3 + i / 60,
            radius: 1,
            typeMix: 1,
            palette: 0,
            pulse: [0, 0, 3],
          });
        }
        for (let i = 0; i < 6; i++) frame(i);
        drain();
        instances = bytes = 0;
        const batch = [],
          gpu = [],
          queries = [];
        for (let i = 0; i < 9; i++) {
          if (timer) {
            const q = gl.createQuery();
            queries.push(q);
            gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
          }
          const start = performance.now();
          for (let j = 0; j < 4; j++) frame(i * 4 + j + 6);
          if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT);
          drain();
          batch.push((performance.now() - start) / 4);
          await tick();
        }
        if (timer && !gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const q of queries)
            if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
              gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 4e6);
        }
        for (const q of queries) gl.deleteQuery(q);
        const result = {
          name,
          orbit,
          zoom,
          total: scene.count,
          submitted: Math.round(instances / 36),
          upload: Math.round(bytes / 36),
          batchMs: median(batch),
          gpuMs: median(gpu),
        };
        // Compare an identical pose, never two different animation ticks.
        const pixels = new Uint8Array(width * height * 4);
        frame(24);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL error');
        return { result, pixels: pixels.toBase64() };
      };
      return {
        renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        width,
        height,
        timer: !!timer,
      };
    });
    console.log(url, info);
    if (urls.length > 1) assert(info.renderer, 'Cannot verify GPU');
    device ??= info;
    assert.deepEqual(info, device, 'Device or drawing buffer changed');
    for (const [id, orbit = false, zoom = 1] of [
      [2],
      [0],
      [1],
      [3],
      [5],
      [4],
      [4, true],
      [6],
      [6, true],
      [6, true, 4],
    ]) {
      const options = { id, orbit, zoom };
      const key = JSON.stringify(options);
      const sample = await page.evaluate((opts) => window.measure(opts), options);
      const pixels = Buffer.from(sample.pixels, 'base64');
      const before = frames.get(key);
      if (!before) frames.set(key, pixels);
      else {
        let error = 0,
          max = 0;
        for (let i = 0; i < pixels.length; i++) {
          const delta = Math.abs(pixels[i] - before[i]);
          error += delta;
          max = Math.max(max, delta);
        }
        sample.result.rgbMAE = error / (pixels.length * 0.75);
        sample.result.maxDelta = max;
      }
      console.log(JSON.stringify(sample.result));
    }
  }
} finally {
  await browser.close();
}
