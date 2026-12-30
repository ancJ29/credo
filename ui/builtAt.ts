import type { Plugin } from 'vite';
import { BUILT_AT_META } from './src/build.ts';

/**
 * Writes the moment of the build into `index.html`, anew at each rebuild of a watched build. A build
 * stamped with a commit (`CREDO_BUILD`) carries it. `CREDO_BUILD_TIME` says otherwise: `on` for the
 * local copy, which has no stamp, and `off` for a walk's build, so that no picture holds a clock.
 */
export function builtAtPlugin(
  env: Record<string, string | undefined> = process.env,
): Plugin | false {
  const wanted = env['CREDO_BUILD_TIME'] ?? (env['CREDO_BUILD'] === undefined ? 'off' : 'on');
  return (
    wanted === 'on' && {
      name: 'credo-built-at',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { name: BUILT_AT_META, content: new Date().toISOString() },
          injectTo: 'head',
        },
      ],
    }
  );
}
