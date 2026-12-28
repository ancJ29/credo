import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { signUrl } from '@credo/bff/photo-store';
import { BUCKET, type PicturesIo, runPictures } from './pictures';

const KEY_ID = 'stand-in-id';
const SECRET = 'stand-in-secret';
const sumOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** What a case makes the stand-in do to a request before its own answer: a status with an error code, the
 * connection dropped, or the answer cut short. */
type Fault = { status: number; code?: string; stored?: boolean } | 'drop' | 'cut' | undefined;

let server: Server;
let endpoint: string;
let objects: Map<string, Buffer>;
let asked: string[];
let fault: (method: string, sum: string) => Fault;
let root: string;

const body = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

/** Whether the address is one the stand-in's key signed for this request. */
function signed(request: IncomingMessage, url: URL) {
  const query = url.searchParams;
  const at = (query.get('X-Amz-Date') as string).replace(
    /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,
    '$1-$2-$3T$4:$5:$6Z',
  );
  const names = (query.get('X-Amz-SignedHeaders') as string).split(';');
  const headers = Object.fromEntries(
    names.filter((name) => name !== 'host').map((name) => [name, request.headers[name] as string]),
  );
  const expected = signUrl({
    method: request.method as 'PUT',
    url: `http://${request.headers.host}${url.pathname}`,
    accessKeyId: KEY_ID,
    secretAccessKey: SECRET,
    region: 'auto',
    now: new Date(at),
    expiresSeconds: Number(query.get('X-Amz-Expires')),
    ...(names.length > 1 ? { headers: headers as never } : {}),
  });
  return expected === `http://${request.headers.host}${request.url}`;
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url as string, 'http://bucket');
  const [, bucket, sum = ''] = url.pathname.split('/');
  const method = request.method as string;
  const answer = (status: number, code?: string) => {
    response.writeHead(status);
    response.end(code ? `<Error><Code>${code}</Code></Error>` : undefined);
  };
  if (bucket !== BUCKET || !signed(request, url)) return answer(403, 'AccessDenied');
  const bytes = method === 'PUT' ? await body(request) : undefined;
  asked.push(`${method} ${sum}`);
  const wanted = fault(method, sum);
  if (wanted === 'drop') return void request.socket.destroy();
  if (wanted === 'cut') {
    response.writeHead(200, { 'content-length': '1000' });
    return void response.write('short', () => request.socket.destroy());
  }
  if (wanted) {
    if (wanted.stored) objects.set(sum, bytes as Buffer);
    return answer(wanted.status, wanted.code);
  }
  if (bytes) {
    if (request.headers['content-md5'] !== createHash('md5').update(bytes).digest('base64'))
      return answer(400, 'BadDigest');
    if (request.headers['if-none-match'] === '*' && objects.has(sum))
      return answer(412, 'PreconditionFailed');
    objects.set(sum, bytes);
    return answer(200);
  }
  const held = objects.get(sum);
  if (!held) return answer(404, 'NoSuchKey');
  response.writeHead(200, { 'content-length': String(held.length) });
  response.end(method === 'GET' ? held : undefined);
}

beforeEach(async () => {
  objects = new Map();
  asked = [];
  fault = () => undefined;
  root = mkdtempSync(join(tmpdir(), 'pictures-'));
  server = createServer((request, response) => void handle(request, response));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
  rmSync(root, { recursive: true, force: true });
});

const at = (name: string) => `walk/specs/a.spec.ts-snapshots/${name}.png`;
const contentOf = (name: string) => Buffer.from(`picture ${name}`);
const sum = (name: string) => sumOf(contentOf(name));
const store = (name: string, content = contentOf(name)) => objects.set(sum(name), content);
const write = (path: string, content: Buffer) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
/** The pictures of these names written under the root, and the list that names them. */
function listed(...names: string[]) {
  const lines = names.map((name) => {
    write(at(name), contentOf(name));
    return `${sum(name)}  ${at(name)}\n`;
  });
  writeFileSync(join(root, 'list'), lines.join(''));
}
const many = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`);

/** One run of the command, which never prints the key, a signed address or the bucket's address. */
async function run(act: string, env: PicturesIo['env'] = {}, argv?: string[]) {
  const lines: string[] = [];
  const waits: number[] = [];
  const code = await runPictures(argv ?? [act, '--list', join(root, 'list'), '--root', root], {
    env: {
      PICTURES_ENDPOINT: `${endpoint}/`,
      PICTURES_KEY_ID: KEY_ID,
      PICTURES_KEY_SECRET: SECRET,
      ...env,
    },
    out: (line) => lines.push(line),
    err: (line) => lines.push(line),
    now: () => Date.UTC(2026, 11, 28),
    wait: (ms) => Promise.resolve(void waits.push(ms)),
  });
  const output = lines.join('\n');
  expect(output).not.toContain(SECRET);
  expect(output).not.toContain('X-Amz-');
  expect(output).not.toContain(endpoint);
  return { code, lines, output, waits };
}
const methods = () => asked.map((line) => line.split(' ')[0]).sort();

describe('pictures send', () => {
  it('sends what the bucket lacks, by its sum alone, and sends nothing a second time', async () => {
    listed('one', 'two');
    store('two');
    const first = await run('send');
    expect(first.lines).toEqual(['== pictures: 2 of 2 in the store (1 sent now)']);
    expect(first.code).toBe(0);
    expect(objects.get(sum('one'))).toEqual(contentOf('one'));
    expect(methods()).toEqual(['HEAD', 'HEAD', 'PUT']);
    expect((await run('send')).output).toBe('== pictures: 2 of 2 in the store (0 sent now)');
  });

  it('sends one object once for two names of the same picture, and counts both', async () => {
    listed('one');
    write(at('same'), contentOf('one'));
    writeFileSync(join(root, 'list'), `${sum('one')}  ${at('same')}\n`, { flag: 'a' });
    const sent = await run('send');
    expect(sent.output).toBe('== pictures: 2 of 2 in the store (1 sent now)');
    expect(methods()).toEqual(['HEAD', 'PUT']);
  });

  it('says how far it is every 250 objects', async () => {
    const names = many(251);
    listed(...names);
    names.forEach((name) => store(name));
    const { lines } = await run('send');
    expect(lines).toEqual([
      '== pictures: 250 of 251 objects',
      '== pictures: 251 of 251 in the store (0 sent now)',
    ]);
  });

  // a locked object's second write answers 409 whatever it is asked; an unlocked one's 412
  it.each([
    [409, 'ObjectLockedByBucketPolicy'],
    [412, 'PreconditionFailed'],
    [400, 'BadDigest'],
  ])(
    'reads a send refused with %i %s as already there where the picture is there after it',
    async (status, code) => {
      listed('one');
      fault = (method) => (method === 'PUT' ? { status, code, stored: true } : undefined);
      const sent = await run('send');
      expect(sent.output).toBe('== pictures: 1 of 1 in the store (0 sent now)');
      expect(sent.code).toBe(0);
      expect(methods()).toEqual(['HEAD', 'HEAD', 'PUT']);
    },
  );

  it.each([
    [409, 'ObjectLockedByBucketPolicy'],
    [412, 'PreconditionFailed'],
  ])(
    'is red, naming the picture, the status and the code, where a send refused %i %s left nothing',
    async (status, code) => {
      listed('one', 'two');
      store('two');
      fault = (method) => (method === 'PUT' ? { status, code } : undefined);
      const sent = await run('send');
      expect(sent.lines).toEqual([
        `== ${at('one')}: the send answered ${status} ${code}, and the picture is not in the store`,
        '== pictures: red: 1 failed; 1 of 2 in the store (0 sent now)',
      ]);
      expect(sent.code).toBe(1);
    },
  );

  it('stops on a refused key, saying so', async () => {
    listed(...many(40));
    const { code, lines } = await run('send', { PICTURES_KEY_SECRET: 'another' });
    expect(code).toBe(1);
    expect(lines.at(-1)).toBe(
      '== pictures: red: the key is refused; 0 of 40 in the store (0 sent now)',
    );
    expect(lines[0]).toContain('the store refuses the key: HEAD answered 403');
    expect(lines.length).toBeLessThan(20);
  });

  it('stops too where the key may read and not write', async () => {
    listed('one');
    fault = (method) => (method === 'PUT' ? { status: 403, code: 'AccessDenied' } : undefined);
    const { lines } = await run('send');
    expect(lines[0]).toContain('the send answered 403 AccessDenied');
    expect(lines.at(-1)).toContain('the key is refused');
  });

  it('is red on another answer to the question, and on an object of another length', async () => {
    listed('one', 'two');
    store('two', Buffer.from('cut'));
    fault = (_, asks) => (asks === sum('one') ? { status: 400 } : undefined);
    const { code, output } = await run('send');
    expect(code).toBe(1);
    expect(output).toContain(`== ${at('one')}: HEAD answered 400`);
    expect(output).toContain(`== ${at('two')}: in the store with another length than the picture`);
    expect(methods()).not.toContain('PUT');
  });

  it('never sends a picture that is missing or altered here', async () => {
    listed('one', 'two');
    rmSync(join(root, at('one')));
    writeFileSync(join(root, at('two')), 'other');
    const { code, output } = await run('send');
    expect(code).toBe(1);
    expect(output).toContain(`== ${at('one')}: missing here, so not sent`);
    expect(output).toContain(`== ${at('two')}: altered here, so not sent`);
    expect(asked).toEqual([]);
  });

  it('tries a dropped connection and a 5xx again, and is red when every try fails', async () => {
    listed('one');
    let tries = 0;
    fault = (method) => {
      if (method !== 'PUT') return undefined;
      tries += 1;
      return tries === 1 ? 'drop' : tries === 2 ? { status: 503 } : undefined;
    };
    const mended = await run('send');
    expect(mended.output).toBe('== pictures: 1 of 1 in the store (1 sent now)');
    expect(mended.waits).toEqual([500, 1000]);
    objects.clear();
    fault = (method) => (method === 'PUT' ? { status: 500, code: 'InternalError' } : undefined);
    const failed = await run('send');
    expect(failed.code).toBe(1);
    expect(failed.waits).toEqual([500, 1000, 1500]);
    expect(failed.output).toContain('the send answered 500 InternalError');
    fault = () => 'drop';
    expect((await run('send')).output).toMatch(/HEAD answered no answer \(\w+\)/);
  });

  it('names a failure that has no code by its kind, never by its message', async () => {
    listed('one');
    const { output } = await run('send', { PICTURES_ENDPOINT: 'ftp://account.invalid' });
    expect(output).toContain('HEAD answered no answer (TypeError)');
    expect(output).not.toContain('account.invalid');
  });
});

describe('pictures fetch', () => {
  it('brings what the folder lacks or holds altered, and leaves the rest', async () => {
    listed('one', 'two', 'three');
    ['one', 'two', 'three'].forEach((name) => store(name));
    rmSync(join(root, 'walk'), { recursive: true });
    write(at('two'), contentOf('two'));
    write(at('three'), Buffer.from('other'));
    const { code, output } = await run('fetch');
    expect(output).toBe('== pictures: 3 of 3 here (2 fetched now)');
    expect(code).toBe(0);
    expect(readFileSync(join(root, at('three')))).toEqual(contentOf('three'));
    expect(methods()).toEqual(['GET', 'GET']);
  });

  it('is red, naming each, on a picture missing, altered or cut short in the store, and writes none', async () => {
    const names = ['gone', 'changed', 'short', 'odd'];
    listed(...names);
    store('changed', Buffer.from('other'));
    rmSync(join(root, 'walk'), { recursive: true });
    fault = (_, asks) =>
      asks === sum('short') ? 'cut' : asks === sum('odd') ? { status: 400 } : undefined;
    const { code, output } = await run('fetch');
    expect(code).toBe(1);
    expect(output).toContain(`== ${at('gone')}: missing from the store`);
    expect(output).toContain(`== ${at('changed')}: altered in the store: another sum`);
    expect(output).toMatch(new RegExp(`== ${at('short')}: GET answered no answer \\(\\w+\\)`));
    expect(output).toContain(`== ${at('odd')}: GET answered 400`);
    expect(output).toContain('== pictures: red: 4 failed; 0 of 4 here (0 fetched now)');
    for (const name of names) expect(() => readFileSync(join(root, at(name)))).toThrow();
  });

  it('stops on a refused key, saying so', async () => {
    listed('one');
    rmSync(join(root, 'walk'), { recursive: true });
    const { code, output } = await run('fetch', { PICTURES_KEY_ID: 'another' });
    expect(code).toBe(1);
    expect(output).toContain('the store refuses the key: GET answered 403 AccessDenied');
    expect(output).toContain('== pictures: red: the key is refused');
  });
});

describe('pictures check', () => {
  it('holds the folder to the list, with no key and no request', async () => {
    listed('one', 'two');
    const env = { PICTURES_KEY_ID: '', PICTURES_KEY_SECRET: undefined };
    expect((await run('check', env)).output).toBe('== pictures: 2 of 2 as the list says');
    rmSync(join(root, at('one')));
    writeFileSync(join(root, at('two')), 'other');
    const { code, lines } = await run('check', env);
    expect(code).toBe(1);
    expect(lines).toEqual([
      `== missing: ${at('one')}`,
      `== altered: ${at('two')}`,
      '== pictures: red: 2 of 2 missing or altered',
    ]);
    expect(asked).toEqual([]);
  });

  it('runs as its own entry', async () => {
    listed('one');
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        ...['--import', 'tsx', 'src/pictures-main.ts', 'check'],
        ...['--list', join(root, 'list'), '--root', root],
      ],
      { cwd: fileURLToPath(new URL('..', import.meta.url)) },
    );
    expect(stdout).toBe('== pictures: 1 of 1 as the list says\n');
  });
});

describe('pictures, refused before anything is read or sent', () => {
  it.each([
    [[]],
    [['drop', '--list', 'l', '--root', 'r']],
    [['send', '--root', 'r', '--list', 'l']],
    [['send', '--list', 'l', '--root']],
    [['send', '--list', 'l', '--root', 'r', 'more']],
  ])('a call it cannot read: %j', async (argv) => {
    const { code, output } = await run('', {}, argv);
    expect(code).toBe(2);
    expect(output).toContain('usage: pictures');
  });

  it.each([
    [undefined, 'cannot be read'],
    ['', 'names no picture'],
    [`${'a'.repeat(64)} one-space.png\n`, 'line 1 of the list'],
    [`${'a'.repeat(64)}  /etc/out.png\n`, 'line 1 of the list'],
    [`${'a'.repeat(64)}  in.png\n${'a'.repeat(64)}  walk/../../out.png\n`, 'line 2 of the list'],
  ])('a list of %j', async (text, said) => {
    if (text !== undefined) writeFileSync(join(root, 'list'), text);
    const { code, output } = await run('send');
    expect(code).toBe(2);
    expect(output).toContain(said);
  });

  it('a value that is not there, each named, and an address that is none', async () => {
    listed('one');
    const none = await run('send', { PICTURES_ENDPOINT: '', PICTURES_KEY_SECRET: undefined });
    expect(none.code).toBe(1);
    expect(none.output).toBe(
      '== pictures: red: no value for PICTURES_ENDPOINT, PICTURES_KEY_SECRET',
    );
    const bad = await run('fetch', { PICTURES_ENDPOINT: 'not an address' });
    expect(bad.output).toBe('== pictures: red: PICTURES_ENDPOINT is not an address');
    expect(asked).toEqual([]);
  });
});
