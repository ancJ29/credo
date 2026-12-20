import { BREAK_QUERIES } from '../shared/src/widths.ts';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { breakNames } from './breakNames.mjs';
import { en } from './src/i18n/en.ts';
import { vi } from './src/i18n/vi.ts';
import { landingPagesPlugin } from './landingPages.ts';
import { unsupportedPagePlugin } from './unsupportedPage.ts';

/** The least browser, Vite's own default written out so that an upgrade cannot move it. The check
 * in `index.html` tells an older browser so, and the page it shows is written from this floor. */
export const TARGET = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'];

/** The app as the local front serves it; `/api` is the front's, so the UI knows no host. The fake
 * build (`--mode fake`) is the same app with `?fake` compiled in, in a folder of its own. */
export default defineConfig(({ mode }) => ({
  plugins: [
    breakNames(BREAK_QUERIES),
    unsupportedPagePlugin(vi, en, TARGET),
    landingPagesPlugin(),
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
    // One entry of React and Mantine, past this limit already; the gallery and the spreadsheet
    // readers are split off, and any heavy page after them is.
    chunkSizeWarningLimit: 1000,
  },
}));
