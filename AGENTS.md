# ASCII Splats Agent Guide

This is a Remix 3 application serving the ASCII Splats interactive 3D WebGL2 gallery (`/`), Model Lab (`/lab`), and Motion Studies (`/cinema`).

## Commands

```sh
npm i
npm run dev
npm run hmr
npm run start
npm test
npm run typecheck
npm run build:lib
```

Use `npm run hmr` for live server and browser updates; `npm run dev` watches and restarts the server. `npm run start` runs in production mode without a separate build step.

## Architecture

- `app/routes.ts` defines the route contract (`/`, `/lab`, `/cinema`, `/assets/*path`, and `.html` redirects).
- `app/router.ts` wires routes, static files (`./public`), and the Remix component renderer.
- `app/assets.ts` configures the Remix 3 asset server (`remix/assets`) including browser module serving and worker-safe `three` specifier rewriting.
- `app/actions/document.tsx` renders the shared HTML shell (`<ImportMap>`, modulepreloads, browser entry script).
- `app/actions/controller.tsx` handles top-level route actions (`/`, `/lab`, `/cinema`, `/assets/*path`, legacy redirects).
- `app/actions/{gallery,lab,cinema}/` contain the SSR page components and colocated `public/` hydrated `clientEntry` components + stylesheets.
- `app/engine/public/{afterglow,cinema,lab}/` contain the WebGL2 renderers, shaders, audio synth, surface sampler, and Web Workers.
- `public/` contains static files served unchanged from the app root (`scenes/*.webp`, `models/*.glb`, `fonts/*.woff2`, icons, licenses).
- `api/index.mjs` + `vercel.json` deploy the Remix 3 Fetch handler (`router.fetch`) on Vercel.

Refer to `./.agents/skills/remix/SKILL.md` and `node_modules/remix/INDEX.md` for Remix 3 conventions and API docs.
