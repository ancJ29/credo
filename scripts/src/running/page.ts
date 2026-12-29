import {
  BODY_ENCODING_META,
  type BodyEncoding,
  DOCS_META,
  LOCAL_PASSKEY_META,
  SERVER_META,
  serverOriginSchema,
  WALKS_META,
} from '@credo/shared';

/** The page with one meta first in `<head>`. A page with no `<head>` is refused rather than served
 * without it. */
function withMeta(html: string, name: string, content: string, what: string) {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) throw new Error(`the page has no <head> to carry the ${what}`);
  const end = head.index + head[0].length;
  return `${html.slice(0, end)}<meta name="${name}" content="${content}">${html.slice(end)}`;
}

/**
 * The page as it is served for a body encoding. `off` is the page byte for byte. `on` adds the meta
 * `main.tsx` reads before its first call, as the first thing in `<head>`; a page with no `<head>`
 * is refused rather than served without it, since a production page that quietly went plain would
 * be refused by the back end at its first call. One writer for the front and for `ops/app.sh`.
 */
export function pageWithEncoding(html: string, mode: BodyEncoding) {
  return mode === 'off' ? html : withMeta(html, BODY_ENCODING_META, 'on', 'body encoding');
}

/** The page told of the server it calls (`SERVER_META`); none leaves it as it is. A value that is no
 * `https://` origin is refused. */
export function pageWithServer(html: string, server: string | null) {
  if (server === null) return html;
  if (!serverOriginSchema.safeParse(server).success)
    throw new Error('the server is no https:// origin');
  return withMeta(html, SERVER_META, server, "server's address");
}

/** The page told of the console's two links; one not given (absent or empty) adds nothing, and one
 * that is no `https://` address is refused. */
export function pageWithLinks(html: string, links: { walks?: string; docs?: string }) {
  return (
    [
      [WALKS_META, links.walks],
      [DOCS_META, links.docs],
    ] as const
  ).reduce((page, [name, address]) => {
    if (!address) return page;
    if (!address.startsWith('https://') || !URL.canParse(address))
      throw new Error(`${name}: not an https:// address`);
    return withMeta(page, name, new URL(address).href.replaceAll('&', '&amp;'), 'link');
  }, html);
}

/**
 * The page as `pnpm local`'s front serves it: the meta naming the local passkey's credential id,
 * first in `<head>`. A page with no `<head>` is refused, as `pageWithEncoding` refuses it. A
 * function of its own: the deploy's writer (`ops/app.sh`, through `pageWithEncoding`) never calls it.
 */
export function pageWithLocalPasskey(html: string, id: string) {
  return withMeta(html, LOCAL_PASSKEY_META, id, 'local passkey');
}
