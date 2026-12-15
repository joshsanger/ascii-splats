// Run with the same local server and optional PLAYWRIGHT path as bench/gallery.js.
// Sample the actual wavefront, not a JS reimplementation of the shader.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/pulse-test', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="256" height="256"></canvas>' }),
  );
  await page.goto(new URL('/pulse-test', process.argv[2] || 'http://127.0.0.1:44100').href);
  const peaks = await page.evaluate(async () => {
    const root = '/workers/app/engine/public/';
    const { renderer } = await import(root + 'afterglow/renderer.js');
    const { studyView } = await import(root + 'cinema/view.js');
    const gl = document.querySelector('canvas').getContext('webgl2', { antialias: false });
    const scene = renderer(gl);
    scene.resize();
    const view = studyView(true, 1, 0, 0, 1);
    const camera = { view: [1, 0, 0, 0, 1, 0, 0, 0, 1], eye: [0, -2.5, -5.9], focal: 1 };
    // Black splats against black: the only red comes from the pulse itself.
    const study = { ...view.study, sky: `#version 300 es
      precision highp float; out vec4 color; void main(){color=vec4(0.);}` };
    const dot = (x, y, z, kind) => [x, y, z, kind, 1, 0, 0, 0.055, 0, 0, 0, 1, 0, 1, 0.5, 1];
    const wall = dot(0, -2.5, -0.9, 40);
    const pixels = new Uint8Array(256 * 256 * 4);
    function peak(target, moving = false) {
      scene.upload(new Float32Array([...wall, ...target]), 'train');
      let brightest = 0,
        arrival = 0;
      for (let i = 0; i <= 55; i++) {
        const age = i / 50;
        scene.draw({
          ...view, camera, study, time: moving ? age : 0, radius: 1, palette: 0, typeMix: 0, pulse: [0, 0, age],
        });
        if (age < 0.24) continue; // exclude the initial flash on the clicked stone
        gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        for (let j = 0; j < pixels.length; j += 4) {
          if (pixels[j] <= brightest) continue;
          brightest = pixels[j];
          arrival = age;
        }
      }
      if (gl.getError() || !brightest) throw Error('Missing WebGL pulse');
      return arrival;
    }
    return {
      wall: peak(dot(1, -2.5, -0.9, 40)),
      movingWall: peak(dot(1, -2.5, -0.9, 40), true),
      behind: peak(dot(1.4, -2.5, 1.1, 41)), // identical projection, two units farther away
      rail: peak(dot(0, -1.319, -0.516, 40)),
      engine: peak(dot(0, -0.79, -0.516, 30)),
    };
  });
  console.log('Pulse peaks (seconds)', peaks);
  assert.ok(Math.abs(peaks.wall - 1 / (5 * 0.52)) < 0.05, 'original speed across a flat wall');
  assert.ok(Math.abs(peaks.wall - peaks.movingWall) < 0.05, 'stay anchored to the passing bridge');
  assert.ok(peaks.behind > peaks.wall + 0.4, 'no simultaneous response on the distant layer');
  assert.ok(peaks.rail > 0.54, 'climb the wall and cross the deck, not straight through the corner');
  assert.ok(peaks.engine > peaks.rail + 0.13, 'reach the train after the rail');
} finally {
  await browser.close();
}
