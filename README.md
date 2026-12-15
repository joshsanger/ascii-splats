# ASCII Splats

A 3D drawing tool where every brushstroke is a character. Orbit a scene or model and the letters turn with the surface. Zoom out and the marks merge into light and shadow.

![Four ASCII Splats scenes: Nightbloom's pink flower, Solar Tide's sunset, Borealis's snowbound cabin, and Night Express's steam locomotive](docs/gallery.webp)

[Live gallery](https://ascii-splats.vercel.app/) · [Demos](https://ascii-splats.vercel.app/lab) · [Run locally](#run-the-gallery) · [Try your own model](#try-your-own-model) · [Use the library](#use-the-library)

## Run the gallery

This is a **Remix 3** application. Use Node.js 24.3+:

```sh
npm ci
npm run dev
```

Open `http://localhost:44100` (or run `npm run hmr` for live server and browser updates). The seven scenes are authored 3D worlds, not model imports, videos or screen filters. **Borealis** (`/?scene=borealis`) and **Night Express** (`/?scene=night-express`) let you orbit all the way around; the other scenes are composed for a bounded camera arc. **Nightbloom** opens by default. The picker also includes **Solar Tide**, **Pelagia**, **Luna** and **Slow Burn**.

Drag to orbit, scroll or pinch to zoom, and release a click or tap to pulse the scene. Pick a scene from the thumbnail menu, use the adjacent arrows, or press `[` / `]`. Sound is off by default. With sound on, tap across the scene to change notes. Arrow keys orbit; `+` / `-` zoom, Enter pulses, Space pauses, `R` resets and `F` toggles fullscreen. Reduced motion starts paused.

The gallery uses WebGL2 for its full rendering and a simplified Canvas fallback when WebGL2 is unavailable. The model lab, standalone motion studies and library viewer require WebGL2. Transparency is approximate, using depth buckets for the full-orbit scenes and the model lab, and fixed depth layers for the bounded gallery scenes.

To run in production mode locally (no separate build step required):

```sh
npm run start
```

The Remix 3 server serves `/`, `/lab`, and `/cinema` along with fingerprinted `/assets/*` modules, `/workers/*` module workers, and static assets from `public/`. Legacy `/lab.html` and `/cinema.html` URLs redirect (`301`) to `/lab` and `/cinema`.

## Try your own model

Choose **Demos** in the gallery or open [`/lab`](https://ascii-splats.vercel.app/lab) directly (`http://localhost:44100/lab` locally). The demo viewer converts mesh surfaces to glyphs rather than recreating the authored gallery scenes. It opens on the lion. Drag the divider to compare the gray reference mesh with the ink. Switch to **Splats** and zoom in, or turn **ASCII mix** down to zero to see the Gaussian shapes. Try **Spin** or drag to orbit. Click or tap the splats, or focus the canvas and press Enter, to send a ripple through the ink. Drags and pinches don't trigger a ripple.

![A frame of the running fox and the carved horse statue rendered as ASCII splats](docs/models.webp)

*Fox by PixelMannen (CC0), animated by tomkranis and converted to glTF by AsoboStudio and scurest ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)); re-lit and sampled as ASCII splats. Horse Statue 01 by Rico Cilliers (CC0). [Sources and changes](public/models/CREDITS.md).*

- **Detail:** the [lion head close-up](docs/lion.webp) starts from 47,214 triangles. Adaptive detail reveals more samples with zoom, up to 4× the starting count. Presets through 144,000 cap at 240,000. The 250,000 and 1,000,000 stress presets allow up to a million records and use significantly more memory. Turn adaptive detail off for a fixed count and larger letters when zooming.
- **Motion:** open `/lab?model=fish` for a barramundi swimming in place. The worker bends the static model around a traveling spine wave, and both views follow the same loop. Open `/lab?model=fox` and choose Survey, Walk or Run. The glyphs keep their seeds and barycentric attachments as the skin deforms. Pause to inspect the feet or tail. The worker samples the selected clip at up to 24 Hz, capped at 60 poses and 1.5 million total triangle corners across those poses. Playback interpolates between poses; overly large rigs fall back to a still.
- **Morph:** pick a second example or **Choose a model…** under **Morph to**. The worker pairs equal-size fields by 3D spatial order. The source pose freezes while the letters travel. Pause the loop and scrub. Choose **Off** to return to comparison mode.
- **Ink:** the lab defaults to **Prism**. It uses the rest shape, texture brightness and UVs so the color moves with the model. **UV spectrum** maps UV coordinates directly to a cyclic palette (projected XY if UVs are missing). **Model color** samples embedded base-color images, vertex colors and base-color factors, falling back to **Copper & blue**. These modes affect only the splats. The reference stays gray. The lab doesn't reproduce full PBR shading, transparency or external material files.
- **Math:** **Chain** is three interlocked rings defined by a signed distance function (SDF); **Gyroid** is an implicit surface. Neither needs a model file.

The [four model credits and licenses](public/models/CREDITS.md) include the CC0 sculptures and fish, and the Fox by PixelMannen, tomkranis, AsoboStudio and scurest ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) animation/conversion), rendered here as glyphs.

**Your model:** drop a self-contained, uncompressed **GLB**, **OBJ** or **STL** into the lab. Files stay in the browser. Y-up for OBJ/GLB, Z-up for STL. Limits: 32 MiB per file, one million triangles, and 64 MiB of decoded GLB accessor data. Bake instanced geometry first. Skinned GLBs can use embedded clips; this is not a general-purpose animation editor.

**Save .asplat** freezes the current pose or morph as an orbitable 3D snapshot, not a clip, rig, mesh, camera or UI preset. The export menu shows the saved count. Reopen a snapshot like a model. Both formats retain UTF-8 attribution and use a 16-byte header (`ASPL`, little-endian uint16 version and stride, uint32 record count and credit byte length) followed by the credit and a gzip stream. Packing runs in a worker.

- **Share <1 MB** (lab default, [v2](app/engine/public/lab/share.js)): fewer than 1,000,000 bytes including credits. Keeps up to 72,000 generated splats. The 13-byte records quantize position, normal, radius, stretch and RGB, reconstruct contour tangents, and reproduce exact glyph seeds from a checked sampling recipe. Without that recipe (including v1 imports), 20-byte records store literal seeds, opacity and tangent, capped at 48,000. Above the cap, Share takes a progressive prefix or stratified subset and increases radii to preserve coverage. Use Lossless for all active detail.
- **Lossless** ([v1](app/engine/public/lab/codec.js)): all active splats, with 16 column-major float32 channels unchanged. No 1 MB guarantee. This remains the default in the JavaScript API. Older readers only understand v1.

![Close detail of individual characters on the teapot, and a gyroid extracted from a signed field](docs/detail.webp)

## Motion studies (`/cinema`)

Open **Motion studies** from the lab or visit [`/cinema`](https://ascii-splats.vercel.app/cinema). These are two original, programmatic scenes built with the shared WebGL2 glyph renderer, not model imports, videos or screen-space filters.

- **Slow Burn** (`/cinema?scene=ember`) follows a charring front along split wood. The grain bends around knots. Warped cell boundaries turn into glowing cracks, with separate glyphs for ash, smoke and sparks. Inspired by the charring study in [Gökay's shader reel](https://x.com/gokayfem/status/2132155118778757339).
- **Night Express** (`/cinema?scene=train`) follows a steam train around a loop through a 3D mountain valley. The rails, viaduct and landscape stay in world space. The wheels and connecting rod follow the train's travel distance; emitted steam drifts away from it.

Drag to orbit (full turns on the train, a bounded arc on the timber), scroll or pinch to zoom, and release a tap to ripple the scene. **Space** pauses, **R** resets the view, **F** toggles fullscreen and the arrow keys switch studies. Reduced motion starts paused. A worker builds each field once; [motion.glsl.js](app/engine/public/cinema/motion.glsl.js) moves the uploaded instances on the GPU. Both studies also appear in the gallery, sharing their generators, lenses and shaders. The standalone controls above apply only to `/cinema`. Slow Burn uses fixed layer ordering. Night Express and the new Borealis use a full horizontal orbit with camera-relative depth buckets. Geometry stays in a texture. The renderer conservatively skips offscreen groups before sorting; only indices change as the camera, splat size or train position changes. Smoke and flakes use approximate depths. The studies remain separate from the `.asplat` viewer.

![Two rendered motion studies: wood turning to embers and a steam locomotive in the mountains](docs/motion.webp)

## Use the library

![The Utah teapot in one camera: original mesh on the left, 36,000 ASCII splats on the right](docs/teapot.webp)

Download `ascii-splats.js` from the [latest GitHub release](https://github.com/joshsanger/ascii-splats/releases/latest) and save it as `lib/ascii-splats.js`, or run `npm run build:lib` to build it from source. The bundle includes the browser API, Three.js loaders, Surface Nets, shaders and license notices. Check the build version at `ASCII.Splats.version`. The library is not published to npm.

Save the example below as `example.html` next to the `lib/` directory and serve both over HTTP with any static server (for example, `python3 -m http.server 8000 --bind 127.0.0.1`, then open `http://127.0.0.1:8000/example.html`). No Vite runtime, server API or model downloads are needed.

```html
<!doctype html>
<meta charset="utf-8">
<title>ASCII Splats example</title>
<link rel="icon" href="data:,">
<canvas style="width:100%;height:70vh"></canvas>
<script type="module">
  import * as ASCII from './lib/ascii-splats.js';
  const viewer = ASCII.Splats.createViewer(document.querySelector('canvas'));
  const torus = ASCII.Splats.fromSDF(
    (x, y, z) => Math.hypot(Math.hypot(x, z) - 0.63, y) - 0.21,
    { count: 72000, progressive: true }
  );
  viewer.set(torus);
  window.addEventListener('resize', viewer.resize);
  function frame(ms) {
    viewer.draw({ yaw: ms * 0.0003, seconds: ms / 1000, base: 36000, zoom: 1.1 });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>
```

Use `ASCII.Splats.fromMesh(threeObject, options)` or `await ASCII.Splats.fromFile(file, options)` instead of `fromSDF`. Options include `count`, `seed`, `ink` (`'model'` by default in the library, `'prism'`, `'uv'` or `'copper'`), `texture`, `progressive`, `motion` and zero-based `clip`. Set a same-count destination with `viewer.setTarget(other)` and draw with `mix` from 0 to 1. `viewer.snapshot()` returns the active records for `await ASCII.Splats.encode(records, credit)`; `viewer.set(await ASCII.Splats.decode(blob))` loads either format. To share a generated field, pass the **source** asset's recipe, even during a morph:

```js
const records = viewer.snapshot({ progressiveLimit: 72000 }); // optional: avoid baking the unused tail
const blob = await ASCII.Splats.encode(records, credit, { compact: true, recipe: asset.recipe });
```

Omit the recipe for custom fields. Include credits for both models in a morph. Library conversion runs on the caller's thread; the lab shows how to offload it to a worker.

## From geometry to letters

1. **Get a surface.** [sources.js](app/engine/public/lab/sources.js) uses Three.js geometry and loaders. `distanceMesh(fn)` samples a negative-inside field on `[-1, 1]³`, then extracts the zero surface with [Surface Nets](app/engine/public/lab/surfacenets.js) (adapted from [isosurface](https://github.com/mikolalysenko/isosurface)). The gyroid is an implicit field, not an exact Euclidean distance function. Try replacing `lattice` with `(x, y, z) => Math.hypot(Math.hypot(x, z) - 0.63, y) - 0.21` for a torus.
2. **Distribute the ink.** [surface.js](app/engine/public/lab/surface.js) bakes node transforms before measuring triangle area. It distributes a fixed budget over cumulative area, then samples barycentric positions and normals. Dense tessellation doesn't attract extra ink. A seeded stream keeps the same characters in place during orbit. A worker converts each source, not each frame.
3. **Draw it.** The lab and gallery share the [ellipse projection](app/engine/public/afterglow/splat.vert.js), [glyph shader](app/engine/public/afterglow/splat.frag.js) and bloom. The lab [packs](app/engine/public/lab/packing.js) three RG32UI texels per splat (24 bytes plus row padding), separate from the CPU's 64-byte records, pose atlas, morph target and depth indices. Animated records replace static geometry with exact triangle attachments. Both the letters and gray reference interpolate the same [GPU pose atlas](app/engine/public/lab/resident.js). Without float filtering the shader interpolates explicitly; clips exceeding the texture height use CPU playback. These are constructed splats, not trained Gaussian reconstructions or screen-space ASCII filters.
4. **Change viewpoint.** [orbit.js](app/engine/public/lab/orbit.js) sorts centers into 2,048 camera-depth buckets. Close depths share a bin, so transparency is approximate. For animated surfaces the CPU interpolates one scalar depth per mesh corner and applies the barycentric weights and morph. Rotation, animation and morphs normally upload only 4 bytes of indices per active splat. Repeated poses and fixed-count zoom need no upload unless the view direction changes. The renderer sleeps when idle.

`npm test` runs the Remix 3 route/asset tests and engine tests covering imports, sampling, normals, order, gallery fields and scores. `npm run typecheck` checks TypeScript types. `npm run bench:orbit` compares CPU sorting with and without repacking the records, **not GPU time or FPS**. At 144,000 splats, per-rotation upload size is 576 KB instead of 9.216 MB. The GPU trades vertex texture lookups for that bandwidth saving.

### Gallery benchmark

Run `npm run start` in each checkout on a different `PORT`. With Playwright installed as below, run `npm run bench:gallery -- http://127.0.0.1:44100 http://127.0.0.1:44101` (baseline first). The [harness](bench/gallery.js) uses the same Chrome GPU, camera path, animation clock and 1440×900 buffer, without adaptive resizing. It reports median GPU time where timer queries are available and wall time per frame in four-frame batches including a readback (`batchMs`). Neither is presented FPS. `submitted` includes unused slots in the last batch, which the vertex shader rejects. `upload` is mean bytes per frame after warmup. `rgbMAE` and `maxDelta` compare one matched frame per case in 0–255 channel units.

### Playback benchmark

Install Google Chrome and run a local server (`npm run dev` or `npm run start`). Playwright is optional and can live outside the checkout:

```sh
bench_deps=$(mktemp -d)
npm install --prefix "$bench_deps" playwright
PLAYWRIGHT="$bench_deps/node_modules/playwright/index.mjs" npm run bench:playback -- http://127.0.0.1:44100
```

Use the URL printed by the server. To compare revisions, pass the old server's URL first and the new server's URL second. `STRESS=1` adds the million-splat fish; `NO_FLOAT_LINEAR=1` exercises manual pose interpolation. [Harness](bench/playback.js).

Example local comparison against the pre-residency renderer, same Chrome session, ANGLE Metal Intel UHD 630, 1440×900, DPR 1. Timings in ms, before → after. CPU is a separate preparation-only pass. GPU uses disjoint-checked WebGL timers. Batch is elapsed time per draw with one synchronous readback per five frames. Those columns report medians; rAF is **mean callback interval** in a separate pass, not displayed FPS. Do not add the columns.

| Scene | CPU | GPU | Batch | rAF | Upload MB/frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fish, 72k, 45% comparison | 5.2 → 1.1 | 6.15 → 5.91 | 13.44 → 8.18 | 16.66 → 16.67 | 5.174 → 0.288 |
| Fox Run, 240k | 17.3 → 3.6 | 12.41 → 11.23 | 35.82 → 16.94 | 22.92 → 16.66 | 16.32 → 0.96 |
| Lion morph, 72k | 4.8 → 1.3 | 7.82 → 7.33 | 14.88 → 9.68 | 16.67 → 16.67 | 4.896 → 0.288 |
| Lion orbit, 72k | 0.6 → 0.8 | 5.51 → 5.54 | 7.04 → 7.26 | 16.66 → 16.67 | 0.288 → 0.288 |

The 1M fish ran at 17.7 ms CPU preparation, 42.19 ms GPU and 41.67 ms mean rAF interval on this machine, **not 60 FPS**. Across the 72k fish, fox, lion and morph tests, compact round trips preserved every seed. Mean absolute RGB error over the full image was below 0.06% at 1× and 0.18% at 3×, relative to the channel range. These measurements depend on hardware and framing.

## How the gallery renders

[Try Night Express](https://ascii-splats.vercel.app/?scene=night-express) and orbit from head-on to the side. The viaduct stays fixed in the landscape, the wheels turn with the train's travel, and steam trails behind it.

![Night Express head-on as it rounds the viaduct, and from the side with the moon behind its steam](docs/night-express.webp)

For the first five scenes, add `original=1` to the local URL for the previous WebGL lighting, motion and composition. Try `/?scene=borealis&original=1` to [compare the two Borealis compositions](docs/borealis.webp).

Scene settings control the blend from plain Gaussians to ASCII, splat size, flow speed and palette. The title opens scene details. In Pelagia, the WebGL compositor samples light shafts at three fixed depths and uses the splats' accumulated opacity to keep them behind the jellyfish bells.

`app/engine/public/afterglow/field.js` generates the sun, seven rolling sheets and suspended dust procedurally. This is a constructed 3D field, not a trained scene or a filter on a picture. WebGL2 draws one quad per anisotropic Gaussian. The gallery groups 512 quads per instance, using a shared index buffer and one row of records per batch. The lab retains its separate per-splat instancing path. `splat.vert.js` projects each 3D covariance onto the image plane and `splat.frag.js` samples the character in that ellipse’s coordinates. Both rendering paths use Afterglow’s own 5×6 lettering and directional marks in `app/engine/public/afterglow/glyphs.js`. During WebGL zoom, larger splats crossfade into the matching curved strokes in `lettering.js`, rasterized once into 64×64 mipmapped masks. The texture stays attached to the 3D splat. Zoom can use up to 4.2 million backing pixels instead of 1.7 million, subject to the adaptive performance cap. For the bounded camera arc the depth slices are composited back-to-front in world Z, an approximation at oblique angles. A separate pass adds bloom. The render budget adapts to sustained slow frames. Without WebGL2, `software.js` uses cached Canvas sprites and the same 3D centers, approximating the ellipses.

The WebGL2 context requests a high-performance GPU where available (potentially higher battery use). The vertex shader conservatively rejects offscreen splats before covariance projection. `fields.worker.js` builds depth-ordered buffers off the main thread. It warms the frustum-based scenes in the background when viewing one of them. The two tracking studies generate on demand, and only the selected field is uploaded. Substantial aspect changes invalidate only frustum-based fields. The render loop sleeps when paused and settled. Run `node --test tests/fields.test.js` to validate depth ordering, bounds and instance records on wide and narrow canvases.

## Original studies (`/studies.html`)

- **Kinetic Knot** — drag to rotate a 3D trefoil. Each glyph samples the nearest tube surface, its tangent and the light blocked by nearby loops.
- **Lenticular** — slide horizontally between two interleaved landscape prints. Each band switches views at a different angle.
- **Ripple Field** — tap or drag to excite a projected water surface. Horizontal position picks a note; height sets its volume. Mute tones in Settings.
- **Kaleidobloom** — drag across or up the flower to rotate and twist overlapping rings of petals.

Use the arrow keys to change studies, Space to toggle motion, and F for fullscreen. With the artwork focused, use WASD to interact or Enter to play a note on Ripple Field. Reduced motion starts paused.

## Sources for the earlier experiments

[Living ASCII](https://github.com/yusen-dev/living-ascii/tree/510bd644e88d37a40a0143e8c926ad989f60da32) by Yusen is an MIT-licensed application rather than a published npm library. `src/living-ascii/` contains its bitmap font and an adaptation of its stroke atlas and shader indexing. For the original studies, `src/print.js` renders those glyphs as colored ink on paper using cached Canvas 2D tiles. Each study supplies live per-cell directions and tones instead of the original photo and wind passes.

## License

The original source code, including the renderer and procedural scene generators, is [MIT-licensed](LICENSE). The MIT grant does not cover the ASCII Splats name and logos, screenshots, preview images, or other standalone artwork in this repo.

Third-party materials retain their own terms: [Living ASCII](public/living-ascii-LICENSE.txt), [Geist](public/geist-LICENSE.txt), and the [model fixtures and derived previews](public/models/CREDITS.md). The standalone bundle retains the Three.js and Surface Nets notices.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for bug reports and [SECURITY.md](SECURITY.md) for private vulnerability reporting.
