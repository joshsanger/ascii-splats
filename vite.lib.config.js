import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const notices = [
  ['ASCII Splats', 'LICENSE'],
  ['three', 'node_modules/three/LICENSE'],
  ['isosurface', 'node_modules/isosurface/LICENSE'],
].map(([name, path]) => `/*! ${name}\n${readFileSync(path, 'utf8')}\n*/\n`).join('');

export default defineConfig({
  publicDir: false,
  plugins: [
    {
      name: 'retain-license-notices',
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === 'chunk') chunk.code = notices + chunk.code;
        }
      },
    },
  ],
  build: {
    outDir: 'lib',
    lib: { entry: 'src/ascii-splats.js', formats: ['es'], fileName: () => 'ascii-splats.js' },
  },
});
