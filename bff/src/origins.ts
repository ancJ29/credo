import { ROUTES, serverOriginSchema } from '@credo/shared';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { canonicalRequest, hex, hmac } from './photo-store';

/** The one object of the bucket that holds the addresses, one a line: the name `ops/origins.sh` writes
 * and `ops/env.yml` gives the function's role the right to read. */
export const ORIGINS_KEY = 'origins';
/** How long the list read is used before it is read again, a read that failed too. */
export const ORIGINS_FRESH_MS = 60_000;
/** The read's own bound, inside the call's budget. */
const ORIGINS_READ_MS = 1_500;
/** How long a browser may keep the answer to its question before a call. */
const PREFLIGHT_SECONDS = 7_200;
/** One word of a host name. */
const WORD = /^[a-z0-9-]+$/;
/** The first word of the app's address under a domain (`ops/env.yml`'s `AppAddress`). */
const OPERATOR_PART = 'operator.';

/** One exact address: the shared rule of an `https://` origin, and no pattern, which the rule lets by
 * and no browser ever writes. */
const isAddress = (text: string) =>
  serverOriginSchema.safeParse(text).success && !text.includes('*');

/** The function's role keys, as Lambda puts them in the environment; one absent, nothing is signed. */
export type RoleKeys = {
  accessKeyId?: string | undefined;
  secretAccessKey?: string | undefined;
  sessionToken?: string | undefined;
  region?: string | undefined;
};

const EMPTY_HASH = hex('');

/** One signed GET of the list's object (Signature Version 4, signed in the headers, the role's session
 * token one of them), or none where a key is missing. */
export function signRead(bucket: string, keys: RoleKeys, now: number) {
  const { accessKeyId, secretAccessKey, sessionToken, region } = keys;
  if (!accessKeyId || !secretAccessKey || !region) return null;
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = stamp.slice(0, 8);
  const scope = `${day}/${region}/s3/aws4_request`;
  const signed: Record<string, string> = {
    host,
    'x-amz-content-sha256': EMPTY_HASH,
    'x-amz-date': stamp,
    ...(sessionToken ? { 'x-amz-security-token': sessionToken } : {}),
  };
  const canonical = canonicalRequest({
    method: 'GET',
    path: `/${ORIGINS_KEY}`,
    query: '',
    headers: signed,
    payload: EMPTY_HASH,
  });
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, hex(canonical)].join('\n');
  const key = [day, region, 's3', 'aws4_request'].reduce(
    (held, part) => hmac(held, part),
    Buffer.from(`AWS4${secretAccessKey}`),
  );
  const names = Object.keys(signed).sort().join(';');
  const { host: _host, ...sent } = signed;
  return {
    url: `https://${host}/${ORIGINS_KEY}`,
    headers: {
      ...sent,
      authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names}, Signature=${hmac(key, toSign).toString('hex')}`,
    },
  };
}

export type ListDeps = {
  bucket: string;
  keys: RoleKeys;
  fetch: typeof fetch;
  now: () => number;
};

/** The listed addresses, read at most once in `ORIGINS_FRESH_MS`. A list that is missing or cannot be
 * read is empty, with one line in the log, so it can close a listed address and never opens one; a line
 * that is not one exact address is left out and logged. */
export function listedOrigins({ bucket, keys, fetch: send, now }: ListDeps) {
  let held: { until: number; list: Promise<ReadonlySet<string>> } | null = null;
  async function read(log: FastifyBaseLogger): Promise<ReadonlySet<string>> {
    try {
      const signed = signRead(bucket, keys, now());
      if (!signed) throw new Error('the function holds no role keys');
      const answer = await send(signed.url, {
        headers: signed.headers,
        signal: AbortSignal.timeout(ORIGINS_READ_MS),
      });
      if (!answer.ok) throw new Error(`S3 answered ${answer.status}`);
      const lines = (await answer.text())
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const ignored = lines.filter((line) => !isAddress(line));
      if (ignored.length > 0) log.warn({ ignored }, 'a line of the origins list is no address');
      return new Set(lines.filter(isAddress));
    } catch (error) {
      log.warn({ err: error }, 'the origins list was not read: the own names alone are allowed');
      return new Set();
    }
  }
  return (log: FastifyBaseLogger) => {
    const at = now();
    if (!held || at >= held.until) held = { until: at + ORIGINS_FRESH_MS, list: read(log) };
    return held.list;
  };
}

/** Whether an origin is the environment's own: the app's address, and under a domain (the app is then
 * at `operator.<domain>`) every `https://<one word>.<domain>`. */
export function ownOrigin(appOrigin: string) {
  const { hostname } = new URL(appOrigin);
  const end = hostname.startsWith(OPERATOR_PART)
    ? `.${hostname.slice(OPERATOR_PART.length)}`
    : null;
  return (origin: string) => {
    if (origin === appOrigin) return true;
    if (end === null || !isAddress(origin)) return false;
    // The host with its port, so that an address on another port is not one of them.
    const { host } = new URL(origin);
    return host.endsWith(end) && WORD.test(host.slice(0, -end.length));
  };
}

/**
 * The judge of who may call, before any route: a call that names an origin neither the environment's
 * own nor listed is a 403, and one that names none passes. `POST /api/request` alone is opened to an
 * allowed one: the browser's question is answered here, and every answer of it carries the address. No
 * cookie is allowed, since a session travels in a header.
 */
export function judgeOrigins(
  app: FastifyInstance,
  { appOrigin, listed }: { appOrigin: string; listed: ReturnType<typeof listedOrigins> },
) {
  const own = ownOrigin(appOrigin);
  app.addHook('onRequest', async (request, reply) => {
    const { origin } = request.headers;
    if (origin === undefined) return undefined;
    // The list is read only for an origin the own names do not cover, so the shops' calls read nothing.
    if (!own(origin) && !(await listed(request.log)).has(origin))
      return reply.code(403).send({ error: 'Forbidden' });
    if (request.url.split('?')[0] !== ROUTES.request) return undefined;
    reply.header('access-control-allow-origin', origin).header('vary', 'Origin');
    if (request.method !== 'OPTIONS') return undefined;
    return reply
      .code(204)
      .header('access-control-allow-methods', 'POST')
      .header('access-control-allow-headers', 'content-type')
      .header('access-control-max-age', PREFLIGHT_SECONDS)
      .send();
  });
}
