/** A build as the screens show it: a commit's first seven characters (`dev` where none is stamped). The comparison reads the full values. */
export const shortBuild = (build: string) => build.slice(0, 7);

/** The `<meta>` of `index.html` that says when the build was made (`builtAt.ts` writes it). It is in
 * the page and never in a script, so the scripts' file names do not move with the clock. */
export const BUILT_AT_META = 'credo-built-at';

/** When the page's build was made, or null: a page that says none, or a time that does not read. */
export function builtAtOf(page: Pick<Document, 'querySelector'>) {
  const meta = page.querySelector(`meta[name="${BUILT_AT_META}"]`);
  const time = Date.parse(meta?.getAttribute('content') ?? '');
  return Number.isNaN(time) ? null : time;
}
