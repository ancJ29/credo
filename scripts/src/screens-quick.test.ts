import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readLambdaEnv } from '@credo/bff/env';
import { KINDS } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { buildBff as BuildBff } from '../../bff/src/server';
import {
  formsApart,
  formsOf,
  formsRefusal,
  frontHandler,
  inStepCommand,
  OLD_SERVER,
  passedOn,
  planCommand,
  planOf,
  questionOf,
  refusalOf,
  SERVER_CODE,
  servedCommit,
  SERVER_HOST,
  serverEnvironment,
  SITE_HOST,
} from './screens-quick';
import { redirectsFile } from './screens';

const SERVER = 'https://app.example.test';
const line = { name: 'review', env: 'fjord', check: 'quick' as const, server: SERVER };
const TIP = '1cabb11470'.padEnd(40, 'a');
const OTHER = 'abc0000000'.padEnd(40, 'b');
const yes = () => Promise.resolve(TIP);
const no = () => Promise.resolve(null);

describe('which check a push takes', () => {
  it('is quick where the line asks for it, the branch is on GitHub and the server runs its tip', async () => {
    expect(await planOf(line, yes, yes)).toEqual({
      check: 'quick',
      env: 'fjord',
      commit: TIP,
      said: 'check: quick, against the server of deploy/fjord',
    });
  });

  it('is look, said in one line, for a look line, no environment or no branch; no server is asked', async () => {
    const served = () => Promise.reject(new Error('asked'));
    for (const [given, onGitHub, why] of [
      [{ ...line, check: 'look' as const }, yes, 'the channel review takes it'],
      [{ ...line, env: null }, yes, 'names no environment'],
      [line, no, 'deploy/fjord is not on GitHub'],
    ] as const) {
      const plan = await planOf(given, onGitHub, served);
      expect([plan.check, plan.env, plan.commit], why).toEqual(['look', '', '']);
      expect(plan.said).toContain(why);
    }
    expect((await planOf({ ...line, server: null }, yes, served)).commit).toBe(TIP);
  });

  it('is refused while the server runs another commit than the branch’s tip', async () => {
    const plan = await planOf(line, yes, () => Promise.resolve(OTHER));
    expect(plan.refused).toBe(true);
    expect(plan.said).toBe(
      'refused: fjord serves abc000000 and deploy/fjord is at 1cabb1147: its deploy is under way or did not end green; publish at a new commit once it is green',
    );
  });

  it('is refused where the server’s page does not say its commit', async () => {
    const plan = await planOf(line, yes, no);
    expect(plan.refused).toBe(true);
    expect(plan.said).toBe(
      `refused: fjord's page did not say which commit it runs: publish again once ${SERVER}/index.html answers`,
    );
  });

  it('is written for the workflow, and a refusal or a call of another shape fails with its reason', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'credo-quick-plan-'));
    await writeFile(join(dir, 'list'), `review - ${SERVER} fjord quick\n`);
    const lines: string[] = [];
    let outputs = '';
    const io = {
      out: (text: string) => void lines.push(text),
      outputs: (text: string) => Promise.resolve(void (outputs += text)),
      onGitHub: yes,
      served: yes,
    };
    expect(await planCommand(['review', join(dir, 'list')], io)).toBe(0);
    expect(outputs).toBe(`check=quick\nenv=fjord\nserver_commit=${TIP}\n`);
    outputs = '';
    expect(await planCommand(['review', join(dir, 'list')], { ...io, served: no })).toBe(1);
    expect(lines.at(-1)).toMatch(/^refused: /);
    expect(outputs).toBe('');
    for (const args of [[], ['review'], ['review', 'a', 'b'], ['live', join(dir, 'list')]])
      expect(await planCommand(args, io)).toBe(1);
    expect(lines.at(-1)).toBe('error: no channel live is listed');
    await rm(dir, { recursive: true });
  });
});

describe('the commit the server’s page names', () => {
  const answer = (commit: string | null, ok = true) => ({
    ok,
    headers: new Headers(commit === null ? {} : { 'x-amz-meta-commit': commit }),
  });

  it('is read from its index.html, at once where it is there', async () => {
    const asked: string[] = [];
    const get = (url: string) => (asked.push(url), Promise.resolve(answer(TIP)));
    expect(await servedCommit(SERVER, get, no)).toBe(TIP);
    expect(asked).toEqual([`${SERVER}/index.html`]);
  });

  it('is asked three times, then null: no answer, a refusal, no header or a short one', async () => {
    for (const get of [
      () => Promise.reject(new Error('gone')),
      () => Promise.resolve(answer(TIP, false)),
      () => Promise.resolve(answer(null)),
      () => Promise.resolve(answer('1cabb1147')),
    ]) {
      let asked = 0;
      let paused = 0;
      const commit = await servedCommit(
        SERVER,
        () => (asked++, get()),
        () => Promise.resolve(paused++),
      );
      expect([commit, asked, paused]).toEqual([null, 3, 2]);
    }
  });

  it('is taken from a later try', async () => {
    const answers = [answer(null), answer(TIP)];
    const get = () => Promise.resolve(answers.shift() as ReturnType<typeof answer>);
    expect(await servedCommit(SERVER, get, () => Promise.resolve())).toBe(TIP);
  });
});

describe('the forms of the screens and the server', () => {
  const same = { customer: ['a'], order: ['a', 'b'], request: ['a'] };

  it('are read from the kinds of records, versions in their order', () => {
    expect(formsOf(KINDS).order.at(-1)).toBe(KINDS.order.forms.at(-1)?.version);
  });

  it('are in step where every kind’s newest is the same, whatever came before', () => {
    expect(formsApart(same, { ...same, order: ['b'] })).toBeNull();
  });

  it.each([
    ['newer', { ...same, order: ['a', 'b', 'c'] }, same, ['order']],
    ['newer', { ...same, round: ['a'] }, same, ['round']],
    ['older', same, { ...same, order: ['a', 'b', 'c'] }, ['order']],
    ['older', same, { ...same, round: ['a'] }, ['round']],
    ['apart', { ...same, order: ['a', 'x'] }, { ...same, order: ['a', 'y'] }, ['order']],
    [
      'apart',
      { ...same, order: ['a', 'b', 'c'] },
      { ...same, request: ['a', 'c'] },
      ['order', 'request'],
    ],
  ] as const)('are told as %s', (way, ours, theirs, kinds) => {
    expect(formsApart(ours, theirs)).toEqual({ way, kinds });
  });

  it('are refused in one sentence that says what to do', () => {
    const said = (way: 'newer' | 'older' | 'apart') =>
      formsRefusal({ way, kinds: ['order', 'request'] }, 'fjord', TIP);
    expect(said('newer')).toBe(
      "refused: the screens hold newer forms of order, request than fjord's server (1cabb1147): deploy the server first",
    );
    expect(said('older')).toBe(
      "refused: the screens hold older forms of order, request than fjord's server (1cabb1147): publish a commit that holds 1cabb1147",
    );
    expect(said('apart')).toBe(
      "refused: the screens and fjord's server (1cabb1147) hold forms of order, request that do not know each other: publish a commit that holds 1cabb1147",
    );
  });
});

describe('in step', () => {
  const trees = Object.fromEntries(SERVER_CODE.map((path) => [path, 't']));
  async function run(
    given: Partial<Parameters<typeof inStepCommand>[1]> = {},
    args = ['../older', TIP],
  ) {
    const lines: string[] = [];
    const status = await inStepCommand(args, {
      out: (text) => void lines.push(text),
      env: 'fjord',
      ours: { order: ['a'] },
      theirs: () => Promise.resolve({ order: ['a'] }),
      head: yes,
      trees: () => Promise.resolve(trees),
      ...given,
    });
    return { status, lines };
  }

  it('says the server code is the same, and ends green', async () => {
    expect(await run()).toEqual({
      status: 0,
      lines: ['server: fjord runs 1cabb1147, the same server code'],
    });
  });

  it('names the folders of other server code, which alone is no red', async () => {
    const held = { ...trees, 'bff/src': 'u', 'services/c-storage': 'u' };
    expect(
      await run({ trees: (checkout) => Promise.resolve(checkout === null ? trees : held) }),
    ).toEqual({
      status: 0,
      lines: [
        'server: fjord runs 1cabb1147, other server code (bff/src, services/c-storage): what is new there answers only once it is deployed',
      ],
    });
  });

  it('is red where a save would be refused for its form', async () => {
    const { status, lines } = await run({ ours: { order: ['a', 'b'] } });
    expect(status).toBe(1);
    expect(lines.at(-1)).toBe(
      "refused: the screens hold newer forms of order than fjord's server (1cabb1147): deploy the server first",
    );
  });

  it('is refused where the older checkout is at another commit than the server’s', async () => {
    expect(await run({ head: () => Promise.resolve(OTHER) })).toEqual({
      status: 1,
      lines: ["error: the older checkout is at abc000000, not at the server's 1cabb1147"],
    });
  });

  it('fails on a call of another shape', async () => {
    for (const [given, args] of [
      [{}, []],
      [{}, ['../older']],
      [{}, ['../older', '']],
      [{}, ['../older', TIP, 'x']],
      [{ env: undefined }, ['../older', TIP]],
    ] as const) {
      const { status, lines } = await run(given, [...args]);
      expect(status).toBe(1);
      expect(lines[0]).toContain('usage: SERVER_ENV');
    }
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
