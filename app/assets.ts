import { createAssetServer, type ModuleLoader } from 'remix/assets'
import { componentHmr } from 'remix/component-hmr/assets'

const rootDir = process.cwd()
const isVercel = Boolean(process.env.VERCEL)
const nodeEnv = process.env.NODE_ENV ?? (isVercel ? 'production' : 'development')
const isDevelopment = !isVercel && nodeEnv === 'development'
const isProduction = isVercel || nodeEnv === 'production'
const isHmr = Boolean(isDevelopment && process.env.REMIX_NODE_HMR)

// Module Web Workers do not inherit the document's <script type="importmap">,
// and cannot resolve fingerprinted URLs dynamically. A dedicated /workers
// asset server serves worker graphs at stable URLs with bare `three`
// specifiers rewritten to direct /workers/npm/three/... URLs.
const WORKER_THREE_URLS: Record<string, string> = {
  three: '/workers/npm/three/build/three.module.js',
  'three/addons/geometries/TeapotGeometry.js':
    '/workers/npm/three/examples/jsm/geometries/TeapotGeometry.js',
  'three/addons/loaders/GLTFLoader.js': '/workers/npm/three/examples/jsm/loaders/GLTFLoader.js',
  'three/addons/loaders/OBJLoader.js': '/workers/npm/three/examples/jsm/loaders/OBJLoader.js',
  'three/addons/loaders/STLLoader.js': '/workers/npm/three/examples/jsm/loaders/STLLoader.js',
}

const THREE_SPECIFIER_RE =
  /(\bfrom\s*|\bimport\s*\(\s*)(['"])(three(?:\/addons\/[A-Za-z0-9_./-]+)?)\2/g

const workerSafeThreeLoader: ModuleLoader = (url, context, nextLoad) => {
  let result = nextLoad(url, context)
  if (!result.source) return result
  let source =
    typeof result.source === 'string'
      ? result.source
      : Buffer.from(
          result.source instanceof ArrayBuffer
            ? new Uint8Array(result.source)
            : new Uint8Array(result.source.buffer, result.source.byteOffset, result.source.byteLength),
        ).toString('utf8')

  if (!source.includes('three')) return result

  let rewritten = source.replace(
    THREE_SPECIFIER_RE,
    (match: string, prefix: string, quote: string, specifier: string) => {
      let mapped = WORKER_THREE_URLS[specifier]
      return mapped ? `${prefix}${quote}${mapped}${quote}` : match
    },
  )

  if (rewritten === source) return result
  return { ...result, source: rewritten }
}

export const assets = createAssetServer({
  basePath: '/assets',
  rootDir,

  allowFiles: ['app/routes.ts', 'app/**/public/**'],
  allowPackages: ['remix', 'three'],
  denyFiles: ['app/**/*.test.*'],
  files: {
    extensions: ['.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff2'],
  },
  sourceMaps: isDevelopment ? 'external' : undefined,
  minify: !isDevelopment,
  fingerprint: isProduction,
  watch: isDevelopment,
  hmr: isHmr
    ? {
        channel: async () => (await import('remix/node-hmr/runtime')).createBrowserHmrChannel(),
        moduleImporter: 'remix/multiple-import-maps-polyfill',
      }
    : undefined,
  scripts: {
    loaders: isHmr ? [componentHmr()] : undefined,
  },
})

export const workerAssets = createAssetServer({
  basePath: '/workers',
  rootDir,

  allowFiles: ['app/engine/public/**'],
  allowPackages: ['three'],
  denyFiles: ['app/**/*.test.*'],
  sourceMaps: isDevelopment ? 'external' : undefined,
  minify: !isDevelopment,
  fingerprint: false,
  watch: isDevelopment,
  scripts: {
    external: Object.values(WORKER_THREE_URLS),
    loaders: [workerSafeThreeLoader],
  },
})

const entry = 'app/actions/public/entry.ts'

export async function getMainScriptEntry() {
  return await assets.getScriptEntry(entry)
}
