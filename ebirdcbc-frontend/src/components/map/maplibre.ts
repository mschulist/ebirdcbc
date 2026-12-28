import * as maplibregl from 'maplibre-gl'

// Served from public/, copied there by scripts/copy-maplibre-worker.mjs. The
// default worker location doesn't exist once MapLibre is bundled.
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')

export { maplibregl }
