// MapLibre GL 6 loads its web worker from a file next to its own module. Once
// bundled, that file isn't served, so copy it into public/ and point MapLibre
// at it with setWorkerUrl (see src/components/map/maplibre.ts). Runs before
// `dev` and `build` so the copy always matches the installed version.
import { copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const source = require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs')
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
copyFileSync(source, join(root, 'public', 'maplibre-gl-worker.mjs'))
