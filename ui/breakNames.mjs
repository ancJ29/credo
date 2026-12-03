// The named media queries of the stylesheets: `@media (--phone)` is written for the break and
// this plugin swaps the name for the query `BREAK_QUERIES` (`@credo/shared`, `widths.ts`) holds,
// before Vite reads the sheet. A plain module, so the report's `run.mjs` loads it as the Vite
// configs do. `queries` is the record, or a function answering it (the report loads it through its own server).

/** @param {Record<string, string> | (() => Promise<Record<string, string>>)} queries */
export function breakNames(queries) {
  return {
    name: 'credo-break-names',
    enforce: 'pre',
    async transform(code, id) {
      if (!/\.css(\?|$)/.test(id) || !code.includes('@media')) return null;
      const named = typeof queries === 'function' ? await queries() : queries;
      return code.replace(/@media[^{]*/g, (prelude) =>
        prelude.replace(/\(--([\w-]+)\)/g, (_name, key) => {
          const query = named[key];
          if (query === undefined) throw new Error(`${id}: no break named "${key}"`);
          return query;
        }),
      );
    },
  };
}
