/// <reference types="vite/client" />
/**
 * The map itself: MapLibre drawing OpenFreeMap's tiles of OpenStreetMap's data, no key and no account, the credit
 * drawn by the library from the style and never folded away. The one file that imports the library, and reached by
 * `import('./mapDraw')` alone (`maps.ts`), so no person fetches it before they open a map.
 */
import { Map, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Maps } from './page';

/** Where the map's style is read. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
/** How long the style may take before the map counts as not opened. */
const STYLE_MS = 10_000;

setWorkerUrl(workerUrl);

/** A flat map, north up, that a finger moves under a pin standing in its middle; a tap brings that spot to the middle.
 * Rejects where the browser cannot draw it (no WebGL2: the constructor throws) or its style does not come in time. */
export const draw: Maps['draw'] = (box, at, zoom, moved) =>
  new Promise((resolve, reject) => {
    const map = new Map({
      container: box,
      style: STYLE_URL,
      center: [at.lng, at.lat],
      zoom,
      attributionControl: { compact: false },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 0,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.on('click', (event) => void map.easeTo({ center: event.lngLat }));
    map.on('moveend', () => {
      const { lat, lng } = map.getCenter().wrap();
      moved({ lat, lng }, map.getZoom());
    });
    const late = setTimeout(() => {
      map.remove();
      reject(new Error('the map did not open'));
    }, STYLE_MS);
    void map.once('style.load', () => {
      clearTimeout(late);
      resolve({
        stop: () => void map.remove(),
        move: ({ lat, lng }, level) => void map.jumpTo({ center: [lng, lat], zoom: level }),
      });
    });
  });
