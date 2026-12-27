import { findPlace } from './findPlace';
import type { Maps } from './page';

/** This device's map: the lookup of an address, and the drawing, whose library is fetched at the first map opened. */
export const deviceMaps: Maps = {
  find: findPlace,
  draw: async (...what) => (await import('./mapDraw')).draw(...what),
};
