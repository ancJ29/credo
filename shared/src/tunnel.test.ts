import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  BODY_ENCODING_META,
  bodyEncodingSchema,
  fromBase64,
  openAnswer,
  PLAIN_KEY_NAME,
  plainKeySchema,
  PLAIN_ROUTES,
  scramble,
  scrambleJson,
  serverOriginSchema,
  toBase64,
  TUNNEL_TYPE,
  tunnelAnswerSchema,
  tunnelRequestSchema,
  unscramble,
  unscrambleJson,
} from './tunnel';
import { manifestAddress, PLAIN_KEY_HEADER, pictureAddress, ROUTES } from './wire';

const nonce = (fill: number) => new Uint8Array(16).fill(fill);
const text = (value: string) => new TextEncoder().encode(value);

describe('scramble, which keeps a call’s body out of a glance at devtools', () => {
  it('opens to what was sealed, whatever its length, and a sealed body shows none of its words', async () => {
    for (const plain of [
      new Uint8Array(0),
      text('x'),
      text('{"name":"Mai Linh","password":"p"}'),
    ]) {
      const sealed = await scramble(plain, nonce(7));
      expect(await unscramble(sealed)).toEqual(plain);
    }
    const sealed = await scramble(text('{"name":"Mai Linh"}'), nonce(7));
    expect(new TextDecoder().decode(sealed)).not.toContain('Mai');
  });

  it('seals one body twice into two different bodies, by the nonce alone', async () => {
    const plain = text('{"same":"call"}');
    const first = await scramble(plain, nonce(1));
    const second = await scramble(plain, nonce(2));
    expect(first).not.toEqual(second);
    expect(await unscramble(second)).toEqual(plain);
  });

  it('leaves the bytes it opens as they were, a Buffer’s included', async () => {
    const sealed = Buffer.from(
      await scramble(text('{"a":"a long enough body to show"}'), nonce(9)),
    );
    const before = Buffer.from(sealed);
    await unscramble(sealed);
    expect(sealed.equals(before)).toBe(true);
  });

  it('refuses a nonce that is not 16 bytes', async () => {
    await expect(scramble(text('x'), new Uint8Array(3))).rejects.toThrow(RangeError);
  });

  it('fails a changed byte anywhere, and a body too short to hold a nonce and a check', async () => {
    const sealed = await scramble(text('{"a":1}'), nonce(3));
    for (const at of [0, 16, sealed.length - 1]) {
      const changed = sealed.slice();
      changed[at] = changed[at] ^ 1;
      expect(await unscramble(changed), `byte ${at}`).toBeNull();
    }
    expect(await unscramble(sealed.slice(0, 23))).toBeNull();
    expect(await unscramble(new Uint8Array(0))).toBeNull();
  });

  it('seals a JSON value and opens it back, and says nothing of a body that is no JSON', async () => {
    const value = { name: 'Công ty', list: [1, null, true] };
    expect(await unscrambleJson(await scrambleJson(value, nonce(4)))).toEqual(value);
    expect(await unscrambleJson(await scramble(text('{'), nonce(4)))).toBeUndefined();
    expect(
      await unscrambleJson(await scramble(new Uint8Array([0xff, 0xfe]), nonce(4))),
    ).toBeUndefined();
    expect(await unscrambleJson(new Uint8Array(40))).toBeUndefined();
  });
});

describe('the answer inside a sealed reply', () => {
  const answer = {
    status: 200,
    type: 'application/json; charset=utf-8',
    text: JSON.stringify({ names: Array(200).fill('Nguyễn Thị Mai Linh') }),
  };
  const gzipOf = (value: unknown) => gzipSync(JSON.stringify(value));
  const opened = async (plain: Uint8Array) => openAnswer(await scramble(plain, nonce(5)));

  it('opens to the same answer whether its text was gzipped before the seal or not', async () => {
    expect(gzipOf(answer).length).toBeLessThan(answer.text.length / 4);
    expect(await opened(gzipOf(answer))).toEqual(answer);
    expect(await opened(text(JSON.stringify(answer)))).toEqual(answer);
  });

  it('is refused whole when its gzip is damaged or cut short, never half read', async () => {
    const packed = gzipOf(answer);
    const damaged = Uint8Array.from(packed);
    damaged[packed.length - 8] ^= 1; // the first byte of gzip's own checksum, after every byte of the text
    expect(await opened(damaged)).toBeNull();
    for (const kept of [2, packed.length >> 1, packed.length - 1])
      expect(await opened(packed.subarray(0, kept)), `${kept} bytes`).toBeNull();
  });

  it('is refused when the seal does not open, or what it holds is no JSON or no answer', async () => {
    const changed = await scramble(gzipOf(answer), nonce(5));
    changed[30] ^= 1;
    expect(await openAnswer(changed)).toBeNull();
    expect(await opened(gzipSync('{'))).toBeNull();
    expect(await opened(gzipOf({ status: 'ok' }))).toBeNull();
    expect(await opened(text('{"status":"ok"}'))).toBeNull();
  });

  it('alone may be gzipped: a call sealed that way does not open', async () => {
    const call = { method: 'GET', path: '/api/config', headers: {} };
    expect(await unscrambleJson(await scramble(gzipOf(call), nonce(5)))).toBeUndefined();
  });
});

describe('base64 for a store that keeps text', () => {
  it('round-trips bytes, one past the chunk the encoder takes at a time included', () => {
    const bytes = Uint8Array.from({ length: 0x8000 * 2 + 5 }, (_, at) => at % 256);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
    expect(toBase64(text('abc'))).toBe('YWJj');
  });

  it('answers null for text that is not base64', () => {
    expect(fromBase64('not base64!')).toBeNull();
  });
});

describe('the tunnel’s envelopes', () => {
  const call = (over: object = {}) => ({
    method: 'POST',
    path: '/api/employees',
    headers: { 'x-device-id': 'd', 'x-client-code': 'acme', 'x-auth-id': 'h' },
    body: { name: 'Mai' },
    ...over,
  });

  it('names its meta, its type and its route, and the setting is on or off', () => {
    expect(BODY_ENCODING_META).toBe('credo-body-encoding');
    expect(TUNNEL_TYPE).toBe('application/octet-stream');
    expect(ROUTES.request).toBe('/api/request');
    expect(bodyEncodingSchema.safeParse('on').success).toBe(true);
    expect(bodyEncodingSchema.safeParse('off').success).toBe(true);
    expect(bodyEncodingSchema.safeParse('yes').success).toBe(false);
  });

  it('holds a call with or without a body, a query and any of the three headers', () => {
    expect(tunnelRequestSchema.safeParse(call()).success).toBe(true);
    expect(
      tunnelRequestSchema.safeParse({ method: 'GET', path: '/api/orders?from=a&to=b', headers: {} })
        .success,
    ).toBe(true);
  });

  it('refuses a nested tunnel, an absolute address, a path outside /api/ and a path that climbs', () => {
    for (const path of [
      '/api/request',
      '/api/request?x=1',
      '/api/request/more',
      'https://evil.test/api/x',
      '//evil.test/api/x',
      '/other/x',
      '/api',
      '/api/a/../b',
      '/api/./b',
      '/api//b',
      '/api/b c',
      '/api/b\\c',
      '/api/b/',
    ]) {
      expect(tunnelRequestSchema.safeParse(call({ path })).success, path).toBe(false);
    }
  });

  it('refuses an unknown method and a header that is not one of the three', () => {
    expect(tunnelRequestSchema.safeParse(call({ method: 'TRACE' })).success).toBe(false);
    expect(
      tunnelRequestSchema.safeParse(call({ headers: { 'x-front-door-key': 'k' } })).success,
    ).toBe(false);
    expect(tunnelRequestSchema.safeParse(call({ extra: 1 })).success).toBe(false);
  });

  it('lets the page’s forms through with the call', () => {
    expect(
      tunnelRequestSchema.safeParse(
        call({ headers: { 'x-page-forms': 'customer=20261214-1432-7f3a' } }),
      ).success,
    ).toBe(true);
  });

  it('never holds the plain key inside a sealed call', () => {
    expect(PLAIN_KEY_HEADER).toBe('x-plain-key');
    expect(
      tunnelRequestSchema.safeParse(call({ headers: { [PLAIN_KEY_HEADER]: 'k' } })).success,
    ).toBe(false);
  });

  it('takes a plain key of 64 lower-case hex characters and no other', () => {
    expect(PLAIN_KEY_NAME).toBe('credo.plainKey');
    expect(plainKeySchema.safeParse('ab01'.repeat(16)).success).toBe(true);
    for (const wrong of [
      '',
      'ab01'.repeat(15),
      'ab01'.repeat(17),
      'AB01'.repeat(16),
      'xy01'.repeat(16),
    ])
      expect(plainKeySchema.safeParse(wrong).success, wrong).toBe(false);
  });

  it('holds an answer by its status, type and text, and refuses another shape', () => {
    expect(tunnelAnswerSchema.safeParse({ status: 204, type: null, text: '' }).success).toBe(true);
    expect(tunnelAnswerSchema.safeParse({ status: 199, type: null, text: '' }).success).toBe(false);
    expect(tunnelAnswerSchema.safeParse({ status: 200, type: 'a/b', text: '', x: 1 }).success).toBe(
      false,
    );
  });

  it('keeps the plain calls to the pictures and the manifest, as GETs', () => {
    expect(PLAIN_ROUTES.map((route) => `${route.method} ${route.url}`)).toEqual([
      'GET /api/pictures/:code/:kind',
      'GET /api/manifest/:code',
    ]);
  });

  it('holds each address the browser fetches by itself against a plain route', () => {
    // An address is a plain call when its path, with the company and the kind put back as the
    // pattern's names, is a GET of one of PLAIN_ROUTES.
    const patternOf = (address: string) => {
      const [path = ''] = address.split('?');
      const [, , group = '', ...rest] = path.split('/');
      return `/api/${group}/${rest.map((_part, at) => (at === 0 ? ':code' : ':kind')).join('/')}`;
    };
    const plain = new Set(PLAIN_ROUTES.filter((r) => r.method === 'GET').map((r) => r.url));
    for (const address of [pictureAddress('an-phat', 'logo', 'tag'), manifestAddress('an-phat')]) {
      expect(plain.has(patternOf(address) as never)).toBe(true);
    }
    expect(manifestAddress('an-phat')).toBe('/api/manifest/an-phat');
  });
});

describe('a server’s address', () => {
  it('is an https:// origin and nothing more', () => {
    expect(serverOriginSchema.safeParse('https://app.example.test').success).toBe(true);
    expect(serverOriginSchema.safeParse('https://app.example.test:8443').success).toBe(true);
    for (const value of ['https://app.example.test/', 'http://app.example.test', 'nothing']) {
      expect(serverOriginSchema.safeParse(value).success, value).toBe(false);
    }
  });
});
