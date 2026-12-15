import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { sceneKeys } from './src/afterglow/library.js';

export default defineConfig(async ({ command, isPreview }) => {
  // Keep the original experiments available locally, outside the published site.
  if (command === 'serve' && !isPreview) {
    const legacy = new URL('./src/living-ascii/ascii.js', import.meta.url);
    const { buildAtlas } = await import(legacy.href);
    return { appType: 'mpa', define: { __FITTED_ATLAS__: JSON.stringify(buildAtlas()) } };
  }
  return {
    appType: 'mpa',
    build: { copyPublicDir: false },
    plugins: [
      {
        name: 'ascii-splats-assets',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'LICENSE.txt', source: readFileSync('LICENSE') });
          const previews = sceneKeys.map((key) => `scenes/${key}.webp`);
          for (const fileName of [
            'ascii-splats.svg',
            'favicon.svg',
            'og.png',
            'geist-LICENSE.txt',
            ...previews,
          ]) {
            this.emitFile({ type: 'asset', fileName, source: readFileSync(`public/${fileName}`) });
          }
        },
      },
    ],
  };
});
