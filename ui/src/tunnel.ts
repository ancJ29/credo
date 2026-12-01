import {
  AUTH_HEADER,
  BODY_ENCODING_META,
  type BodyEncoding,
  CLIENT_HEADER,
  DEVICE_HEADER,
  ROUTES,
  scrambleJson,
  TUNNEL_TYPE,
  tunnelAnswerSchema,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';

/** The body encoding the page was served with: `on` where `index.html` carries the meta saying so,
 * and `off` everywhere else (the fake, the walks page, every test). */
export function encodingOf(page: Pick<Document, 'querySelector'>): BodyEncoding {
  const meta = page.querySelector(`meta[name="${BODY_ENCODING_META}"]`);
  return meta?.getAttribute('content') === 'on' ? 'on' : 'off';
}

/** The call headers a tunnelled call may carry, which the BFF refuses any other than. */
const CALL_HEADERS = [DEVICE_HEADER, CLIENT_HEADER, AUTH_HEADER] as const;

/** The status codes whose reply a `Response` is built with no body. */
const NO_BODY = new Set([204, 205, 304]);

/** The path and query of a call to the BFF (`/api/…`) on the page's own origin, or null for a call
 * to anywhere else, which is none of the tunnel's. */
function apiPathOf(input: Parameters<typeof fetch>[0], origin: string) {
  const text = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  try {
    const url = new URL(text, origin);
    return url.origin === origin && url.pathname.startsWith('/api/')
      ? url.pathname + url.search
      : null;
  } catch {
    return null;
  }
}

/**
 * A `fetch` that sends each call to `/api/` on the page's own origin as the one sealed `POST` the
 * tunnel takes, and hands back a plain `Response` built from the opened answer, so every status check
 * and `json()` after it stays as it is. A call elsewhere (the photo's own `PUT` to its store, which
 * is not the BFF's) passes untouched. A call that gets no answer fails as it does plain; an outer
 * answer that is not the tunnel's (the door's 403, a 400, a gateway's 5xx) is returned as it came.
 *
 * `mode` is the one the page was served with. In `off` a call goes plain, and a 406 on it (the
 * setting was switched on after the page was served) sends that call again sealed and every later
 * call sealed: the tunnel answers whatever the setting, so the page heals without a reload. No call
 * to `/api/` ever leaves plain by accident: a `Request`, or a body that is not JSON text, is refused
 * with a `TypeError` naming the path, since neither can be sealed.
 */
export function tunnelFetch(inner: typeof fetch, mode: BodyEncoding, origin: string): typeof fetch {
  let sealing = mode === 'on';
  return async (input, init = {}) => {
    const path = apiPathOf(input, origin);
    if (path === null) return inner(input, init);
    const body = init.body ?? undefined;
    if (input instanceof Request) throw new TypeError(`${path}: a Request cannot be sealed`);
    let json: unknown;
    if (body !== undefined) {
      const refused = new TypeError(`${path}: a body that is not JSON text cannot be sealed`);
      if (typeof body !== 'string') throw refused;
      try {
        json = JSON.parse(body);
      } catch {
        throw refused;
      }
    }
    if (!sealing) {
      const plain = await inner(input, init);
      if (plain.status !== 406) return plain;
      sealing = true;
    }
    const headers = new Headers(init.headers);
    const call: TunnelRequest = {
      method: (init.method ?? 'GET').toUpperCase() as TunnelRequest['method'],
      path,
      headers: Object.fromEntries(
        CALL_HEADERS.flatMap((name) => {
          const value = headers.get(name);
          return value === null ? [] : [[name, value]];
        }),
      ),
      ...(json === undefined ? {} : { body: json }),
    };
    const sealed = await scrambleJson(call, crypto.getRandomValues(new Uint8Array(16)));
    const outer = await inner(ROUTES.request, {
      method: 'POST',
      headers: { 'content-type': TUNNEL_TYPE },
      body: sealed,
      ...(init.signal ? { signal: init.signal } : {}),
    });
    if (outer.status !== 200) return outer;
    const answer = tunnelAnswerSchema.safeParse(
      await unscrambleJson(new Uint8Array(await outer.arrayBuffer())),
    );
    // An answer that does not open is no answer: the call fails as one that never arrived does.
    if (!answer.success) throw new TypeError('the answer did not open');
    const { status, type, text } = answer.data;
    return new Response(NO_BODY.has(status) ? null : text, {
      status,
      ...(type === null ? {} : { headers: { 'content-type': type } }),
    });
  };
}
