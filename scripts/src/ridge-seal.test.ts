import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  scramble,
  scrambleJson,
  TUNNEL_TYPE,
  tunnelRequestSchema,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRidge } from './ridge';
import { sealedFetch } from './ridge-seal';

type Seen = { url: string; headers: IncomingMessage['headers']; sealed: Buffer; call: unknown };
let dir: string;
let server: Server;
let base: string;
let seen: Seen[] = [];
/** What the stand-in edge does with the next call: answers as the tunnel, or as it is told. */
let mode: 'tunnel' | 'door' | 'garbled' | 'gzipped' | 'cut' = 'tunnel';
/** What a `gzipped` answer holds: long enough that the BFF gzips it before the seal. */
const LONG = JSON.stringify({ names: Array(200).fill('Nguyễn Thị Mai Linh') });

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-ridge-seal-test-'));
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      void (async () => {
        const sealed = Buffer.concat(chunks);
        if (request.url !== '/api/request') {
          seen.push({
            url: request.url ?? '',
            headers: request.headers,
            sealed,
            call: request.method,
          });
          response.writeHead(200, { 'content-type': 'image/png', 'x-plain': 'yes' });
          response.end('the picture');
          return;
        }
        const call = await unscrambleJson(sealed);
        seen.push({ url: request.url ?? '', headers: request.headers, sealed, call });
        if (mode === 'door') {
          response.writeHead(403, { 'content-type': 'application/json', 'x-door': 'closed' });
          response.end('{"error":"Forbidden"}');
        } else if (mode === 'garbled') {
          response.writeHead(200);
          response.end('not sealed');
        } else if (mode === 'gzipped' || mode === 'cut') {
          const answer = { status: 200, type: 'application/json', text: LONG };
          const packed = gzipSync(JSON.stringify(answer));
          const sent = mode === 'cut' ? packed.subarray(0, packed.length - 9) : packed;
          response.writeHead(200, { 'content-type': TUNNEL_TYPE });
          response.end(Buffer.from(await scramble(sent, new Uint8Array(16))));
        } else {
          const text = JSON.stringify({ echoed: (call as TunnelRequest).path });
          const answer = { status: 201, type: 'application/json', text };
          response.writeHead(200, { 'content-type': TUNNEL_TYPE, 'cache-control': 'no-store' });
          response.end(Buffer.from(await scrambleJson(answer, new Uint8Array(16))));
        }
      })();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((done) => server.close(done));
  await rm(dir, { recursive: true, force: true });
});

/** The verb as ops/lib.sh runs it. */
async function seal(argv: string[], stdin?: string | (() => Promise<string>), useFetch = true) {
  const out: string[] = [];
  const err: string[] = [];
  const status = await runRidge(
    ['seal', ...argv],
    {},
    {
      out: (line) => void out.push(line),
      show: () => undefined,
      err: (line) => void err.push(line),
      ...(useFetch ? { fetch } : {}),
      ...(stdin === undefined
        ? {}
        : { stdin: typeof stdin === 'string' ? () => Promise.resolve(stdin) : stdin }),
    },
  );
  const files = { headers: join(dir, 'h.txt'), body: join(dir, 'b.txt') };
  return { status, out, err, files };
}
const read = (file: string) => readFile(file, 'utf8');
const to = (method: string, path: string, root = base) => [
  method,
  path,
  root,
  join(dir, 'h.txt'),
  join(dir, 'b.txt'),
];

describe('ridge seal, which makes one call as a page does when the body encoding is on', () => {
  it('seals the call, sends the outer headers given, and writes the inner status, the outer headers and the inner text', async () => {
    seen = [];
    mode = 'tunnel';
    const keys = join(dir, 'keys.txt');
    await writeFile(keys, 'X-Front-Door-Key: door-key-1\n\nnot a header line\n');
    const ran = await seal(
      [
        ...to('post', '/api/auth/sign-in', `${base}/`),
        '--header',
        'X-Client-Code=acme',
        '--header',
        'x-device-id=check-1',
        '--header',
        'x-extra=one=two',
        '--header',
        'content-type=application/json',
        '--header-file',
        keys,
      ],
      '{"name":"root","password":"p w"}\n',
    );

    expect(ran.status).toBe(0);
    expect(ran.out).toEqual(['201']);
    expect(await read(ran.files.body)).toBe('{"echoed":"/api/auth/sign-in"}');
    expect(await read(ran.files.headers)).toContain('cache-control: no-store');
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe('/api/request');
    expect(seen[0].headers['content-type']).toBe(TUNNEL_TYPE);
    expect(seen[0].headers['x-front-door-key']).toBe('door-key-1');
    expect(seen[0].headers['x-extra']).toBe('one=two');
    expect(seen[0].headers['x-client-code']).toBeUndefined();
    expect(seen[0].sealed.toString('latin1')).not.toContain('sign-in');
    expect(tunnelRequestSchema.parse(seen[0].call)).toEqual({
      method: 'POST',
      path: '/api/auth/sign-in',
      headers: { 'x-client-code': 'acme', 'x-device-id': 'check-1' },
      body: { name: 'root', password: 'p w' },
    });
  });

  it('sends a call with no body when the standard input is empty or absent, by the global fetch when none is given', async () => {
    seen = [];
    mode = 'tunnel';
    for (const stdin of ['', undefined]) {
      const ran = await seal(to('GET', '/api/config'), stdin, false);
      expect(ran.out).toEqual(['201']);
    }
    expect(seen.map((one) => tunnelRequestSchema.parse(one.call))).toEqual([
      { method: 'GET', path: '/api/config', headers: {} },
      { method: 'GET', path: '/api/config', headers: {} },
    ]);
  });

  it('writes an outer answer that is not 200 as it came, the status the door gave', async () => {
    mode = 'door';
    const ran = await seal(to('GET', '/api/config'), '');

    expect(ran.out).toEqual(['403']);
    expect(await read(ran.files.body)).toBe('{"error":"Forbidden"}');
    expect(await read(ran.files.headers)).toContain('x-door: closed');
  });

  it('answers 000 with nothing written for a body that does not open, and for an address nobody answers', async () => {
    mode = 'garbled';
    const garbled = await seal(to('GET', '/api/config'), '');
    expect(garbled.out).toEqual(['000']);
    expect(garbled.err).toEqual(['seal: the answer did not open']);
    expect(await read(garbled.files.body)).toBe('');

    const refused = await seal(to('GET', '/api/config', 'http://127.0.0.1:9'), '');
    expect(refused.status).toBe(0);
    expect(refused.out).toEqual(['000']);
    expect(await read(refused.files.body)).toBe('');
    expect(await read(refused.files.headers)).toBe('');
  });

  it('writes the text of an answer gzipped before the seal as it was, and answers 000 for one whose gzip is cut short', async () => {
    mode = 'gzipped';
    const ran = await seal(to('GET', '/api/customers'), '');
    expect(ran.out).toEqual(['200']);
    expect(await read(ran.files.body)).toBe(LONG);

    mode = 'cut';
    const cut = await seal(to('GET', '/api/customers'), '');
    expect(cut.out).toEqual(['000']);
    expect(cut.err).toEqual(['seal: the answer did not open']);
    expect(await read(cut.files.body)).toBe('');
  });

  it('refuses, sending nothing, a missing argument, an option it does not know, a pair with no name, a body that is no JSON and a path that is no call of the tunnel', async () => {
    seen = [];
    mode = 'tunnel';
    const bad: [string[], string][] = [
      [['GET', '/api/config'], ''],
      [[...to('GET', '/api/config'), '--nope', 'x'], ''],
      [[...to('GET', '/api/config'), '--header', '=x'], ''],
      [[...to('GET', '/api/config'), '--header', 'novalue'], ''],
      [[...to('GET', '/api/config'), '--header'], ''],
      [[...to('GET', '/api/config'), '--header-file'], ''],
      [to('GET', '/api/config'), '{not json'],
      [to('GET', '/elsewhere'), ''],
      [to('GET', '/api/request'), ''],
    ];
    for (const [argv, stdin] of bad) {
      const ran = await seal(argv, stdin);
      expect(ran.status, argv.join(' ')).toBe(2);
      expect(ran.out).toEqual([]);
    }
    expect(seen).toHaveLength(0);
  });

  it('sends a call shared names plain as it is, every header given plain, and writes its answer as it came', async () => {
    seen = [];
    mode = 'tunnel';
    for (const path of ['/api/pictures/acme/logo?v=2', '/api/manifest/acme']) {
      const ran = await seal(
        [...to('get', path), '--header', 'x-client-code=acme', '--header', 'x-extra=one'],
        '',
      );
      expect(ran.out).toEqual(['200']);
      expect(await read(ran.files.body)).toBe('the picture');
      expect(await read(ran.files.headers)).toContain('x-plain: yes');
    }
    expect(seen.map((one) => [one.url, one.call, one.headers['x-client-code']])).toEqual([
      ['/api/pictures/acme/logo?v=2', 'GET', 'acme'],
      ['/api/manifest/acme', 'GET', 'acme'],
    ]);
  });

  it('seals what only looks like a plain route: another method, a missing part, a longer path', async () => {
    seen = [];
    mode = 'tunnel';
    for (const [method, path] of [
      ['POST', '/api/pictures/acme/logo'],
      ['GET', '/api/pictures/acme'],
      ['GET', '/api/manifest/acme/more'],
    ]) {
      expect((await seal(to(method, path), '')).out).toEqual(['201']);
    }
    expect(seen.map((one) => one.url)).toEqual(Array(3).fill('/api/request'));
  });

  it('answers 000 for a plain call nobody answers, a plain call sent whatever the standard input holds', async () => {
    const down = await seal(to('GET', '/api/manifest/acme', 'http://127.0.0.1:9'), '');
    expect(down.out).toEqual(['000']);
    expect(await read(down.files.headers)).toBe('');
    seen = [];
    await seal(to('GET', '/api/manifest/acme'), 'text');
    expect(seen).toHaveLength(1);
  });

  it('never reads the standard input of a plain call, so one that would fail is no failure', async () => {
    seen = [];
    mode = 'tunnel';
    const ran = await seal(to('GET', '/api/manifest/acme'), () =>
      Promise.reject(new Error('the standard input was read')),
    );
    expect(ran.status).toBe(0);
    expect(ran.out).toEqual(['200']);
    expect(seen).toHaveLength(1);
  });
});

describe('one sealed call by `sealedFetch`, which `pnpm seed` and `pnpm measure` read the app through', () => {
  it('opens an answer gzipped before the seal, and answers null for one whose gzip is cut short', async () => {
    const asked = () =>
      sealedFetch(fetch, base, 'GET', '/api/customers', '', [], AbortSignal.timeout(5_000));
    mode = 'gzipped';
    expect(await asked()).toMatchObject({ status: 200, text: LONG });
    mode = 'cut';
    expect(await asked()).toBeNull();
  });
});
