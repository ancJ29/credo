import { BREAK_QUERIES } from '../shared/src/widths.ts';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { breakNames } from './breakNames.mjs';
import { builtAtPlugin } from './builtAt.ts';
import { en } from './src/i18n/en.ts';
import { vi } from './src/i18n/vi.ts';
import { landingPagesPlugin } from './landingPages.ts';
import { unsupportedPagePlugin } from './unsupportedPage.ts';

/** The least browser, Vite's own default written out so that an upgrade cannot move it. The check
 * in `index.html` tells an older browser so, and the page it shows is written from this floor. */
export const TARGET = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'];

/** The libraries, each in a chunk of its own: the group's name and the packages it holds. The dates
 * stay apart from Mantine's core, so a page that has no date field never fetches them. */
const LIBRARY_CHUNKS: [string, RegExp][] = [
  ['react', /node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  ['router', /node_modules[\\/]react-router[\\/]/],
  ['mantine-dates', /node_modules[\\/](@mantine[\\/]dates|dayjs)[\\/]/],
  ['mantine', /node_modules[\\/]@mantine[\\/](core|hooks)[\\/]/],
  ['icons', /node_modules[\\/]@tabler[\\/]icons-react[\\/]/],
  ['i18n', /node_modules[\\/](i18next|react-i18next)[\\/]/],
];

/** The app as the local front serves it; `/api` is the front's, so the UI knows no host. The fake
 * build (`--mode fake`) is the same app with `?fake` compiled in, in a folder of its own. */
export default defineConfig(({ mode }) => ({
  plugins: [
    breakNames(BREAK_QUERIES),
    unsupportedPagePlugin(vi, en, TARGET),
    landingPagesPlugin(),
    builtAtPlugin(),
    react(),
  ],
  // The commit the build was made from (`ops/app.sh` gives it), `dev` for any other build: the
  // Services status page shows it and compares it with the BFF's and c-storage's.
  define: {
    'import.meta.env.VITE_CREDO_BUILD': JSON.stringify(process.env['CREDO_BUILD'] ?? 'dev'),
    // The addresses of the walks page and the docs site, which the console links to (`ci.yml`'s build
    // step gives them from the environment's secrets); empty where not given: no link is drawn.
    'import.meta.env.VITE_CREDO_WALKS_URL': JSON.stringify(process.env['CREDO_WALKS_URL'] ?? ''),
    'import.meta.env.VITE_CREDO_DOCS_URL': JSON.stringify(process.env['CREDO_DOCS_URL'] ?? ''),
  },
  build: {
    target: TARGET,
    outDir: mode === 'fake' ? 'dist/fake' : 'dist/app',
    // The libraries are chunks of their own, so a release that changes only credo's code leaves their
    // file names and a browser keeps them (Rolldown's `codeSplitting`, Vite 8's option). The
    // operator's console, Cài đặt, the imports and the gallery are split off by `lazy` at their
    // routes, and the map's library (`mapDraw`, the largest, about 1,085 kB) is fetched only as a map
    // is opened, so no chunk passes this limit.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: LIBRARY_CHUNKS.map(([name, test]) => ({ name, test, priority: 10 })),
        },
      },
    },
  },
}));
