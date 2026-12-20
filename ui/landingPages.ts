import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type Plugin } from 'vite';
import { fontFilesOf } from './src/landing/fonts.ts';
import type { landingFiles } from './src/landing/build.ts';
import type { FontFace } from './src/landing/style.ts';

/** The weights of the app's own typeface the landing uses. */
const WEIGHTS = [400, 600];

/**
 * The build step that writes the landing's pages beside the app: the typeface's files go out as
 * hashed assets, as every other file, and each page names them. Wiring only; `src/landing/build.ts`
 * makes the pages. Applied at `build` alone: the dev server and the tests have no landing.
 *
 * The pages' code imports the workspace's `@credo/shared`, which a config file's own loader leaves
 * to Node (it cannot read the package's source), so a server of Vite's own loads it as the app's
 * build does, once, and is closed before the step ends.
 */
export function landingPagesPlugin(): Plugin {
  return {
    name: 'credo-landing-pages',
    apply: 'build',
    async generateBundle() {
      const root = dirname(
        createRequire(import.meta.url).resolve('@fontsource/be-vietnam-pro/400.css'),
      );
      const faces: FontFace[] = WEIGHTS.flatMap((weight) =>
        fontFilesOf(readFileSync(join(root, `${weight}.css`), 'utf8'), weight).map((font) => {
          const ref = this.emitFile({
            type: 'asset',
            name: font.file,
            source: readFileSync(join(root, 'files', font.file)),
          });
          return { ...font, url: `/${this.getFileName(ref)}` };
        }),
      );
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL('.', import.meta.url)),
        logLevel: 'error',
        appType: 'custom',
        server: { middlewareMode: true, hmr: false, watch: null, ws: false },
      });
      try {
        const built = (await server.ssrLoadModule('/src/landing/build.ts')) as {
          landingFiles: typeof landingFiles;
        };
        for (const [fileName, source] of Object.entries(built.landingFiles(faces))) {
          this.emitFile({ type: 'asset', fileName, source });
        }
      } finally {
        await server.close();
      }
    },
  };
}
