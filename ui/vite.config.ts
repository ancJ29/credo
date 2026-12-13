import { BREAK_QUERIES } from '../shared/src/widths.ts';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { breakNames } from './breakNames.mjs';

/** The app as the local front serves it; `/api` is the front's, so the UI knows no host. The fake
 * build (`--mode fake`) is the same app with `?fake` compiled in, in a folder of its own. */
export default defineConfig(({ mode }) => ({
  plugins: [breakNames(BREAK_QUERIES), react()],
  // The commit the build was made from (`ops/app.sh` gives it), `dev` for any other build: the
  // Services status page shows it and compares it with the BFF's and c-storage's.
  define: {
    'import.meta.env.VITE_CREDO_BUILD': JSON.stringify(process.env['CREDO_BUILD'] ?? 'dev'),
  },
  build: {
    // The least browser, Vite's own default written out so that an upgrade cannot move it. The check
    // in `index.html`, which tells an older browser so, is the same floor: the two move together.
    target: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
    outDir: mode === 'fake' ? 'dist/fake' : 'dist/app',
    // One entry of React and Mantine, past this limit already; the gallery and the spreadsheet
    // readers are split off, and any heavy page after them is.
    chunkSizeWarningLimit: 1000,
  },
}));
