// `pnpm report`. The screens are the app's own components, with CSS modules and TSX, which Node
// cannot import alone: a Vite server loads `src/capture.ts`, as the tests' own runner loads it.
import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { breakNames } from '@credo/ui/break-names';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

// The break names of the stylesheets come from `@credo/shared`, loaded through this server.
let server;
const queries = async () => (await server.ssrLoadModule('@credo/shared')).BREAK_QUERIES;
server = await createServer({
  root,
  configFile: false,
  plugins: [breakNames(queries), (await import('@vitejs/plugin-react')).default()],
  logLevel: 'warn',
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { report } = await server.ssrLoadModule('/src/capture.ts');
  await report(process.cwd(), console.log);
} finally {
  await server.close();
}
