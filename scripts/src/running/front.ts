import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, resolve, sep } from 'node:path';
import { SoftwareAuthenticator } from '@credo/bff/tests/authenticator';
import {
  type BodyEncoding,
  ceremonyOptionsSchema,
  isLandingHost,
  LANDING_LABELS,
  LANDING_PAGES_FILE,
  landingTarget,
  LOCAL_PASSKEY_PATH,
  TUNNEL_ROOM_BYTES,
} from '@credo/shared';
import { pageWithEncoding, pageWithLocalPasskey } from './page';

/** A logo is at most 200 KB; with the rest of a settings body nothing real nears a megabyte. A
 * sealed call adds the tunnel's room, as the BFF's limit does. */
const MAX_BODY_BYTES = 1024 * 1024 + TUNNEL_ROOM_BYTES;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/** Headers a hop sets for itself: the front's request to the BFF names its own. */
const HOP = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);

/** The header the front door adds to each call it passes to the back end. */
const DOOR_HEADER = 'x-front-door-key';

class TooLarge extends Error {}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function send(response: ServerResponse, status: number, body: string | Buffer, type?: string) {
  response.writeHead(status, type ? { 'content-type': type } : {});
  response.end(body);
}

const sendError = (response: ServerResponse, status: number, error: string) =>
  send(response, status, JSON.stringify({ error }), 'application/json');

/**
 * The local front, standing where CloudFront and the HTTP API stand: the UI's files, and `/api`
 * on to the BFF. Each `/api` call goes on as it came, any method and any body, and the BFF's answer
 * comes back with its status; the front asks for nothing and signs nothing, but for the door's key. With no BFF, as under
 * `pnpm fake`, every `/api` call is a 404. On the landing's name (`app.localhost:<port>`, the way a
 * browser reaches this machine by a name of its own) a page request is the landing's page where the
 * build holds one, and the app's own page otherwise.
 */
export function createFront({
  staticDir,
  bffUrl,
  frontDoorKey = null,
  bodyEncoding = 'off',
  localPasskey = null,
}: {
  staticDir: string;
  /** The BFF's address, or what answers it at each call (a stack whose BFF starts after its front). */
  bffUrl: string | (() => string) | null;
  /** The key the front adds to each `/api` call, as `x-front-door-key`, replacing any the caller
   * sent, as the real front door does; none under `pnpm fake`, which has no BFF to send it to. */
  frontDoorKey?: string | null;
  /** `on` writes the meta that tells the page every call goes through the tunnel into the page it
   * serves as `index.html`; `off` serves it byte for byte. */
  bodyEncoding?: BodyEncoding;
  /** `pnpm local` alone: the data set's operator's walk passkey, held here. The page carries a
   * meta naming its id, and `POST /local/passkey` answers a ceremony's options with its answer, at
   * counter 0, for the origin `origin()` gives. Never given to `pnpm stack`, a walk, ridge or
   * production, whose pages and routes are written elsewhere. */
  localPasskey?: {
    held: { id: string; privateKey: string; userHandle: string };
    origin: () => string;
  } | null;
}) {
  const root = resolve(staticDir);
  const index = resolve(root, 'index.html');
  /** The page's own bytes, with the body encoding written into them when it is on. */
  const withEncoding = (html: Buffer) => {
    if (bodyEncoding === 'off' && localPasskey === null) return html;
    const encoded = pageWithEncoding(html.toString('utf8'), bodyEncoding);
    return localPasskey === null ? encoded : pageWithLocalPasskey(encoded, localPasskey.held.id);
  };

  /** The answer to a ceremony's options, signed by the held passkey: the private key stays here. */
  async function answerPasskey(request: IncomingMessage, response: ServerResponse) {
    let options: ReturnType<typeof ceremonyOptionsSchema.safeParse>;
    try {
      options = ceremonyOptionsSchema.safeParse(JSON.parse((await readBody(request)).toString()));
    } catch {
      return sendError(response, 400, 'Bad request');
    }
    if (!options.success) return sendError(response, 400, 'Bad request');
    const { held, origin } = localPasskey!;
    const answer = new SoftwareAuthenticator(origin(), undefined, held).authenticate(options.data, {
      counter: 0,
    });
    return send(response, 200, JSON.stringify(answer), 'application/json');
  }

  async function api(request: IncomingMessage, response: ServerResponse, url: URL) {
    if (bffUrl === null) return sendError(response, 404, 'No BFF here');
    const writes = request.method !== 'GET' && request.method !== 'HEAD';
    let body: Buffer;
    try {
      body = await readBody(request);
    } catch {
      return sendError(response, 413, 'Payload too large');
    }
    const headers = Object.entries(request.headers).flatMap(([name, value]) =>
      HOP.has(name) || name === DOOR_HEADER || typeof value !== 'string'
        ? []
        : [[name, value] as [string, string]],
    );
    if (frontDoorKey !== null) headers.push([DOOR_HEADER, frontDoorKey]);
    try {
      const to = typeof bffUrl === 'function' ? bffUrl() : bffUrl;
      const answer = await fetch(`${to}${url.pathname}${url.search}`, {
        method: request.method,
        headers,
        body: writes ? new Uint8Array(body) : null,
      });
      return send(
        response,
        answer.status,
        Buffer.from(await answer.arrayBuffer()),
        answer.headers.get('content-type') ?? undefined,
      );
    } catch {
      return sendError(response, 502, 'Bad gateway');
    }
  }

  /** The slugs of the landing's pages the build wrote, from its `landing/pages.json`; none where the
   * build holds none (the first page is read by its own file, so none is no loss there). */
  async function landingSlugs(): Promise<string[]> {
    try {
      const listed: unknown = JSON.parse(await readFile(resolve(root, LANDING_PAGES_FILE), 'utf8'));
      return Array.isArray(listed) ? listed.filter((slug) => typeof slug === 'string') : [];
    } catch {
      return [];
    }
  }

  /** The file the path names inside the UI's folder; anything else is the app's own page, which
   * routes it. On the landing's name, a path the landing answers is its page's file. A page that
   * cannot be read answers 500 and leaves the front standing. */
  async function page(response: ServerResponse, pathname: string, host: string | undefined) {
    let wanted = index;
    try {
      const candidate = resolve(root, `.${decodeURIComponent(pathname)}`);
      if (candidate.startsWith(root + sep)) wanted = candidate;
    } catch {
      // a path that does not decode names no file
    }
    try {
      const target = isLandingHost(host)
        ? landingTarget(host, pathname, await landingSlugs())
        : null;
      if (target !== null) {
        const landing = await readFile(resolve(root, target)).catch(() => null);
        if (landing) return send(response, 200, landing, TYPES['.html']);
      }
      const bytes = await readFile(wanted).catch(() => null);
      if (bytes && wanted !== index) return send(response, 200, bytes, TYPES[extname(wanted)]);
      return send(response, 200, withEncoding(bytes ?? (await readFile(index))), TYPES['.html']);
    } catch {
      return sendError(response, 500, 'The page could not be read');
    }
  }

  /** The name a call is addressed by is the front's own, `localhost` or `127.0.0.1` on its port, or
   * the landing's `app.localhost` or `www.localhost` on it (the sign-up the landing leads to calls `/api` by that name):
   * a page that rebinds its own name to this machine names another Host, and neither the passkey's
   * answer nor the `/api` proxy is for it. */
  const mine = (host: string | undefined) => {
    const { port } = server.address() as AddressInfo;
    return [
      `localhost:${port}`,
      `127.0.0.1:${port}`,
      ...LANDING_LABELS.map((label) => `${label}.localhost:${port}`),
    ].includes(host as string);
  };

  const server = createServer((request, response) => {
    let url: URL;
    try {
      url = new URL(request.url as string, 'http://front');
    } catch {
      // a request line that names no path, such as `GET // HTTP/1.1`
      return sendError(response, 400, 'Bad request');
    }
    const passkey =
      localPasskey !== null && request.method === 'POST' && url.pathname === LOCAL_PASSKEY_PATH;
    const proxied = url.pathname.startsWith('/api/');
    if ((passkey || proxied) && !mine(request.headers.host)) {
      return sendError(response, 403, 'Forbidden');
    }
    if (passkey) {
      void answerPasskey(request, response);
      return;
    }
    void (proxied
      ? api(request, response, url)
      : page(response, url.pathname, request.headers.host));
  });
  return server;
}
