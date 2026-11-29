import { BODY_ENCODING_META, type BodyEncoding, LOCAL_PASSKEY_META } from '@credo/shared';

/**
 * The page as it is served for a body encoding. `off` is the page byte for byte. `on` adds the meta
 * `main.tsx` reads before its first call, as the first thing in `<head>`; a page with no `<head>`
 * is refused rather than served without it, since a production page that quietly went plain would
 * be refused by the back end at its first call. One writer for the front and for `ops/app.sh`.
 */
export function pageWithEncoding(html: string, mode: BodyEncoding) {
  if (mode === 'off') return html;
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) throw new Error('the page has no <head> to carry the body encoding');
  const end = head.index + head[0].length;
  return `${html.slice(0, end)}<meta name="${BODY_ENCODING_META}" content="on">${html.slice(end)}`;
}

/**
 * The page as `pnpm local`'s front serves it: the meta naming the local passkey's credential id,
 * first in `<head>`. A page with no `<head>` is refused, as `pageWithEncoding` refuses it. A
 * function of its own: the deploy's writer (`ops/app.sh`, through `pageWithEncoding`) never calls it.
 */
export function pageWithLocalPasskey(html: string, id: string) {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) throw new Error('the page has no <head> to carry the local passkey');
  const end = head.index + head[0].length;
  return `${html.slice(0, end)}<meta name="${LOCAL_PASSKEY_META}" content="${id}">${html.slice(end)}`;
}
