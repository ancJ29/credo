import { randomBytes, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import {
  type BodyEncoding,
  FRONT_DOOR_HEADER,
  PLAIN_KEY_HEADER,
  PLAIN_ROUTES,
  ROUTES,
  scramble,
  TUNNEL_ROOM_BYTES,
  TUNNEL_TYPE,
  tunnelRequestSchema,
  type TunnelAnswer,
  unscrambleJson,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { constantTimeEqual } from '../calling/constant-time';
import { HttpError } from '../errors';
import { guarded, open } from '../guard';

/** The header the tunnel puts on the call it makes inside, and the gate looks for. */
const MARK_HEADER = 'x-tunnel-mark';
/** Fastify's own bound on a body, which a plain call meets; the tunnel's adds the envelope's room,
 * so a call that fits plain fits tunnelled. */
const PLAIN_LIMIT = 1_048_576;
const TUNNEL_LIMIT = PLAIN_LIMIT + TUNNEL_ROOM_BYTES;
/** An answer longer than this is gzipped before the seal, so a big list crosses at about a quarter of its
 * size. A 401 is always shorter, so a page loaded before answers were gzipped still reads it and shows the
 * sign-in. */
const GZIP_OVER_BYTES = 1_024;
const gzipped = promisify(gzip);

/** What the page reads of an answer is its status, type and text, so only JSON and text is carried:
 * bytes would come back mangled, and a route the page must read as bytes is a plain route. */
const isCarried = (type: string) =>
  /^(text\/|application\/(json|[\w.+-]+\+json)\s*(;|$))/i.test(type);

const isPlain = (method: string, url: string | undefined) =>
  PLAIN_ROUTES.some((route) => route.method === method && route.url === url);

/** An answer sealed: its JSON text, gzipped first where it is long, since sealed bytes do not shrink. */
async function sealAnswer(answer: TunnelAnswer) {
  const text = Buffer.from(JSON.stringify(answer));
  const body = text.length > GZIP_OVER_BYTES ? await gzipped(text) : text;
  return Buffer.from(await scramble(body, randomBytes(16)));
}

/** What the tunnel is to the rest of the app: the gate that refuses a plain call to an `on` back end
 * (a 406), and the mark the tunnel's own inner call carries, which the gate lets through. */
export type Tunnel = { gate: (request: FastifyRequest) => void; mark: Buffer };

/**
 * The tunnel's gate, made once by the app. An `on` BFF refuses every other plain `/api/` call with a
 * 406, the plain list, the tunnel's own inner call and a call that carries the environment's plain key
 * (`x-plain-key`) apart. The key opens this gate and nothing else: the sign-in, the rights and the
 * door are checked as they are for any call, and no key held means no call is let through.
 */
export function makeTunnel({
  bodyEncoding,
  plainKey,
}: {
  bodyEncoding: BodyEncoding;
  plainKey?: string | undefined;
}): Tunnel {
  /** Minted for this process: only a call the tunnel made inside carries it. */
  const mark = Buffer.from(randomUUID());
  const held = plainKey === undefined ? null : Buffer.from(plainKey);

  // A route no `/api` call reaches (an unknown path, a 404) has no pattern and passes: it leaks nothing.
  const gate = (request: FastifyRequest) => {
    const url = request.routeOptions.url;
    if (bodyEncoding === 'off' || url === undefined) return;
    if (url === ROUTES.request || isPlain(request.method, url)) return;
    const sent = request.headers[MARK_HEADER];
    if (typeof sent === 'string' && constantTimeEqual(Buffer.from(sent), mark)) return;
    const key = request.headers[PLAIN_KEY_HEADER];
    if (held !== null && typeof key === 'string' && constantTimeEqual(Buffer.from(key), held))
      return;
    throw new HttpError(406, 'Not acceptable');
  };
  return { gate, mark };
}

/**
 * `POST /api/request`: the one call a page makes when the encoding is on. The sealed body holds
 * the call (its method, its path, the three call headers, the page's forms header and its JSON); the tunnel makes it inside
 * this app, so every hook runs (the door, the tenant, the audit) and the log names the real method
 * and path, and answers its status, type and text sealed. It answers whatever the setting, so a
 * tunnelled call to an `off` BFF works too.
 */
export function registerTunnelRoutes(app: FastifyInstance, { mark }: Pick<Tunnel, 'mark'>) {
  // The sealed body is bytes: any route reads it as a Buffer, which no route's schema takes, so
  // a plain call of that type is a 400 there as a body of the wrong shape is.
  app.addContentTypeParser(
    TUNNEL_TYPE,
    { parseAs: 'buffer', bodyLimit: TUNNEL_LIMIT },
    (_request, body, done) => done(null, body),
  );
  app.post(
    ROUTES.request,
    {
      ...guarded(
        open('the call inside goes through every step of its own route, the guard included'),
        {
          exempt: 'the call inside declares its own entry; the tunnel changes nothing',
        },
      ),
      bodyLimit: TUNNEL_LIMIT,
    },
    async (request, reply) => {
      // A body that is not bytes (another type, or none) is as unopenable as bytes that do not open.
      const opened = Buffer.isBuffer(request.body) ? await unscrambleJson(request.body) : undefined;
      const call = tunnelRequestSchema.safeParse(opened);
      if (!call.success) throw new HttpError(400, 'Bad request');
      const { method, path, headers, body } = call.data;
      // What the door and the audit read of the outer call goes inside with it: the door's key, and
      // the browser's name, which names a passkey's device.
      const carried = Object.fromEntries(
        [FRONT_DOOR_HEADER, 'user-agent'].flatMap((name) => {
          const value = request.headers[name];
          return typeof value === 'string' ? [[name, value]] : [];
        }),
      );
      const inner = await app.inject({
        method,
        url: path,
        headers: {
          ...headers,
          ...carried,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          [MARK_HEADER]: mark.toString(),
        },
        ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
      });
      const type =
        inner.headers['content-type'] === undefined ? null : String(inner.headers['content-type']);
      const answer: TunnelAnswer =
        type === null || isCarried(type)
          ? { status: inner.statusCode, type, text: inner.payload }
          : {
              status: 500,
              type: 'application/json; charset=utf-8',
              text: JSON.stringify({ error: `The tunnel does not carry ${type}` }),
            };
      return reply
        .code(200)
        .type(TUNNEL_TYPE)
        .header('cache-control', 'no-store')
        .send(await sealAnswer(answer));
    },
  );
}
