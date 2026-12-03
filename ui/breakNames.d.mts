// Types breakNames.mjs (plain JS, loaded by the Vite configs and visual/run.mjs) for tsc, since ui has no allowJs.
// knip sees no import of this file by name, so knip.json lists it under the ui workspace ignore.
import type { Plugin } from 'vite';

export function breakNames(
  queries: Record<string, string> | (() => Promise<Record<string, string>>),
): Plugin;
