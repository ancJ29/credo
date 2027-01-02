import { generateKeyPairSync } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCAL_PASSKEY_PATH, TUNNEL_ROOM_BYTES } from '@credo/shared';
import { createFront } from './front';

type Seen = { method: string; url: string; headers: IncomingMessage['headers']; body: string };

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );
const close = (server: Server) => new Promise((resolve) => server.close(resolve));

let dir: string;
let bff: Server;
let front: Server;
let url: string;
let bffUrl: string;
let seen: Seen[] = [];
let bffAnswer = { status: 200, type: 'application/json', body: '{"from":"bff"}' };

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-front-test-'));
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'index.html'), '<div id="root"></div>');
  await writeFile(join(dir, 'assets', 'app.js'), 'console.log(1)');
  await writeFile(join(dir, 'assets', 'font.bin'), 'bytes');
  await writeFile(join(dirname(dir), 'secret.txt'), 'outside');
  bff = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      seen.push({
        method: request.method ?? '',
        url: request.url ?? '',
        headers: request.headers,
        body: Buffer.concat(chunks).toString(),
      });
      response.writeHead(
        bffAnswer.status,
        bffAnswer.type ? { 'content-type': bffAnswer.type } : {},
      );
      response.end(bffAnswer.status === 204 ? undefined : bffAnswer.body);
    });
  });
  bffUrl = await listen(bff);
  front = createFront({
    staticDir: dir,
    bffUrl,
    frontDoorKey: 'door-test-key',
  });
  url = await listen(front);
});

afterAll(async () => {
  await close(front);
  await close(bff);
  await rm(dir, { recursive: true, force: true });
  await rm(join(dirname(dir), 'secret.txt'), { force: true });
});

const dirname = (path: string) => join(path, '..');

const put = async (body: string) =>
  await fetch(`${url}/api/config?x=1`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body,
  });

describe('the local front', () => {
  it('serves the UI’s files with their types, and the app’s page for any other path', async () => {
    const script = await fetch(`${url}/assets/app.js`);
    expect(script.headers.get('content-type')).toContain('text/javascript');
    expect(await script.text()).toBe('console.log(1)');
    expect((await fetch(`${url}/assets/font.bin`)).headers.get('content-type')).toBeNull();

    for (const path of ['/', '/settings', '/assets/missing.js', '/assets']) {
      const page = await fetch(`${url}${path}`);
      expect(page.headers.get('content-type')).toContain('text/html');
      expect(await page.text()).toBe('<div id="root"></div>');
    }
  });

  it('serves nothing outside the UI’s folder, however the path is spelled', async () => {
    for (const path of ['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/%E0%A4%A']) {
      expect(await (await fetch(`${url}${path}`)).text()).toBe('<div id="root"></div>');
    }
  });

  it('passes a read to the BFF with its headers, and gives the BFF’s answer back', async () => {
    seen = [];
    bffAnswer = { status: 404, type: 'application/json', body: '{"error":"Not set up"}' };

    const answer = await fetch(`${url}/api/config?v=2`, {
      headers: { 'x-auth-id': 'device.secret' },
    });

    expect(answer.status).toBe(404);
    expect(await answer.json()).toEqual({ error: 'Not set up' });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: 'GET', url: '/api/config?v=2', body: '' });
    expect(seen[0]?.headers['x-auth-id']).toBe('device.secret');
  });

  it('The local front passes each /api call on as CloudFront and the API do: any method, any body, no hash asked', async () => {
    const body = JSON.stringify({ config: 'x', version: null });
    bffAnswer = { status: 409, type: 'application/json', body: '{"error":"Conflict"}' };

    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      seen = [];
      const answer = await fetch(`${url}/api/config?x=1`, {
        method,
        headers: { 'content-type': 'application/json' },
        body,
      });

      expect(answer.status, method).toBe(409);
      expect(seen, method).toHaveLength(1);
      expect(seen[0], method).toMatchObject({ method, url: '/api/config?x=1', body });
    }
  });

  it('passes the bytes of a body on as they came, and a call with no body as none', async () => {
    const text = '{"name":"Minh Phát"}';
    seen = [];
    bffAnswer = { status: 204, type: '', body: '' };

    const sent = await fetch(`${url}/api/auth/sign-out`, {
      method: 'POST',
      body: new TextEncoder().encode(text),
    });
    const bare = await fetch(`${url}/api/auth/sign-out`, { method: 'POST' });

    expect([sent.status, bare.status]).toEqual([204, 204]);
    expect(seen.map((call) => call.body)).toEqual([text, '']);
  });

  it('adds the stack’s key to every /api call and replaces any key the caller sent', async () => {
    bffAnswer = { status: 200, type: 'application/json', body: '{}' };
    seen = [];
    await fetch(`${url}/api/config`);
    await fetch(`${url}/api/config`, { headers: { 'x-front-door-key': 'caller-guess' } });
    await put('{}');
    expect(seen.map((call) => call.headers['x-front-door-key'])).toEqual([
      'door-test-key',
      'door-test-key',
      'door-test-key',
    ]);
    // A page is the front's own and goes nowhere near the BFF.
    seen = [];
    await fetch(`${url}/settings`);
    expect(seen).toEqual([]);
  });

  it('adds no key where it has none to add, as under the fake', async () => {
    const keyless = createFront({ staticDir: dir, bffUrl });
    const at = await listen(keyless);
    try {
      seen = [];
      await fetch(`${at}/api/config`, { headers: { 'x-front-door-key': 'kept-as-sent' } });
      expect(seen[0]?.headers['x-front-door-key']).toBeUndefined();
    } finally {
      await close(keyless);
    }
  });

  it('asks for the BFF’s address at each call where it is given what answers it', async () => {
    let at = 'http://127.0.0.1:1';
    const moved = createFront({ staticDir: dir, bffUrl: () => at });
    const movedUrl = await listen(moved);
    try {
      expect((await fetch(`${movedUrl}/api/config`)).status).toBe(502);
      at = bffUrl;
      seen = [];
      await fetch(`${movedUrl}/api/config`);
      expect(seen.map((call) => call.url)).toEqual(['/api/config']);
    } finally {
      await close(moved);
    }
  });

  it('answers 502 when the BFF cannot be reached', async () => {
    const lonely = createFront({ staticDir: dir, bffUrl: 'http://127.0.0.1:1' });
    const lonelyUrl = await listen(lonely);
    try {
      expect((await fetch(`${lonelyUrl}/api/config`)).status).toBe(502);
    } finally {
      await close(lonely);
    }
  });

  it('answers 500, and stays up, when the app’s page is missing', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'credo-front-empty-'));
    await mkdir(join(empty, 'assets'));
    await writeFile(join(empty, 'assets', 'app.js'), 'console.log(2)');
    const rebuilding = createFront({ staticDir: empty, bffUrl: 'http://127.0.0.1:1' });
    const rebuildingUrl = await listen(rebuilding);
    try {
      for (const path of ['/', '/settings', '/assets/missing.js']) {
        expect((await fetch(`${rebuildingUrl}${path}`)).status, path).toBe(500);
      }
      const still = await fetch(`${rebuildingUrl}/assets/app.js`);
      expect(still.status).toBe(200);
      expect(await still.text()).toBe('console.log(2)');
    } finally {
      await close(rebuilding);
      await rm(empty, { recursive: true, force: true });
    }
  });

  it('answers 400, and stays up, to a request line that names no path', async () => {
    const { port } = front.address() as AddressInfo;
    const raw = await new Promise<string>((resolve) => {
      const socket = connect(port, '127.0.0.1', () =>
        socket.write('GET // HTTP/1.1\r\nHost: x\r\n\r\n'),
      );
      let received = '';
      socket.on('data', (chunk) => (received += chunk.toString()));
      socket.on('close', () => resolve(received));
      socket.setTimeout(2000, () => socket.destroy());
    });

    expect(raw.split('\r\n')[0]).toBe('HTTP/1.1 400 Bad Request');
    expect((await fetch(`${url}/`)).status).toBe(200);
  });

  it('refuses a body of more than a megabyte and the tunnel’s room, and takes one a sealed call may hold', async () => {
    const room = 1024 * 1024 + TUNNEL_ROOM_BYTES;

    expect((await put('x'.repeat(room + 1))).status).toBe(413);
    expect((await put('x'.repeat(room))).status).toBe(200);
  });
});

/** A call with a Host of the caller's choosing, which `fetch` does not allow. */
const withHost = (address: string, host: string, method: string, path: string, body = '{}') =>
  new Promise<number>((resolve, reject) => {
    const { port } = new URL(address);
    const call = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: { host, 'content-type': 'application/json' },
      },
      (answer) => {
        answer.resume();
        resolve(answer.statusCode ?? 0);
      },
    );
    call.on('error', reject);
    call.end(method === 'POST' ? body : undefined);
  });

describe('the local front, as to the name a call is addressed by', () => {
  it('answers the `/api` proxy and the local passkey only to localhost or 127.0.0.1 on its own port, and refuses any other Host', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'credo-front-host-'));
    await writeFile(join(folder, 'index.html'), '<html><head></head><body></body></html>');
    const held = {
      id: 'aWQ',
      privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' })
        .privateKey.export({ format: 'der', type: 'pkcs8' })
        .toString('base64'),
      userHandle: 'aGFuZGxl',
    };
    const server = createFront({
      staticDir: folder,
      bffUrl: null,
      localPasskey: { held, origin: () => 'http://localhost:3180' },
    });
    const address = await listen(server);
    const { port } = new URL(address);
    try {
      for (const host of [
        `localhost:${port}`,
        `127.0.0.1:${port}`,
        `app.localhost:${port}`,
        `www.localhost:${port}`,
      ]) {
        expect(await withHost(address, host, 'GET', '/api/x'), host).toBe(404);
        expect(
          await withHost(
            address,
            host,
            'POST',
            LOCAL_PASSKEY_PATH,
            '{"challenge":"Y2hhbGw","rpId":"x"}',
          ),
          host,
        ).toBe(200);
      }
      for (const host of [
        'evil.example',
        `evil.example:${port}`,
        'localhost',
        `localhost:${+port + 1}`,
        `app.localhost:${+port + 1}`,
        `x.app.localhost:${port}`,
        `acme.localhost:${port}`,
        `app.localhost`,
        `www.localhost:${+port + 1}`,
        `x.www.localhost:${port}`,
      ]) {
        expect(await withHost(address, host, 'GET', '/api/x'), host).toBe(403);
        expect(await withHost(address, host, 'POST', LOCAL_PASSKEY_PATH), host).toBe(403);
      }
      // the page itself is served to any name
      expect(await withHost(address, 'evil.example', 'GET', '/')).toBe(200);
    } finally {
      await close(server);
      await rm(folder, { recursive: true, force: true });
    }
  });
});

/** A page request with a Host of the caller's choosing: its status, type and text. */
const pageWithHost = (address: string, host: string, path: string) =>
  new Promise<{ status: number; type: string; text: string }>((resolve, reject) => {
    const { port } = new URL(address);
    const call = httpRequest({ host: '127.0.0.1', port, path, headers: { host } }, (answer) => {
      const chunks: Buffer[] = [];
      answer.on('data', (chunk: Buffer) => chunks.push(chunk));
      answer.on('end', () =>
        resolve({
          status: answer.statusCode ?? 0,
          type: String(answer.headers['content-type']),
          text: Buffer.concat(chunks).toString(),
        }),
      );
    });
    call.on('error', reject);
    call.end();
  });

describe('the local front, on the landing’s name', () => {
  const APP = '<div id="root"></div>';
  const open = async (files: Record<string, string>) => {
    const folder = await mkdtemp(join(tmpdir(), 'credo-front-landing-'));
    await mkdir(join(folder, 'landing'));
    await writeFile(join(folder, 'index.html'), APP);
    for (const [name, text] of Object.entries(files)) await writeFile(join(folder, name), text);
    const server = createFront({ staticDir: folder, bffUrl: null });
    const address = await listen(server);
    const { port } = new URL(address);
    return {
      address,
      landing: `app.localhost:${port}`,
      app: `localhost:${port}`,
      done: async () => {
        await close(server);
        await rm(folder, { recursive: true, force: true });
      },
    };
  };

  it('answers `/` with the first page in Vietnamese and `/en` and `/en/` in English, and `localhost` with the app as before', async () => {
    const t = await open({
      'landing/index.vi.html': '<p>vi</p>',
      'landing/index.en.html': '<p>en</p>',
      'landing/pages.json': '[""]',
    });
    try {
      expect(await pageWithHost(t.address, t.landing, '/')).toEqual({
        status: 200,
        type: 'text/html; charset=utf-8',
        text: '<p>vi</p>',
      });
      expect((await pageWithHost(t.address, t.landing, '/en')).text).toBe('<p>en</p>');
      expect((await pageWithHost(t.address, t.landing, '/en/')).text).toBe('<p>en</p>');
      expect((await pageWithHost(t.address, t.landing, '/?utm=x')).text).toBe('<p>vi</p>');
      for (const path of ['/', '/en', '/en/']) {
        expect((await pageWithHost(t.address, t.app, path)).text, path).toBe(APP);
        expect((await pageWithHost(t.address, `acme.localhost:1`, path)).text, path).toBe(APP);
      }
    } finally {
      await t.done();
    }
  });

  it('answers a slug the pages list as its page, in each language, and any other path as the app', async () => {
    const t = await open({
      'landing/index.vi.html': '<p>vi</p>',
      'landing/index.en.html': '<p>en</p>',
      'landing/prices.vi.html': '<p>giá</p>',
      'landing/prices.en.html': '<p>prices</p>',
      'landing/pages.json': '["","prices"]',
    });
    try {
      expect((await pageWithHost(t.address, t.landing, '/prices')).text).toBe('<p>giá</p>');
      expect((await pageWithHost(t.address, t.landing, '/en/prices')).text).toBe('<p>prices</p>');
      for (const path of ['/other', '/en/other', '/sign-up', '/login?client-code=acme']) {
        expect((await pageWithHost(t.address, t.landing, path)).text, path).toBe(APP);
      }
      // a slug is a page on the landing's name alone
      expect((await pageWithHost(t.address, t.app, '/prices')).text).toBe(APP);
    } finally {
      await t.done();
    }
  });

  it('answers the app where the build holds no page, no list, or a list that is no list of slugs', async () => {
    for (const list of [null, 'not json', '{"a":1}', '["", 3, "prices"]']) {
      const t = await open(list === null ? {} : { 'landing/pages.json': list });
      try {
        expect((await pageWithHost(t.address, t.landing, '/')).text, String(list)).toBe(APP);
        expect((await pageWithHost(t.address, t.landing, '/en')).text, String(list)).toBe(APP);
        expect((await pageWithHost(t.address, t.landing, '/prices')).text, String(list)).toBe(APP);
      } finally {
        await t.done();
      }
    }
  });

  it('serves a landing file by its own path, as any file of the build', async () => {
    const t = await open({ 'landing/index.vi.html': '<p>vi</p>' });
    try {
      expect((await pageWithHost(t.address, t.app, '/landing/index.vi.html')).text).toBe(
        '<p>vi</p>',
      );
    } finally {
      await t.done();
    }
  });
});

describe('the local front, as it serves the page for a body encoding', () => {
  const PAGE = '<!doctype html><html lang="en"><head><title>t</title></head><body></body></html>';
  const META = '<meta name="credo-body-encoding" content="on">';
  async function serving(html: string, bodyEncoding?: 'on' | 'off') {
    const folder = await mkdtemp(join(tmpdir(), 'credo-front-encoding-'));
    await writeFile(join(folder, 'index.html'), html);
    const server = createFront({
      staticDir: folder,
      bffUrl: null,
      ...(bodyEncoding ? { bodyEncoding } : {}),
    });
    const address = await listen(server);
    return {
      address,
      done: async () => {
        await close(server);
        await rm(folder, { recursive: true, force: true });
      },
    };
  }

  it('serves index.html with the meta first in the head when on, at every address that is the page', async () => {
    const on = await serving(PAGE, 'on');
    try {
      for (const path of ['/', '/index.html', '/login', '/no/such/page']) {
        const answer = await fetch(`${on.address}${path}`);
        expect(answer.headers.get('content-type'), path).toBe('text/html; charset=utf-8');
        expect(await answer.text(), path).toBe(PAGE.replace('<head>', `<head>${META}`));
      }
    } finally {
      await on.done();
    }
  });

  it('serves index.html byte for byte when off, or when none is named, though it has no head', async () => {
    for (const named of ['off', undefined] as const) {
      const off = await serving(named ? PAGE : '<div id="root"></div>', named);
      try {
        const answer = await fetch(`${off.address}/`);
        expect(await answer.text()).toBe(named ? PAGE : '<div id="root"></div>');
      } finally {
        await off.done();
      }
    }
  });

  it('answers 500 for a page with no head when on, and goes on serving', async () => {
    const on = await serving('<div id="root"></div>', 'on');
    try {
      expect((await fetch(`${on.address}/`)).status).toBe(500);
      expect((await fetch(`${on.address}/api/config`)).status).toBe(404);
    } finally {
      await on.done();
    }
  });
});

describe('the local front with no BFF', () => {
  it('serves the page and answers every /api call 404, as `pnpm fake` has nothing behind it', async () => {
    const alone = createFront({ staticDir: dir, bffUrl: null });
    const aloneUrl = await listen(alone);
    try {
      for (const method of ['GET', 'PUT']) {
        const answer = await fetch(`${aloneUrl}/api/config`, { method });
        expect(answer.status, method).toBe(404);
        expect(await answer.json()).toEqual({ error: 'No BFF here' });
      }
      expect(await (await fetch(`${aloneUrl}/`)).text()).toBe('<div id="root"></div>');
    } finally {
      await close(alone);
    }
  });
});

describe('the local front, given the local passkey', () => {
  const PAGE = '<!doctype html><html lang="en"><head><title>t</title></head><body></body></html>';
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const held = {
    id: Buffer.from('credential-id-0001').toString('base64url'),
    privateKey: pair.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    userHandle: Buffer.from('operator-1').toString('base64url'),
  };
  const META = `<meta name="credo-local-passkey" content="${held.id}">`;

  async function serving(
    html: string,
    localPasskey?: Parameters<typeof createFront>[0]['localPasskey'],
  ) {
    const folder = await mkdtemp(join(tmpdir(), 'credo-front-local-'));
    await writeFile(join(folder, 'index.html'), html);
    const server = createFront({
      staticDir: folder,
      bffUrl: null,
      ...(localPasskey ? { localPasskey } : {}),
    });
    const address = await listen(server);
    return {
      address,
      done: async () => {
        await close(server);
        await rm(folder, { recursive: true, force: true });
      },
    };
  }
  const post = (address: string, body: string) =>
    fetch(`${address}${LOCAL_PASSKEY_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });

  it('writes the meta naming the credential first in the head, at every address that is the page, and answers 500 for a page with no head', async () => {
    const local = await serving(PAGE, { held, origin: () => 'http://localhost:3180' });
    try {
      for (const path of ['/', '/index.html', '/operator', '/no/such/page']) {
        const answer = await fetch(`${local.address}${path}`);
        expect(await answer.text(), path).toBe(PAGE.replace('<head>', `<head>${META}`));
      }
    } finally {
      await local.done();
    }
    const headless = await serving('<div id="root"></div>', {
      held,
      origin: () => 'http://localhost:3180',
    });
    try {
      expect((await fetch(`${headless.address}/`)).status).toBe(500);
    } finally {
      await headless.done();
    }
  });

  it('answers the options’ challenge for the front’s origin, with the held id and user handle at counter 0, and refuses a body with no challenge', async () => {
    const local = await serving(PAGE, { held, origin: () => 'http://localhost:3180' });
    try {
      for (let again = 0; again < 2; again++) {
        const answer = await post(
          local.address,
          JSON.stringify({ challenge: 'Y2hhbGw', rpId: 'x' }),
        );
        expect(answer.status).toBe(200);
        const credential = (await answer.json()) as {
          id: string;
          response: { clientDataJSON: string; authenticatorData: string; userHandle: string };
        };
        expect(credential.id).toBe(held.id);
        expect(credential.response.userHandle).toBe(held.userHandle);
        expect(
          JSON.parse(Buffer.from(credential.response.clientDataJSON, 'base64url').toString()),
        ).toMatchObject({
          type: 'webauthn.get',
          challenge: 'Y2hhbGw',
          origin: 'http://localhost:3180',
        });
        // the counter is never moved on: bytes 33 to 36 of the authenticator data
        expect(
          Buffer.from(credential.response.authenticatorData, 'base64url').readUInt32BE(33),
        ).toBe(0);
      }
      for (const body of ['{}', '{"challenge":""}', 'not json', '']) {
        expect((await post(local.address, body)).status, body).toBe(400);
      }
    } finally {
      await local.done();
    }
  });

  it('Guard: a front without it writes no meta and signs nothing: its path is the page, as ever', async () => {
    const plain = await serving(PAGE);
    try {
      expect(await (await fetch(`${plain.address}/`)).text()).toBe(PAGE);
      const answer = await post(plain.address, JSON.stringify({ challenge: 'Y2hhbGw' }));
      expect(answer.status).toBe(200);
      expect(await answer.text()).toBe(PAGE);
    } finally {
      await plain.done();
    }
  });
});
