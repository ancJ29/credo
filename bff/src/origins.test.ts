import { randomBytes } from 'node:crypto';
import { openAnswer, ROUTES, scrambleJson, TUNNEL_TYPE } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { freshTenant, type RunningCStorage, startCStorage } from '../tests/c-storage';
import { CODE, seedTenant } from '../tests/tenant';
import { createLambdaHandler } from './lambda';
import { ORIGINS_FRESH_MS, ORIGINS_KEY, ownOrigin, signRead } from './origins';
import { buildBff } from './server';
import { readLambdaEnv } from './env';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(() => cs.stop());

const DOOR = 'door-key';
const OWN = 'https://operator.shop.example';
const REVIEW = 'https://review--site.netlify.app';
const OTHER = 'https://evil.netlify.app';
const KEYS = {
  AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE',
  AWS_SECRET_ACCESS_KEY: 'secret',
  AWS_SESSION_TOKEN: 'token',
  AWS_REGION: 'ap-southeast-7',
};

/** The back end with a list in a stand-in bucket: `file` is what the next read answers, `reads` the
 * reads it made, `lines` its log. */
async function setUp(extra: Record<string, string> = { ORIGINS_BUCKET: 'list', ...KEYS }) {
  const tenant = await freshTenant(cs);
  await seedTenant(tenant.client, CODE);
  const bucket = { file: (): Response | Promise<Response> => new Response(`${REVIEW}\n`) };
  const reads: { url: string; headers: Record<string, string> }[] = [];
  const lines: string[] = [];
  let clock = Date.parse('2026-12-29T03:00:00Z');
  const config = readLambdaEnv({
    C_STORAGE_URL: cs.baseUrl,
    INTERNAL_ACCESS_KEY: cs.internalAccessKey,
    SERVICE_CODE: tenant.serviceCode,
    SERVICE_ACCESS_KEY: tenant.accessKey,
    APP_ORIGIN: OWN,
    FRONT_DOOR_KEYS: DOOR,
    BODY_ENCODING: 'on',
    ENV_NAME: 'local',
    ...extra,
  });
  const app = buildBff(config, {
    now: () => clock,
    logger: { level: 'warn', stream: { write: (line) => void lines.push(line) } },
    deadline: {
      fetch: async (input, init) => {
        const url = input as string;
        if (!url.includes('.amazonaws.com')) return fetch(input, init);
        reads.push({ url, headers: init?.headers as Record<string, string> });
        return bucket.file();
      },
    },
  });
  await app.ready();
  const call = (
    method: 'GET' | 'POST' | 'OPTIONS',
    url: string,
    headers: Record<string, string> = {},
    payload?: Buffer,
  ) =>
    app.inject({
      method,
      url,
      headers: { 'x-front-door-key': DOOR, ...headers },
      ...(payload ? { payload } : {}),
    });
  /** The sealed call a page sends, asking for the company's settings. */
  const send = async (headers: Record<string, string>) => {
    const sealed = await scrambleJson(
      { method: 'GET', path: '/api/config', headers: { 'x-client-code': CODE } },
      randomBytes(16),
    );
    return call(
      'POST',
      ROUTES.request,
      { 'content-type': TUNNEL_TYPE, ...headers },
      Buffer.from(sealed),
    );
  };
  return {
    call,
    send,
    bucket,
    reads,
    lines,
    later: (ms: number) => void (clock += ms),
    close: () => app.close(),
  };
}

const allow = (reply: { headers: Record<string, unknown> }) =>
  reply.headers['access-control-allow-origin'];

describe('who may call the back end', () => {
  it('opens the sealed call to a listed address and to the own names, and answers the browser’s question', async () => {
    const { call, send, reads, close } = await setUp();
    for (const origin of [REVIEW, OWN, 'https://acme.shop.example']) {
      const asked = await call('OPTIONS', ROUTES.request, { origin });
      expect(asked.statusCode).toBe(204);
      expect(asked.headers).toMatchObject({
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '7200',
        vary: 'Origin',
      });
      expect(asked.headers['access-control-allow-credentials']).toBeUndefined();
      const answered = await send({ origin });
      expect(answered.statusCode).toBe(200);
      // The call inside reached its route: this company holds no settings record, its own 404.
      expect((await openAnswer(answered.rawPayload))?.status).toBe(404);
      expect(allow(answered)).toBe(origin);
      expect(answered.headers.vary).toBe('Origin');
    }
    expect(reads).toHaveLength(1);
    expect(reads[0]?.url).toBe(`https://list.s3.ap-southeast-7.amazonaws.com/${ORIGINS_KEY}`);
    expect(reads[0]?.headers['x-amz-security-token']).toBe('token');
    await close();
  });

  it('refuses an address neither own nor listed before any route, and opens no other route', async () => {
    const { call, send, close } = await setUp();
    for (const reply of [
      await send({ origin: OTHER }),
      await call('OPTIONS', ROUTES.request, { origin: OTHER }),
      await call('GET', '/api/config', { origin: 'null', 'x-client-code': CODE }),
      await call('GET', '/api/config', {
        origin: 'http://acme.shop.example',
        'x-client-code': CODE,
      }),
    ]) {
      expect(reply.statusCode).toBe(403);
      expect(allow(reply)).toBeUndefined();
    }
    const config = await call('GET', '/api/config', { origin: REVIEW, 'x-client-code': CODE });
    // Past the judge to the route's own gate (a plain call of an `on` back end), and not opened.
    expect(config.statusCode).toBe(406);
    expect(allow(config)).toBeUndefined();
    expect((await call('OPTIONS', '/api/config', { origin: REVIEW })).statusCode).toBe(404);
    await close();
  });

  it('gives a refusal and an error of the sealed call the address too', async () => {
    const { call, close } = await setUp();
    const bad = await call(
      'POST',
      `${ROUTES.request}?x=1`,
      { origin: REVIEW, 'content-type': TUNNEL_TYPE },
      Buffer.from('no seal'),
    );
    expect(bad.statusCode).toBe(400);
    expect(allow(bad)).toBe(REVIEW);
    const large = await call(
      'POST',
      ROUTES.request,
      { origin: REVIEW, 'content-type': TUNNEL_TYPE },
      Buffer.alloc(2_000_000),
    );
    expect(large.statusCode).toBe(413);
    expect(allow(large)).toBe(REVIEW);
    await close();
  });

  it('judges nothing that names no address, and leaves the door first', async () => {
    const { call, send, reads, close } = await setUp();
    const answered = await send({});
    expect(answered.statusCode).toBe(200);
    expect(allow(answered)).toBeUndefined();
    expect((await call('OPTIONS', ROUTES.request)).statusCode).toBe(404);
    const doorless = await call('OPTIONS', ROUTES.request, {
      origin: REVIEW,
      'x-front-door-key': 'no',
    });
    expect(doorless.statusCode).toBe(403);
    expect(reads).toHaveLength(0);
    await close();
  });

  it('reads the list again after a minute, so an address taken off is refused', async () => {
    const { send, bucket, reads, later, close } = await setUp();
    expect((await send({ origin: REVIEW })).statusCode).toBe(200);
    bucket.file = () => new Response('');
    later(ORIGINS_FRESH_MS - 1);
    expect((await send({ origin: REVIEW })).statusCode).toBe(200);
    later(1);
    expect((await send({ origin: REVIEW })).statusCode).toBe(403);
    expect(reads).toHaveLength(2);
    await close();
  });

  it('allows the own names alone where the list cannot be read, with one line a read', async () => {
    const { send, bucket, lines, later, close } = await setUp();
    for (const file of [
      () => new Response('<Error>AccessDenied</Error>', { status: 403 }),
      () => Promise.reject(new Error('no route')),
    ]) {
      bucket.file = file;
      lines.length = 0;
      later(ORIGINS_FRESH_MS);
      expect((await send({ origin: REVIEW })).statusCode).toBe(403);
      expect((await send({ origin: REVIEW })).statusCode).toBe(403);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('the origins list was not read');
      expect((await send({ origin: OWN })).statusCode).toBe(200);
    }
    await close();
  });

  it('leaves out and logs a line that is not one exact https address', async () => {
    const { send, bucket, lines, close } = await setUp();
    bucket.file = () =>
      new Response(
        `*\r\nhttps://*.netlify.app\r\nhttp://plain.example\r\n${OTHER}/path\r\n\r\n  ${REVIEW}  \r\n`,
      );
    expect((await send({ origin: REVIEW })).statusCode).toBe(200);
    expect((await send({ origin: OTHER })).statusCode).toBe(403);
    expect((await send({ origin: 'http://plain.example' })).statusCode).toBe(403);
    expect(lines.join('')).toContain('https://*.netlify.app');
    await close();
  });

  it('reads nothing without the role’s keys, and allows the own names alone', async () => {
    const { send, reads, lines, close } = await setUp({ ORIGINS_BUCKET: 'list' });
    expect((await send({ origin: REVIEW })).statusCode).toBe(403);
    expect((await send({ origin: OWN })).statusCode).toBe(200);
    expect(reads).toHaveLength(0);
    expect(lines.join('')).toContain('holds no role keys');
    await close();
  });

  it('judges nothing where no list is configured, as before', async () => {
    const { call, send, reads, close } = await setUp(KEYS);
    const answered = await send({ origin: OTHER });
    expect(answered.statusCode).toBe(200);
    expect(allow(answered)).toBeUndefined();
    expect(answered.headers.vary).toBeUndefined();
    expect((await call('OPTIONS', ROUTES.request, { origin: OTHER })).statusCode).toBe(404);
    expect(reads).toHaveLength(0);
    await close();
  });

  it('counts an address without a domain as the only own one', () => {
    const own = ownOrigin('https://d111.cloudfront.net');
    expect(own('https://d111.cloudfront.net')).toBe(true);
    expect(own('https://d222.cloudfront.net')).toBe(false);
    const named = ownOrigin(OWN);
    expect(named('https://a.b.shop.example')).toBe(false);
    expect(named('https://shop.example')).toBe(false);
    expect(named('https://acme.shop.example:444')).toBe(false);
  });

  it('signs no session token where there is none', () => {
    const signed = signRead(
      'list',
      { accessKeyId: 'a', secretAccessKey: 'b', region: 'ap-southeast-7' },
      0,
    );
    expect(signed?.headers).not.toHaveProperty('x-amz-security-token');
    expect(signed?.headers.authorization).toContain(
      'SignedHeaders=host;x-amz-content-sha256;x-amz-date,',
    );
  });

  it('is what the Lambda entry runs', async () => {
    const handler = createLambdaHandler(
      {
        C_STORAGE_URL: cs.baseUrl,
        INTERNAL_ACCESS_KEY: cs.internalAccessKey,
        SERVICE_CODE: 'bff',
        SERVICE_ACCESS_KEY: 'key',
        APP_ORIGIN: OWN,
        FRONT_DOOR_KEYS: DOOR,
        BODY_ENCODING: 'on',
        ENV_NAME: 'local',
        ORIGINS_BUCKET: 'list',
      },
      { logger: false },
    );
    const answered = await handler(
      {
        version: '2.0',
        routeKey: '$default',
        rawPath: ROUTES.request,
        rawQueryString: '',
        headers: { 'x-front-door-key': DOOR, origin: OWN },
        requestContext: {
          http: { method: 'OPTIONS', path: ROUTES.request, sourceIp: '127.0.0.1' },
        },
        isBase64Encoded: false,
      },
      { callbackWaitsForEmptyEventLoop: false },
    );
    expect(answered.statusCode).toBe(204);
    expect(answered.headers['access-control-allow-origin']).toBe(OWN);
  });
});
