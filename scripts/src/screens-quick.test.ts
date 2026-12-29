import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readLambdaEnv } from '@credo/bff/env';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { buildBff as BuildBff } from '../../bff/src/server';
import {
  frontHandler,
  OLD_SERVER,
  passedOn,
  planCommand,
  planOf,
  questionOf,
  refusalOf,
  SERVER_HOST,
  serverEnvironment,
  SITE_HOST,
} from './screens-quick';
import { redirectsFile } from './screens';

const line = { name: 'review', env: 'ridge', check: 'quick' as const };
const yes = () => Promise.resolve(true);
const no = () => Promise.resolve(false);

describe('which check a push takes', () => {
  it('is quick where the line asks for it and the environment’s branch is on GitHub', async () => {
    expect(await planOf(line, yes)).toEqual({
      check: 'quick',
      env: 'ridge',
      said: 'check: quick, against the server of deploy/ridge',
    });
  });

  it('is look, said in one line, for a look line, no environment or no branch', async () => {
    for (const [given, onGitHub, why] of [
      [{ ...line, check: 'look' as const }, yes, 'the channel review takes it'],
      [{ ...line, env: null }, yes, 'names no environment'],
      [line, no, 'deploy/ridge is not on GitHub'],
    ] as const) {
      const plan = await planOf(given, onGitHub);
      expect([plan.check, plan.env], why).toEqual(['look', '']);
      expect(plan.said).toContain(why);
    }
  });

  it('is written for the workflow, and a call of another shape fails with its reason', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'credo-quick-plan-'));
    await writeFile(join(dir, 'list'), 'review - - ridge quick\n');
    const lines: string[] = [];
    let outputs = '';
    const io = {
      out: (text: string) => void lines.push(text),
      outputs: (text: string) => Promise.resolve(void (outputs += text)),
      onGitHub: yes,
    };
    expect(await planCommand(['review', join(dir, 'list')], io)).toBe(0);
    expect(outputs).toBe('check=quick\nenv=ridge\n');
    for (const args of [[], ['review'], ['review', 'a', 'b'], ['live', join(dir, 'list')]])
      expect(await planCommand(args, io)).toBe(1);
    expect(lines.at(-1)).toBe('error: no channel live is listed');
    await rm(dir, { recursive: true });
  });
});

describe('the older server', () => {
  const activity = {
    audit: { url: 'http://127.0.0.1:1', key: 'a' },
    storage: {
      baseUrl: 'http://127.0.0.1:2',
      internalAccessKey: 'i',
      serviceCode: 's',
      accessKey: 'k',
    },
  };
  /** The browser's question, put to a BFF built as the check builds the older one. */
  async function answered(env: Record<string, string>) {
    const { buildBff } = (await import(
      new URL('../../bff/src/server.ts', import.meta.url).href
    )) as { buildBff: typeof BuildBff };
    const app = buildBff(readLambdaEnv(env), { logger: false });
    const { url, init } = questionOf('', 'door');
    const reply = await app.inject({ method: 'OPTIONS', url, headers: init.headers });
    await app.close();
    return refusalOf({ headers: new Headers(reply.headers as Record<string, string>) });
  }

  it('started by the Lambda’s variables, gives the screens’ name its permission', async () => {
    expect(await answered(serverEnvironment(activity, 'door'))).toBeNull();
  });

  it('that judges no address is told from its answer, in words that say to deploy it', async () => {
    const { ORIGINS_BUCKET: _none, ...before } = serverEnvironment(activity, 'door');
    expect(await answered(before)).toBe(OLD_SERVER);
    expect(OLD_SERVER).toBe(
      'the environment runs a server from before the allowed addresses: deploy it first',
    );
  });
});

describe('the front', () => {
  let dir: string;
  const open: Server[] = [];
  let port: number;
  const listen = async (server: Server) => {
    open.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return (server.address() as AddressInfo).port;
  };

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'credo-quick-front-'));
    await mkdir(join(dir, 'assets'));
    await writeFile(join(dir, 'index.html'), 'the page');
    await writeFile(join(dir, 'assets', 'app.js'), 'code');
    await writeFile(join(dir, 'assets', 'x.bin'), 'bytes');
    const bff = await listen(
      createServer((incoming, outgoing) => {
        const chunks: Buffer[] = [];
        incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
        incoming.on('end', () => {
          outgoing.writeHead(201, { 'access-control-allow-origin': 'https://review.test' });
          outgoing.end(
            [
              incoming.method,
              incoming.url,
              incoming.headers['x-front-door-key'],
              incoming.headers['origin'],
              Buffer.concat(chunks).toString(),
            ].join(' '),
          );
        });
      }),
    );
    port = await listen(
      createServer(
        frontHandler({
          folder: dir,
          passed: passedOn(redirectsFile('https://operator.test')),
          bffUrl: `http://127.0.0.1:${bff}`,
          doorKey: 'door',
        }),
      ),
    );
  });
  afterAll(async () => {
    for (const server of open) server.close();
    await rm(dir, { recursive: true, force: true });
  });

  const call = (host: string, path: string, method = 'GET', body = '', at = () => port) =>
    new Promise<{
      status: number;
      body: string;
      allow: string | undefined;
      type: string | undefined;
    }>((resolve, reject) => {
      const sent = request(
        { port: at(), host: '127.0.0.1', path, method, headers: { host, origin: 'o' } },
        (answer) => {
          let text = '';
          answer.on('data', (chunk) => (text += chunk));
          answer.on('end', () =>
            resolve({
              status: answer.statusCode as number,
              body: text,
              allow: answer.headers['access-control-allow-origin'],
              type: answer.headers['content-type'],
            }),
          );
        },
      );
      sent.on('error', reject);
      sent.end(body);
    });

  it('passes the server’s name’s calls on with the door’s key and hands the answer back whole', async () => {
    expect(await call(SERVER_HOST, '/api/request', 'POST', 'sealed')).toEqual({
      status: 201,
      body: 'POST /api/request door o sealed',
      allow: 'https://review.test',
    });
    expect((await call(SERVER_HOST, '/api/request', 'OPTIONS')).status).toBe(201);
  });

  it('passes on the pictures and the manifest of the screens’ name, as `_redirects` says', async () => {
    expect(passedOn(redirectsFile('https://operator.test'))).toEqual([
      '/api/pictures/',
      '/api/manifest/',
    ]);
    expect((await call(SITE_HOST, '/api/manifest/demo?v=1')).body).toContain(
      '/api/manifest/demo?v=1',
    );
  });

  it('serves the screens’ files and, for a path with no file, the page as `_redirects` does', async () => {
    expect((await call(SITE_HOST, '/assets/app.js')).body).toBe('code');
    expect((await call(SITE_HOST, '/assets/x.bin')).body).toBe('bytes');
    expect((await call(SITE_HOST, '/login?client-code=demo')).body).toBe('the page');
    expect(await call(SITE_HOST, '/favicon.ico')).toMatchObject({
      status: 200,
      body: 'the page',
      type: 'text/html; charset=utf-8',
    });
    expect((await call(SITE_HOST, '/../../x.js')).status).toBe(404);
  });

  it('answers nothing else: another name, or a page asked of the server’s', async () => {
    expect((await call('other.test', '/')).status).toBe(404);
    expect((await call(SERVER_HOST, '/')).status).toBe(404);
  });

  it('answers 502 where the server is not there', async () => {
    const gone = await listen(
      createServer(
        frontHandler({ folder: dir, passed: [], bffUrl: 'http://127.0.0.1:1', doorKey: 'door' }),
      ),
    );
    expect((await call(SERVER_HOST, '/api/request', 'GET', '', () => gone)).status).toBe(502);
  });
});
