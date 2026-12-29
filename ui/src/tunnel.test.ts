import {
  PLAIN_KEY_HEADER,
  PLAIN_KEY_NAME,
  scramble,
  scrambleJson,
  TUNNEL_TYPE,
  type TunnelAnswer,
  tunnelRequestSchema,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { encodingOf, keptPlainKey, serverOf, tunnelFetch } from './tunnel';

type Seen = { url: string; init: RequestInit };
const nonce = new Uint8Array(16).fill(3);
const ORIGIN = 'https://app.test';
const urlOf = (input: Parameters<typeof fetch>[0]) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** The tunnel's far side: opens each sealed call, answers it as `answer` says, and keeps what
 * crossed the network exactly as the browser sent it. */
function behind(answer: (call: TunnelRequest) => TunnelAnswer | Error) {
  const seen: Seen[] = [];
  const inner: typeof fetch = async (input, init = {}) => {
    seen.push({ url: urlOf(input), init });
    const opened = tunnelRequestSchema.parse(await unscrambleJson(init.body as Uint8Array));
    const given = answer(opened);
    if (given instanceof Error) throw given;
    return new Response(Buffer.from(await scrambleJson(given, nonce)), { status: 200 });
  };
  return { seen, fetch: tunnelFetch(inner, 'on', ORIGIN) };
}

const json = (status: number, body: unknown): TunnelAnswer => ({
  status,
  type: 'application/json; charset=utf-8',
  text: JSON.stringify(body),
});
const headers = { 'x-device-id': 'd1', 'x-client-code': 'acme', 'x-auth-id': 'h.s' };

describe('the page’s fetch behind the tunnel', () => {
  it('sends a GET as one POST to the tunnel, its body not JSON and naming no path, and returns what the BFF answered', async () => {
    const far = behind(() => json(200, { name: 'Mai Linh' }));
    const reply = await far.fetch('/api/employees/abc', { method: 'GET', headers });

    expect(far.seen).toHaveLength(1);
    expect(far.seen[0].url).toBe('/api/request');
    expect(far.seen[0].init.method).toBe('POST');
    expect(far.seen[0].init.headers).toEqual({ 'content-type': TUNNEL_TYPE });
    const sent = far.seen[0].init.body as Uint8Array;
    expect(() => JSON.parse(new TextDecoder().decode(sent)) as unknown).toThrow();
    expect(Buffer.from(sent).toString('latin1')).not.toContain('employees');
    expect(Buffer.from(sent).toString('latin1')).not.toContain('h.s');
    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await reply.json()).toEqual({ name: 'Mai Linh' });
  });

  it('opens at the far side as the call was made: its method, path, the three headers and its JSON', async () => {
    const calls: TunnelRequest[] = [];
    const far = behind((call) => {
      calls.push(call);
      return json(200, {});
    });
    await far.fetch('/api/employees', {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Mai', extra: {} }),
    });
    await far.fetch('/api/employees/abc', { method: 'put', headers: {}, body: '{"a":1}' });
    await far.fetch('/api/employees/abc', { method: 'DELETE', headers });
    await far.fetch('/api/config');

    expect(calls).toEqual([
      { method: 'POST', path: '/api/employees', headers, body: { name: 'Mai', extra: {} } },
      { method: 'PUT', path: '/api/employees/abc', headers: {}, body: { a: 1 } },
      { method: 'DELETE', path: '/api/employees/abc', headers },
      { method: 'GET', path: '/api/config', headers: {} },
    ]);
  });

  it('carries the page’s forms inside the sealed call with the three headers', async () => {
    const calls: TunnelRequest[] = [];
    const far = behind((call) => {
      calls.push(call);
      return json(200, {});
    });
    const forms = 'customer=20261214-1432-7f3a';
    await far.fetch('/api/employees', {
      method: 'POST',
      headers: { ...headers, 'x-page-forms': forms },
      body: '{}',
    });

    expect(calls[0]?.headers).toEqual({ ...headers, 'x-page-forms': forms });
  });

  it('hands back a 204 with no body, a 409 with its body, a 401, and a reply with no type', async () => {
    const answers: Record<string, TunnelAnswer> = {
      '/api/a': { status: 204, type: null, text: '' },
      '/api/b': json(409, { error: 'Conflict', current: { version: 'v2' } }),
      '/api/c': json(401, { error: 'Unauthorized' }),
      '/api/d': { status: 201, type: null, text: '' },
    };
    const far = behind((call) => answers[call.path]);

    const none = await far.fetch('/api/a', { method: 'DELETE' });
    expect(none.status).toBe(204);
    expect(await none.text()).toBe('');
    const conflict = await far.fetch('/api/b', { method: 'PUT', body: '{}' });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: 'Conflict', current: { version: 'v2' } });
    expect((await far.fetch('/api/c')).status).toBe(401);
    const created = await far.fetch('/api/d', { method: 'POST', body: '{}' });
    expect(created.status).toBe(201);
    expect(created.headers.get('content-type')).toBe('text/plain;charset=UTF-8');
    expect(await created.text()).toBe('');
  });

  it('fails as a call that got no answer fails, and sends the call’s own signal along', async () => {
    const far = behind(() => new TypeError('Failed to fetch'));
    await expect(far.fetch('/api/config', { signal: AbortSignal.timeout(5_000) })).rejects.toThrow(
      'Failed to fetch',
    );
    expect(far.seen[0].init.signal).toBeInstanceOf(AbortSignal);
    const quiet = behind(() => json(200, {}));
    await quiet.fetch('/api/config');
    expect(quiet.seen[0].init).not.toHaveProperty('signal');
  });

  it('returns an outer answer that is not the tunnel’s as it came, and fails on a body that does not open', async () => {
    const door: typeof fetch = () =>
      Promise.resolve(new Response('{"error":"Forbidden"}', { status: 403 }));
    const refused = await tunnelFetch(door, 'on', ORIGIN)('/api/config');
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'Forbidden' });

    const garbled: typeof fetch = () =>
      Promise.resolve(new Response('not sealed', { status: 200 }));
    await expect(tunnelFetch(garbled, 'on', ORIGIN)('/api/config')).rejects.toThrow(
      'the answer did not open',
    );
    const wrongShape: typeof fetch = async () =>
      new Response(Buffer.from(await scrambleJson({ status: 'ok' }, nonce)), { status: 200 });
    await expect(tunnelFetch(wrongShape, 'on', ORIGIN)('/api/config')).rejects.toThrow(
      'the answer did not open',
    );
  });

  it('reads an answer gzipped before the seal as the BFF wrote it, and fails on one whose gzip is cut short', async () => {
    const body = { names: Array(200).fill('Nguyễn Thị Mai Linh') };
    const packed = gzipSync(JSON.stringify(json(200, body)));
    const answering =
      (plain: Uint8Array): typeof fetch =>
      async () =>
        new Response(await scramble(plain, nonce), { status: 200 });
    const reply = await tunnelFetch(answering(packed), 'on', ORIGIN)('/api/customers');
    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await reply.json()).toEqual(body);

    const cut = answering(packed.subarray(0, packed.length - 9));
    await expect(tunnelFetch(cut, 'on', ORIGIN)('/api/customers')).rejects.toThrow(
      'the answer did not open',
    );
  });

  it('passes a call outside /api/ untouched: the photo’s own PUT, another origin and an address that is no address', async () => {
    const seen: Seen[] = [];
    const inner: typeof fetch = (input, init = {}) => {
      seen.push({ url: urlOf(input), init });
      return Promise.resolve(new Response('ok'));
    };
    const call = tunnelFetch(inner, 'on', ORIGIN);
    const bytes = new Uint8Array([1, 2, 3]);
    await call('https://photos.test/bucket/key?sig=1', {
      method: 'PUT',
      headers: { 'content-type': 'image/jpeg' },
      body: bytes,
    });
    await call(new URL('https://photos.test/other'));
    await call('https://other.test/api/config');
    await call('//other.test/api/config');
    await call('/assets/app.js');
    await call('http://');
    await call(new Request('https://photos.test/api/config'));

    expect(seen.map((one) => one.url)).toEqual([
      'https://photos.test/bucket/key?sig=1',
      'https://photos.test/other',
      'https://other.test/api/config',
      '//other.test/api/config',
      '/assets/app.js',
      'http://',
      'https://photos.test/api/config',
    ]);
    expect(seen[0].init.body).toBe(bytes);
  });

  it('seals a URL and an address on the page’s own origin by its path and query', async () => {
    const calls: TunnelRequest[] = [];
    const far = behind((call) => {
      calls.push(call);
      return json(200, {});
    });
    await far.fetch(new URL('/api/employees?x=1', ORIGIN));
    await far.fetch(`${ORIGIN}/api/config#top`);

    expect(far.seen.map((one) => one.url)).toEqual(['/api/request', '/api/request']);
    expect(calls.map((call) => call.path)).toEqual(['/api/employees?x=1', '/api/config']);
  });

  it('refuses a Blob body, a byte body and a Request to /api/, naming the path, and a body that is no JSON', async () => {
    const far = behind(() => json(200, {}));
    await expect(
      far.fetch('/api/photos', { method: 'PUT', body: new Blob(['x']) }),
    ).rejects.toThrow(new TypeError('/api/photos: a body that is not JSON text cannot be sealed'));
    await expect(
      far.fetch('/api/photos', { method: 'PUT', body: new Uint8Array([1]) }),
    ).rejects.toThrow('/api/photos');
    await expect(far.fetch('/api/notes', { method: 'POST', body: 'not json' })).rejects.toThrow(
      '/api/notes: a body that is not JSON text',
    );
    await expect(far.fetch(new Request(`${ORIGIN}/api/config`))).rejects.toThrow(
      '/api/config: a Request cannot be sealed',
    );
    expect(far.seen).toHaveLength(0);
  });

  describe('a page served plain', () => {
    /** The network of a plain page: each plain call is answered by `plain`, the tunnel's by `far`. */
    function plainPage(plain: (url: string) => Response) {
      const crossed: string[] = [];
      const inner: typeof fetch = async (input, init = {}) => {
        const url = urlOf(input);
        crossed.push(url);
        if (url !== '/api/request') return plain(url);
        const opened = tunnelRequestSchema.parse(await unscrambleJson(init.body as Uint8Array));
        const given = json(200, { path: opened.path, body: opened.body ?? null });
        return new Response(Buffer.from(await scrambleJson(given, nonce)), { status: 200 });
      };
      return { crossed, fetch: tunnelFetch(inner, 'off', ORIGIN) };
    }

    it('sends each call plain and never seals one that meets no 406', async () => {
      const page = plainPage(() => Response.json({ ok: true }));
      const reply = await page.fetch('/api/config', { method: 'GET' });
      await page.fetch('/api/employees', { method: 'POST', body: '{"a":1}' });

      expect(await reply.json()).toEqual({ ok: true });
      expect(page.crossed).toEqual(['/api/config', '/api/employees']);
    });

    it('meets a 406, sends that call again sealed, and seals every later call from the start', async () => {
      const page = plainPage(() => new Response('{"error":"Not acceptable"}', { status: 406 }));
      const first = await page.fetch('/api/employees', { method: 'POST', body: '{"a":1}' });
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({ path: '/api/employees', body: { a: 1 } });
      await page.fetch('/api/config');

      expect(page.crossed).toEqual(['/api/employees', '/api/request', '/api/request']);
    });

    it('never retries a plain call that answers anything but 406', async () => {
      const page = plainPage(() => new Response('{}', { status: 403 }));
      expect((await page.fetch('/api/config')).status).toBe(403);
      expect(page.crossed).toEqual(['/api/config']);
    });

    it('returns a 406 on a call already sealed as it came', async () => {
      const inner: typeof fetch = () => Promise.resolve(new Response('no', { status: 406 }));
      const reply = await tunnelFetch(inner, 'on', ORIGIN)('/api/config');
      expect(reply.status).toBe(406);
      expect(await reply.text()).toBe('no');
    });
  });
});

describe('a plain key kept in the page’s storage', () => {
  // Worked out here, never typed.
  const key = 'a1'.repeat(32);
  /** The network of a page: a plain call is answered by `plain`, the tunnel's by the far side. */
  function page(mode: 'on' | 'off', kept: string | null, plain: (headers: Headers) => Response) {
    const crossed: { url: string; headers: Headers; body: unknown }[] = [];
    const inner: typeof fetch = async (input, init = {}) => {
      const url = urlOf(input);
      crossed.push({ url, headers: new Headers(init.headers), body: init.body });
      if (url !== '/api/request') return plain(new Headers(init.headers));
      const opened = tunnelRequestSchema.parse(await unscrambleJson(init.body as Uint8Array));
      return new Response(
        Buffer.from(await scrambleJson(json(200, { path: opened.path }), nonce)),
        { status: 200 },
      );
    };
    return { crossed, fetch: tunnelFetch(inner, mode, ORIGIN, kept) };
  }
  const accepting = (headers: Headers) =>
    headers.get(PLAIN_KEY_HEADER) === key
      ? Response.json({ plain: true })
      : new Response('{}', { status: 406 });

  it('on, sends each call to its own address with its own headers, its JSON as it was and the key, and nothing to the tunnel', async () => {
    const far = page('on', key, accepting);
    const reply = await far.fetch('/api/employees/abc?x=1', {
      method: 'PUT',
      headers,
      body: '{"a":1}',
    });
    expect(await reply.json()).toEqual({ plain: true });
    expect(far.crossed).toHaveLength(1);
    const [only] = far.crossed;
    expect(only?.url).toBe('/api/employees/abc?x=1');
    expect(only?.body).toBe('{"a":1}');
    expect(only?.headers.get(PLAIN_KEY_HEADER)).toBe(key);
    expect(only?.headers.get('x-auth-id')).toBe('h.s');
    expect(only?.headers.get('x-client-code')).toBe('acme');
  });

  it('sends it in off mode too, and on a call that has no headers of its own', async () => {
    const far = page('off', key, accepting);
    expect((await far.fetch('/api/config')).status).toBe(200);
    expect(far.crossed[0]?.headers.get(PLAIN_KEY_HEADER)).toBe(key);
  });

  it('meets a 406, seals that call again and every later one, the key neither on a sealed call nor inside it', async () => {
    const far = page('on', key, () => new Response('{}', { status: 406 }));
    const first = await far.fetch('/api/employees', { method: 'POST', body: '{"a":1}', headers });
    expect(await first.json()).toEqual({ path: '/api/employees' });
    await far.fetch('/api/config', { headers });
    expect(far.crossed.map((one) => one.url)).toEqual([
      '/api/employees',
      '/api/request',
      '/api/request',
    ]);
    for (const sealed of far.crossed.slice(1)) {
      expect(sealed.headers.get(PLAIN_KEY_HEADER)).toBeNull();
      expect(Buffer.from(sealed.body as Uint8Array).toString('latin1')).not.toContain(key);
      const call = tunnelRequestSchema.parse(await unscrambleJson(sealed.body as Uint8Array));
      expect(JSON.stringify(call)).not.toContain(key);
    }
  });

  it('is never sent to a call outside /api/ or to another origin', async () => {
    const far = page('on', key, accepting);
    await far.fetch('https://photos.test/put', { method: 'PUT' });
    await far.fetch('https://elsewhere.test/api/config');
    await far.fetch('/other/path');
    expect(far.crossed).toHaveLength(3);
    for (const one of far.crossed) expect(one.headers.get(PLAIN_KEY_HEADER)).toBeNull();
  });

  it('with no key, is today’s behaviour in both modes', async () => {
    const sealed = page('on', null, accepting);
    await sealed.fetch('/api/config');
    expect(sealed.crossed.map((one) => one.url)).toEqual(['/api/request']);
    const plain = page('off', null, () => Response.json({ ok: true }));
    await plain.fetch('/api/config');
    expect(plain.crossed.map((one) => one.url)).toEqual(['/api/config']);
    expect(plain.crossed[0]?.headers.get(PLAIN_KEY_HEADER)).toBeNull();
  });

  it('is read from the one name: none, blanks around it, a wrong shape and a denied storage', () => {
    const held = (value: string | null) => ({ getItem: () => value });
    expect(PLAIN_KEY_NAME).toBe('credo.plainKey');
    expect(keptPlainKey(held(key))).toBe(key);
    expect(keptPlainKey(held(`  ${key}\n`))).toBe(key);
    expect(keptPlainKey(held(null))).toBeNull();
    for (const wrong of ['', 'abc', key.toUpperCase(), `${key}0`, key.slice(1), `${key} ${key}`])
      expect(keptPlainKey(held(wrong)), wrong).toBeNull();
    const names: string[] = [];
    keptPlainKey({
      getItem: (name) => {
        names.push(name);
        return null;
      },
    });
    expect(names).toEqual([PLAIN_KEY_NAME]);
    expect(
      keptPlainKey({
        getItem: () => {
          throw new DOMException('denied', 'SecurityError');
        },
      }),
    ).toBeNull();
  });
});

describe('the encoding the page was served with', () => {
  const page = (head: string) =>
    new DOMParser().parseFromString(`<head>${head}</head>`, 'text/html');

  it('is on where the meta says on, and off for no meta, another word or a meta with no content', () => {
    expect(encodingOf(page('<meta name="credo-body-encoding" content="on">'))).toBe('on');
    expect(encodingOf(page('<meta name="credo-body-encoding" content="off">'))).toBe('off');
    expect(encodingOf(page('<meta name="credo-body-encoding" content="yes">'))).toBe('off');
    expect(encodingOf(page('<meta name="credo-body-encoding">'))).toBe('off');
    expect(encodingOf(page('<meta name="viewport" content="on">'))).toBe('off');
    expect(encodingOf(page(''))).toBe('off');
  });
});

describe('the page’s calls to the BFF', () => {
  it('are named in api.ts alone: no other file of the page names ROUTES or writes /api/', () => {
    const root = join(process.cwd(), 'src');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    expect(files.length).toBeGreaterThan(50);
    const naming = files.filter(
      (file) =>
        !['api.ts', 'tunnel.ts'].includes(file) &&
        /\bROUTES\b|\/api\//.test(readFileSync(join(root, file), 'utf8')),
    );
    expect(naming).toEqual([]);
  });
});

describe('a page served apart from its server', () => {
  const SERVER = 'https://server.test';
  const page = (content: string | null) =>
    new DOMParser().parseFromString(
      `<head>${content === null ? '' : `<meta name="credo-server" content="${content}">`}</head>`,
      'text/html',
    );
  /** The network: every sealed call is answered; what crossed is kept. */
  function network() {
    const crossed: { url: string; headers: Headers }[] = [];
    const inner: typeof fetch = async (input, init = {}) => {
      crossed.push({ url: urlOf(input), headers: new Headers(init.headers) });
      if (!urlOf(input).endsWith('/api/request')) return new Response('plain');
      return new Response(Buffer.from(await scrambleJson(json(200, {}), nonce)), { status: 200 });
    };
    return { crossed, inner };
  }

  it('reads the server from the page’s meta, and none where there is no meta', () => {
    expect(serverOf(page(SERVER))).toBe(SERVER);
    expect(serverOf(page(null))).toBeNull();
  });

  it('refuses aloud a value that is no https:// origin', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const value of [
      'http://server.test',
      'https://server.test/',
      'https://server.test/api',
      'https://a@server.test',
      'https://Server.test',
      'server.test',
      '',
    ]) {
      expect(serverOf(page(value)), value).toBe(false);
    }
    expect(said).toHaveBeenCalledTimes(7);
    said.mockRestore();
  });

  it('seals every /api/ call to that server from the first, whatever the mode and a kept key', async () => {
    const net = network();
    const fetching = tunnelFetch(net.inner, 'off', ORIGIN, 'a1'.repeat(32), SERVER);
    await fetching('/api/config');
    await fetching(`${ORIGIN}/api/employees`, { method: 'POST', body: '{}' });
    await fetching('https://store.test/photo', { method: 'PUT' });

    expect(net.crossed.map((one) => one.url)).toEqual([
      `${SERVER}/api/request`,
      `${SERVER}/api/request`,
      'https://store.test/photo',
    ]);
    expect(net.crossed.every((one) => !one.headers.has(PLAIN_KEY_HEADER))).toBe(true);
  });

  it('sends no /api/ call at all where the named server was refused', async () => {
    const net = network();
    const fetching = tunnelFetch(net.inner, 'off', ORIGIN, null, false);
    await expect(fetching('/api/config')).rejects.toThrow(
      '/api/config: the page names no server it can call',
    );
    expect(net.crossed).toEqual([]);
  });

  it('with no server named calls its own address, plain or sealed as before', async () => {
    const net = network();
    await tunnelFetch(net.inner, 'off', ORIGIN, null, null)('/api/config');
    await tunnelFetch(net.inner, 'on', ORIGIN, null, null)('/api/config');
    expect(net.crossed.map((one) => one.url)).toEqual(['/api/config', '/api/request']);
  });
});
