import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { BREAK_QUERIES } from '../../shared/src/widths';
import { breakNames } from '../../ui/breakNames.mjs';

// Every `react` import but react-compat.js's own goes through react-compat.js, so the library also
// runs on React 18 (a Claude Design canvas); react-compat.js alone imports the real, external React.
const reactCompat = fileURLToPath(new URL('./react-compat.js', import.meta.url));
const alwaysExternal = ['react-dom', 'react/jsx-runtime', 'react-dom/client'];

const reactThroughCompat: Plugin = {
  name: 'credo-react-compat',
  enforce: 'pre',
  resolveId(source, importer) {
    return source === 'react' && importer !== reactCompat ? reactCompat : null;
  },
};

export default defineConfig({
  // The break plugin first, as the app's own configs have it: it turns each `@media (--phone)` into its query, which a browser never matches as written.
  plugins: [breakNames(BREAK_QUERIES), reactThroughCompat, react()],
  resolve: {
    alias: [
      { find: /^use-sync-external-store\/shim(\/.*)?$/, replacement: new URL('./react-sync-store.js', import.meta.url).pathname },
    ],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    lib: { entry: 'entry.ts', formats: ['es'], fileName: () => 'index.es.js', cssFileName: 'style' },
    rollupOptions: {
      external: (source, importer) =>
        source === 'react' ? importer === reactCompat : alwaysExternal.includes(source),
    },
  },
});
