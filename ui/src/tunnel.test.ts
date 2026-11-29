import {
  scrambleJson,
  TUNNEL_TYPE,
  type TunnelAnswer,
  tunnelRequestSchema,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { encodingOf, tunnelFetch } from './tunnel';

type Seen = { url: string; init: RequestInit };
const nonce = new Uint8Array(16).fill(3);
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
  return { seen, fetch: tunnelFetch(inner) };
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
    const refused = await tunnelFetch(door)('/api/config');
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'Forbidden' });

    const garbled: typeof fetch = () =>
      Promise.resolve(new Response('not sealed', { status: 200 }));
    await expect(tunnelFetch(garbled)('/api/config')).rejects.toThrow('the answer did not open');
    const wrongShape: typeof fetch = async () =>
      new Response(Buffer.from(await scrambleJson({ status: 'ok' }, nonce)), { status: 200 });
    await expect(tunnelFetch(wrongShape)('/api/config')).rejects.toThrow('the answer did not open');
  });

  it('passes a call outside /api/ untouched: the photo’s own PUT, a URL object and a body that is bytes', async () => {
    const seen: Seen[] = [];
    const inner: typeof fetch = (input, init = {}) => {
      seen.push({ url: urlOf(input), init });
      return Promise.resolve(new Response('ok'));
    };
    const call = tunnelFetch(inner);
    const bytes = new Uint8Array([1, 2, 3]);
    await call('https://photos.test/bucket/key?sig=1', {
      method: 'PUT',
      headers: { 'content-type': 'image/jpeg' },
      body: bytes,
    });
    await call(new URL('https://photos.test/other'));
    await call('/api/photos', { method: 'PUT', body: bytes });

    expect(seen.map((one) => one.url)).toEqual([
      'https://photos.test/bucket/key?sig=1',
      'https://photos.test/other',
      '/api/photos',
    ]);
    expect(seen[0].init.body).toBe(bytes);
    expect(seen[2].init.body).toBe(bytes);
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
