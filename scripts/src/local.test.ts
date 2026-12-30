import { existsSync, readFileSync, rmSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { buildApp } from '@credo/bff';
import { newId } from '@credo/bff/ids';
import { createActivityClient, passwordIsValid, recordKeys } from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { listClients } from '@credo/bff/clients';
import { type RunningAudit, startAudit } from '@credo/bff/tests/audit';
import { buildAudit } from '@credo/bff/tests/build';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Handle,
  LOCAL_PORTS,
  type LocalIo,
  type LocalPaths,
  localPaths,
  runLocal,
  writeHandle,
} from './local';
import { LOCAL_ROOT_PASSWORD } from './local-companies';
import { FORGETTING_SINK } from './running/photo-store';
import { freePort, freePorts, type Started, startProcess } from './running/processes';
import type { StartedStack, StartOptions } from './stack';
import { until } from './until-support';

// Root ignores a folder's permission bits (act runs as root), so a removal that must fail is refused
// here, at the one path the case names, and passes through for every other.
const refusedRemoval = vi.hoisted(() => ({ path: null as string | null }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...real,
    rm: (path: Parameters<typeof real.rm>[0], options?: Parameters<typeof real.rm>[1]) =>
      path === refusedRemoval.path
        ? Promise.reject(new Error(`EACCES: permission denied, rm '${String(path)}'`))
        : real.rm(path, options),
  };
});

let root: string;
let paths: LocalPaths;
let ports: LocalIo['ports'];
let auditPorts: LocalIo['auditPorts'];
beforeEach(async () => {
  const [keyed, open, front, cStorage, bff] = await freePorts(5);
  auditPorts = { keyed: keyed, open: open };
  ports = { front: front, cStorage: cStorage, bff: bff };
  root = await mkdtemp(join(tmpdir(), 'credo-local-test-'));
  paths = localPaths(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const handleOf = (over: Partial<Handle> = {}): Handle => ({
  ports: { front: 3180, cStorage: 3181, bff: 3182 },
  pids: { cStorage: 41, audit: 43, bff: 42 },
  cStorage: { url: 'http://127.0.0.1:3181', internalAccessKey: 'ik', superAdminKey: 'sk' },
  service: { code: 'demo', accessKey: 'ak' },
  audit: { url: 'http://127.0.0.1:3184', readUrl: 'http://127.0.0.1:3185', key: 'audit-key' },
  keeper: 40,
  dataDir: '/data',
  url: 'http://localhost:3180',
  demo: { operatorLink: 'http://localhost:3180/operator/join#tok' },
  ...over,
});

const readHandle = async () => JSON.parse(await readFile(paths.handle, 'utf8')) as unknown;

const keeperOfHandle = async () =>
  (JSON.parse(await readFile(paths.handle, 'utf8')) as Handle).keeper;

const lines = () => {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    say: (line: string) => out.push(line),
    complain: (line: string) => err.push(line),
  };
};

const KEEP_LINE = (folder: string) =>
  `its data is kept. To keep every company, run pnpm local up from the worktree that last ran it${folder}: older code cannot read what newer code wrote`;
const DELETE_LINE =
  'only if that cannot be done: pnpm local down, which deletes every company on this copy, your shops included; pnpm local up then makes a new one';

/** The code the command runs from, as git would read it. */
const CODE = { worktree: '/x/main', commit: 'c1', clean: true };

/** The four processes of a standing environment, as the process list shows them. */
const standingProcesses = () => [
  { pid: 40, command: `node --import tsx /x/scripts/src/local-main.ts keep ${root}` },
  { pid: 41, command: join(paths.build, 'c-storage') },
  { pid: 43, command: join(paths.build, 'audit') },
  { pid: 42, command: 'node --import tsx /x/bff/src/main.ts' },
];

const baseIo = (said: ReturnType<typeof lines>, over: Partial<LocalIo> = {}): LocalIo => ({
  out: said.say,
  err: said.complain,
  paths,
  ports,
  auditPorts,
  build: () => Promise.reject(new Error('not built here')),
  code: () => CODE,
  keeper: () => Promise.reject(new Error('no keeper here')),
  alive: () => true,
  signal: () => undefined,
  commandOf: () => undefined,
  listProcesses: () => [],
  settleMs: 100,
  env: {},
  connect: () => memoryStorage().storage,
  clock: () => '12:34',
  waitMs: 5000,
  heartbeatMs: 5,
  start: () => Promise.reject(new Error('not started here')),
  stopped: Promise.resolve(),
  watchUi: () => Promise.reject(new Error('not watched here')),
  interrupted: () => Promise.resolve(),
  beforeSignalEnds: () => () => undefined,
  ...over,
});

describe('the fixed ports', () => {
  it('put the front at 3180 and c-storage at 3181, the port five ops scripts already reserve for it', () => {
    expect(LOCAL_PORTS).toEqual({ front: 3180, cStorage: 3181, bff: 3182 });
  });
});

describe('the handle', () => {
  it('holds the ports, the pids, the data folder and the keys, and is written for its owner alone', async () => {
    await writeHandle(paths, handleOf());

    const written = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
    expect(written).toEqual(handleOf());
    expect((await stat(paths.handle)).mode & 0o777).toBe(0o600);
    expect((await stat(paths.dir)).mode & 0o777).toBe(0o700);
  });

  it('is never written over one that exists', async () => {
    await writeHandle(paths, handleOf());

    await expect(writeHandle(paths, handleOf({ keeper: 99 }))).rejects.toThrow('EEXIST');
    expect(await keeperOfHandle()).toBe(40);
  });
});

/** The data set's operator's passkey as the stack hands it: JSON, with a private key that is no key. */
const PASSKEY = JSON.stringify({ id: 'cred-id', privateKey: 'not-a-key', userHandle: 'handle' });

describe('the local sign-ins', () => {
  it('has a root password that meets the app’s own rule', () => {
    expect(passwordIsValid(LOCAL_ROOT_PASSWORD)).toBe(true);
    expect(LOCAL_ROOT_PASSWORD).toBe('Demo1234!');
  });
});

describe('local keep', () => {
  const stubStack = (stop: () => Promise<void>): StartedStack =>
    ({
      url: 'http://localhost:3180',
      clientCode: 'demo',
      rootName: 'root',
      rootPassword: 'pw-1',
      operatorLink: 'http://localhost:3180/operator/join#tok',
      operatorPasskey: PASSKEY,
      dataDir: paths.data,
      storage: memoryStorage().storage,
      facts: {
        ports: LOCAL_PORTS,
        pids: { cStorage: 41, audit: 43, bff: 42 },
        cStorage: { url: 'http://127.0.0.1:3181', internalAccessKey: 'ik', superAdminKey: 'sk' },
        service: { code: 'demo', accessKey: 'ak' },
        audit: { url: 'http://127.0.0.1:3184', readUrl: 'http://127.0.0.1:3185', key: 'audit-key' },
      },
      stop,
    }) as unknown as StartedStack;

  it('starts the stack on the fixed ports and its own folder, publishes the handle, and stops only when asked', async () => {
    const said = lines();
    const stop = vi.fn(() => Promise.resolve());
    const start = vi.fn(() => Promise.resolve(stubStack(stop)));
    let ask!: () => void;
    const stopped = new Promise<void>((resolve) => (ask = resolve));
    const running = runLocal(['keep'], baseIo(said, { start, stopped }));
    await until(() => said.out.some((line) => line.startsWith('listening')), 5);

    expect(stop).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledWith(
      {
        cStorage: join(paths.build, 'c-storage'),
        audit: join(paths.build, 'audit'),
        uiDir: join(paths.build, 'ui'),
        dir: paths.build,
      },
      {
        dataDir: paths.data,
        ports,
        auditPorts,
        localCopy: true,
      },
    );
    // the handle keeps the operator's passkey, for the next start and for the front
    expect(JSON.parse(await readFile(paths.handle, 'utf8'))).toEqual(
      handleOf({
        keeper: process.pid,
        dataDir: paths.data,
        demo: { ...handleOf().demo, operatorPasskey: PASSKEY },
        made: {},
        fills: {},
        shops: [`no shops: there is no file ${paths.companies}, so no company is made`],
      }),
    );
    ask();
    expect(await running).toBe(0);
    expect(stop).toHaveBeenCalledOnce();
  });

  it('starts again on the keys of a stopped handle and replaces it with a running one', async () => {
    const said = lines();
    const stop = vi.fn(() => Promise.resolve());
    const start = vi.fn(() => Promise.resolve(stubStack(stop)));
    const stoppedDemo = { ...handleOf().demo, operatorPasskey: PASSKEY };
    await writeHandle(
      paths,
      handleOf({
        ports,
        dataDir: paths.data,
        stopped: { at: '09:00' },
        keeper: 11,
        demo: stoppedDemo,
      }),
    );
    const running = runLocal(['keep'], baseIo(said, { start, stopped: Promise.resolve() }));

    expect(await running).toBe(0);
    expect(start).toHaveBeenCalledWith(expect.anything(), {
      dataDir: paths.data,
      ports,
      auditPorts,
      localCopy: true,
      resume: {
        internalAccessKey: 'ik',
        superAdminKey: 'sk',
        service: { code: 'demo', accessKey: 'ak' },
        auditKey: 'audit-key',
        demo: stoppedDemo,
      },
    });
    const now = (await readHandle()) as Handle;
    expect(now.stopped).toBeUndefined();
    expect(now.keeper).toBe(process.pid);
    // the resumed stack hands its passkey back, so the handle keeps it
    expect(now.demo.operatorPasskey).toBe(PASSKEY);
  });

  it('takes up a handle written while the copy held a demo company: its operator’s sign-ins are kept', async () => {
    const said = lines();
    const start = vi.fn(() => Promise.resolve(stubStack(() => Promise.resolve())));
    const old = {
      ...handleOf().demo,
      clientCode: 'demo',
      rootName: 'root',
      rootPassword: 'pw-1',
      operatorPasskey: PASSKEY,
    };
    await writeHandle(
      paths,
      handleOf({
        ports: { ...ports, seedDoor: 3183 },
        dataDir: paths.data,
        stopped: { at: '09:00' },
        demo: old,
      }),
    );

    expect(await runLocal(['keep'], baseIo(said, { start }))).toBe(0);

    const [, told] = start.mock.calls[0] as unknown as [unknown, StartOptions];
    expect(told.resume?.demo).toEqual(old);
    expect(((await readHandle()) as Handle).demo.operatorPasskey).toBe(PASSKEY);
  });

  it('notes each shop it makes and keeps the note at the next start', async () => {
    const storage = memoryStorage().storage;
    const stack = { ...stubStack(() => Promise.resolve()), storage } as unknown as StartedStack;
    const start = () => Promise.resolve(stack);
    await mkdir(paths.dir, { recursive: true });
    await writeFile(
      paths.companies,
      JSON.stringify([{ code: 'mot-thu', name: 'Tiệm Thử', owner: { name: 'Chủ', code: 'CHU' } }]),
    );

    expect(await runLocal(['keep'], baseIo(lines(), { start }))).toBe(0);
    const first = (await readHandle()) as Handle;
    await writeFile(paths.handle, JSON.stringify({ ...first, stopped: { at: '09:00' } }));
    expect(await runLocal(['keep'], baseIo(lines(), { start }))).toBe(0);

    const again = (await readHandle()) as Handle;
    expect(Object.keys(first.made!)).toEqual(['mot-thu']);
    expect(again.made).toEqual(first.made);
    expect(first.fills).toEqual({ 'mot-thu': 'filled' });
    expect(again.fills).toEqual(first.fills);
    expect(again.shops).toEqual(first.shops);
    expect(again.shops![0]).toBe(
      'Tiệm Thử: http://localhost:3180/login?client-code=mot-thu, sign in as chu',
    );
    expect(await listClients(storage)).toHaveLength(1);
  });

  it('says it is listening, which `up` waits for, only once a shop’s fill has ended', async () => {
    const storage = memoryStorage().storage;
    const app = buildApp({
      storage,
      now: Date.now,
      origin: 'http://localhost',
      serviceKey: 'a test',
      logger: false,
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const stack = {
      ...stubStack(() => Promise.resolve()),
      storage,
      url,
      // the days of the kind write their log and their pictures: here to a port nothing listens on, and nowhere
      facts: {
        ...stubStack(() => Promise.resolve()).facts,
        audit: { url: `http://127.0.0.1:${auditPorts.keyed}`, key: 'audit-key' },
      },
      photos: FORGETTING_SINK,
    } as unknown as StartedStack;
    await mkdir(paths.dir, { recursive: true });
    await writeFile(
      paths.companies,
      JSON.stringify([
        {
          code: 'mot-thu',
          name: 'Tiệm Thử',
          kind: 'sportswear',
          owner: { name: 'Chủ', code: 'CHU' },
        },
      ]),
    );
    const said = lines();
    let atListening: string[] | undefined;
    const out = (line: string) => {
      if (line.startsWith('listening')) {
        atListening = (JSON.parse(readFileSync(paths.handle, 'utf8')) as Handle).shops;
      }
      said.out.push(line);
    };
    // two days of two orders are enough to read that the keeper hands the days what they are made with
    const kind = demoKindOf('sportswear')!;
    const whole = kind.days!;
    kind.days = { ...whole, back: 2, perDay: [2, 2] };
    try {
      expect(
        await runLocal(['keep'], baseIo(said, { out, start: () => Promise.resolve(stack) })),
      ).toBe(0);
    } finally {
      kind.days = whole;
      await app.close();
    }

    expect(atListening?.[0]).toMatch(/filled as sportswear, with \d+ orders of the last 2 days/);
  }, 30_000);

  it('refuses a file whose shop names no kind there is, before anything is built', async () => {
    await writeFile(
      paths.companies,
      JSON.stringify([
        { code: 'mot-thu', name: 'Tiệm Thử', kind: 'nothing', owner: { name: 'Chủ', code: 'CHU' } },
      ]),
    );
    const said = lines();
    const build = vi.fn();

    expect(await runLocal(['up'], baseIo(said, { build }))).toBe(2);

    expect(said.err[0]).toContain(
      'a kind of `pnpm seed`: demo, cloth, flowers, hardware, sportswear',
    );
    expect(said.err.at(-1)).toBe('nothing was changed');
    expect(build).not.toHaveBeenCalled();
  });

  it('says why when the stack will not start, publishes no handle, and exits 1', async () => {
    const said = lines();

    const status = await runLocal(['keep'], baseIo(said));

    expect(status).toBe(1);
    expect(said.err).toEqual(['the stack did not stay up: not started here']);
    await expect(stat(paths.handle)).rejects.toThrow('ENOENT');
  });

  it('takes the stack down again when the handle cannot be published', async () => {
    const said = lines();
    const stop = vi.fn(() => Promise.resolve());
    await writeHandle(paths, handleOf({ keeper: 99 }));

    const status = await runLocal(
      ['keep'],
      baseIo(said, { start: () => Promise.resolve(stubStack(stop)) }),
    );

    expect(status).toBe(1);
    expect(stop).toHaveBeenCalledOnce();
    expect(said.err[0]).toContain('EEXIST');
    expect(await keeperOfHandle()).toBe(99);
  });
});

describe('local status', () => {
  /** One server on each part's port, answering as that part does. */
  const serve = async (answerFor: (part: string) => number) => {
    const servers: Server[] = [];
    const listening = [
      ...(['front', 'cStorage', 'bff'] as const).map((part) => [part, ports[part]] as const),
      ['auditKeyed', auditPorts.keyed] as const,
      ['auditOpen', auditPorts.open] as const,
    ];
    for (const [part, port] of listening) {
      const server = createHttpServer((_, reply) => reply.writeHead(answerFor(part)).end('{}'));
      await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
      servers.push(server);
    }
    return () => Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
  };
  // The BFF's own answer to a call without the front door's key is a refusal.
  const own = (part: string) => (part === 'bff' ? 403 : 200);
  const written = () =>
    writeHandle(
      paths,
      handleOf({
        ports,
        url: `http://localhost:${ports.front}`,
        cStorage: {
          url: `http://127.0.0.1:${ports.cStorage}`,
          internalAccessKey: 'i',
          superAdminKey: 's',
        },
        audit: {
          url: `http://127.0.0.1:${auditPorts.keyed}`,
          readUrl: `http://127.0.0.1:${auditPorts.open}`,
          key: 'audit-key',
        },
      }),
    );

  it('says nothing is up when there is no handle', async () => {
    const said = lines();

    expect(await runLocal(['status'], baseIo(said))).toBe(0);
    expect(said.out).toEqual(['nothing is up: there is no handle']);
  });

  it('prints five up lines when every part answers its own way and its process runs', async () => {
    const said = lines();
    await written();
    const close = await serve(own);
    try {
      expect(await runLocal(['status'], baseIo(said))).toBe(0);
    } finally {
      await close();
    }

    expect(said.out).toEqual([
      `c-storage: up on port ${ports.cStorage}`,
      `the BFF: up on port ${ports.bff}`,
      `the front: up on port ${ports.front}`,
      `the audit service: up on port ${auditPorts.keyed}`,
      `the audit service's read side: up on port ${auditPorts.open}`,
      'tenants: 0',
    ]);
  });

  it('calls a part down when nothing answers on its port, whatever its pid does', async () => {
    const said = lines();
    await written();

    expect(await runLocal(['status'], baseIo(said))).toBe(1);
    expect(said.out.every((line) => line.includes(': DOWN on port'))).toBe(true);
    expect(said.out).toHaveLength(5);
    expect(said.out.join()).not.toContain('tenants');
  });

  it('calls a part down when something else answers on its port than its own answer', async () => {
    const said = lines();
    await written();
    const close = await serve(() => 500);
    try {
      expect(await runLocal(['status'], baseIo(said))).toBe(1);
    } finally {
      await close();
    }

    expect(said.out.every((line) => line.includes('DOWN'))).toBe(true);
  });

  it('calls the BFF down when it answers a call without the front door’s key, since its door is open', async () => {
    const said = lines();
    await written();
    const close = await serve((part) => (part === 'bff' ? 200 : own(part)));
    try {
      expect(await runLocal(['status'], baseIo(said))).toBe(1);
    } finally {
      await close();
    }

    expect(said.out.filter((line) => line.includes('DOWN'))).toEqual([
      `the BFF: DOWN on port ${ports.bff}`,
    ]);
  });

  it('calls a part down when it answers but the process the handle names is gone', async () => {
    const said = lines();
    await written();
    const close = await serve(own);
    try {
      const gone = (pid: number) => pid !== 41;
      expect(await runLocal(['status'], baseIo(said, { alive: gone }))).toBe(1);
    } finally {
      await close();
    }

    expect(said.out.filter((line) => line.includes('DOWN'))).toEqual([
      `c-storage: DOWN on port ${ports.cStorage}`,
    ]);
  });

  it('calls the audit service down when only its read side does not answer, and when its process is gone', async () => {
    const said = lines();
    await written();
    const close = await serve((part) => (part === 'auditOpen' ? 500 : own(part)));
    try {
      expect(await runLocal(['status'], baseIo(said))).toBe(1);
      const gone = lines();
      expect(await runLocal(['status'], baseIo(gone, { alive: (pid) => pid !== 43 }))).toBe(1);
      expect(gone.out.filter((line) => line.includes('DOWN'))).toEqual([
        `the audit service: DOWN on port ${auditPorts.keyed}`,
        `the audit service's read side: DOWN on port ${auditPorts.open}`,
      ]);
    } finally {
      await close();
    }

    expect(said.out.filter((line) => line.includes('DOWN'))).toEqual([
      `the audit service's read side: DOWN on port ${auditPorts.open}`,
    ]);
  });
});

describe('local activity', () => {
  let audit: RunningAudit;
  let binaryDir: string;
  beforeAll(async () => {
    binaryDir = await mkdtemp(join(tmpdir(), 'credo-audit-bin-'));
    await buildAudit(join(binaryDir, 'audit'));
    audit = await startAudit(join(binaryDir, 'audit'));
  });
  afterAll(async () => {
    await audit.stop();
    await rm(binaryDir, { recursive: true, force: true });
  });

  // Fresh for each case: the one audit service keeps every entry written to it.
  let CLIENT_ID = '';
  let RECORD_ID = '';
  beforeEach(() => {
    CLIENT_ID = newId();
    RECORD_ID = newId();
  });
  const customer = (name: string) => ({
    id: demoId(1),
    code: 'KH-1',
    name,
    extra: {},
  });

  /** A c-storage that knows the client `acme`, the audit service's target, and one saved entry. */
  async function standing() {
    const { storage } = memoryStorage();
    await storage.putRecord(recordKeys.client('acme'), { id: CLIENT_ID, name: 'Acme' }, null);
    const target = {
      audit: { url: audit.keyedUrl, readUrl: audit.openUrl, key: audit.key },
      storage: { baseUrl: 'http://x', internalAccessKey: 'i', serviceCode: 's', accessKey: 'a' },
    };
    return { storage, target };
  }

  const writeOne = (id = CLIENT_ID, at = '2026-11-10T10:15:00.000Z') =>
    createActivityClient({ baseUrl: audit.keyedUrl, key: audit.key }).log([
      {
        clientId: id,
        actorId: 'employee.7',
        action: 'customer.save',
        targetId: RECORD_ID,
        memo: { by: 'Lan', before: customer('Mai'), after: customer('Mai Linh') },
        timestamp: at,
      },
    ]);

  it('prints the one entry of a record as one line: the time, the person, what was done, the name before and after, the fields that changed, and no key or token', async () => {
    const { storage, target } = await standing();
    await writeOne();
    const said = lines();

    const status = await runLocal(
      ['activity', 'acme', RECORD_ID],
      baseIo(said, { env: { CREDO_AUDIT: JSON.stringify(target) }, connect: () => storage }),
    );

    expect(status).toBe(0);
    expect(said.out).toEqual([
      '2026-11-10T10:15:00.000Z  Lan  customer saved  Mai -> Mai Linh  changed: name',
    ]);
    expect(said.err).toEqual([]);
    const everything = JSON.stringify(said);
    expect(everything).not.toContain(audit.key);
    expect(everything).not.toContain('Bearer');
  });

  it('prints another client’s entries to no one: a client reads its own, and says so when it has none', async () => {
    const { storage, target } = await standing();
    await storage.putRecord(recordKeys.client('other'), { id: newId(), name: 'Other' }, null);
    await writeOne();
    const said = lines();

    const status = await runLocal(
      ['activity', 'other', RECORD_ID],
      baseIo(said, { env: { CREDO_AUDIT: JSON.stringify(target) }, connect: () => storage }),
    );

    expect(status).toBe(0);
    expect(said.out).toEqual(['no entries']);
  });

  it('prints newest written first', async () => {
    const { storage, target } = await standing();
    await writeOne(CLIENT_ID, '2026-11-10T10:00:00.000Z');
    await writeOne(CLIENT_ID, '2026-11-10T09:00:00.000Z');
    const said = lines();

    await runLocal(
      ['activity', 'acme', RECORD_ID],
      baseIo(said, { env: { CREDO_AUDIT: JSON.stringify(target) }, connect: () => storage }),
    );

    expect(said.out.map((line) => line.slice(0, 24))).toEqual([
      '2026-11-10T09:00:00.000Z',
      '2026-11-10T10:00:00.000Z',
    ]);
  });

  it('finds its target in the handle when the environment names none', async () => {
    const { storage } = await standing();
    await writeHandle(
      paths,
      handleOf({ audit: { url: audit.keyedUrl, readUrl: audit.openUrl, key: audit.key } }),
    );
    const said = lines();

    const status = await runLocal(
      ['activity', 'acme', RECORD_ID],
      baseIo(said, { connect: () => storage }),
    );

    expect(status).toBe(0);
    expect(said.out).toEqual(['no entries']);
  });

  it('refuses what it cannot read, each with its reason and nothing printed as an entry', async () => {
    const { storage, target } = await standing();
    const down = { ...target, audit: { ...target.audit, url: 'http://127.0.0.1:9' } };
    const cases: [string[], Partial<LocalIo>, number, string][] = [
      [['activity'], {}, 2, 'a client code and a record id are both needed'],
      [['activity', 'acme'], {}, 2, 'a client code and a record id are both needed'],
      [['activity', 'acme', RECORD_ID], {}, 2, 'there is nowhere to read'],
      [['activity', 'acme', RECORD_ID], { env: { CREDO_AUDIT: '{' } }, 2, 'JSON'],
      [
        ['activity', 'nobody', RECORD_ID],
        { env: { CREDO_AUDIT: JSON.stringify(target) }, connect: () => storage },
        2,
        'nobody is not a client here',
      ],
      [
        ['activity', 'acme', RECORD_ID],
        { env: { CREDO_AUDIT: JSON.stringify(down) }, connect: () => storage },
        1,
        'the entries were not read: the audit service did not answer a token',
      ],
      [
        ['activity', 'acme', RECORD_ID],
        {
          env: { CREDO_AUDIT: JSON.stringify(target) },
          connect: () => ({
            ...storage,
            getRecord: () => Promise.reject(new Error('c-storage went')),
          }),
        },
        1,
        'the entries were not read: c-storage went',
      ],
    ];
    for (const [argv, over, code, message] of cases) {
      const said = lines();
      expect(await runLocal(argv, baseIo(said, over)), argv.join(' ')).toBe(code);
      expect(said.out).toEqual([]);
      expect(said.err.join('\n')).toContain(message);
    }
  });
});

describe('local down', () => {
  const commandsOf = (): Record<number, string> => ({
    40: 'node --import tsx /x/scripts/src/local-main.ts keep /x',
    41: join(paths.build, 'c-storage'),
    43: join(paths.build, 'audit'),
    42: 'node --import tsx /x/bff/src/main.ts',
  });

  /** The environment as `up` leaves it, and a world of processes that end when signalled. */
  async function standing(handleOver: Partial<Handle> = {}) {
    await mkdir(paths.data, { recursive: true });
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeFile(join(paths.build, 'c-storage'), 'binary');
    await writeFile(join(paths.build, 'audit'), 'binary');
    await writeFile(join(paths.data, 'records.db'), 'rows');
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, ...handleOver }));
    const running = new Set([40, 41, 43, 42]);
    const signalled: number[] = [];
    return {
      running,
      signalled,
      io: (said: ReturnType<typeof lines>, over: Partial<LocalIo> = {}) =>
        baseIo(said, {
          alive: (pid) => running.has(pid),
          signal: (pid) => {
            signalled.push(pid);
            running.delete(pid);
          },
          commandOf: (pid) => commandsOf()[pid],
          ...over,
        }),
    };
  }
  const gone = (path: string) =>
    stat(path).then(
      () => false,
      () => true,
    );

  it('says there is nothing to take down when there is no handle and no folder', async () => {
    const said = lines();

    expect(await runLocal(['down'], baseIo(said))).toBe(0);
    expect(said.out).toEqual([
      'there is no handle and no environment folder: nothing is up, nothing was changed',
    ]);
  });

  it('stops the four processes, removes the folders and the handle, and reads each back', async () => {
    const said = lines();
    const world = await standing();

    const status = await runLocal(['down'], world.io(said));

    expect(status).toBe(0);
    expect(world.signalled).toEqual([40, 41, 43, 42]);
    expect(said.out).toEqual([
      'keeper (pid 40): stopped',
      'c-storage (pid 41): stopped',
      'the audit service (pid 43): stopped',
      'the BFF (pid 42): stopped',
      'read back after the teardown:',
      '  keeper: gone',
      '  c-storage: gone',
      '  the audit service: gone',
      '  the BFF: gone',
      `  ports ${ports.front}, ${ports.cStorage}, ${ports.bff}, ${auditPorts.keyed}, ${auditPorts.open}: nothing is listening`,
      '  data folder and its database: gone',
      '  build folder: gone',
      '  handle: gone',
      'down: everything is cleared',
    ]);
    expect(said.err).toEqual([]);
    expect(await gone(paths.dir)).toBe(true);
  });

  it('really ends a running process and reads it gone', async () => {
    const said = lines();
    const world = await standing();
    const child = await startProcess(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      env: {},
      logFile: join(root, 'child.log'),
    });
    const pid = child.child.pid!;
    await writeFile(
      paths.handle,
      JSON.stringify(handleOf({ ports, dataDir: paths.data, keeper: pid })),
    );
    const alive = (p: number) => {
      try {
        process.kill(p, 0);
        return true;
      } catch {
        return false;
      }
    };
    try {
      const status = await runLocal(
        ['down'],
        world.io(said, {
          alive: (p) => (p === pid ? alive(p) : world.running.has(p)),
          signal: (p) => (p === pid ? process.kill(p, 'SIGTERM') : world.running.delete(p)),
          commandOf: (p) => (p === pid ? 'node local-main.ts' : commandsOf()[p]),
          settleMs: 3000,
        }),
      );

      expect(status).toBe(0);
      expect(said.out).toContain(`keeper (pid ${pid}): stopped`);
      expect(alive(pid)).toBe(false);
    } finally {
      await child.stop();
    }
  });

  it('takes a handle whose processes are already dead as a case: nothing to stop, the rest removed', async () => {
    const said = lines();
    const world = await standing();
    world.running.clear();

    expect(await runLocal(['down'], world.io(said))).toBe(0);
    expect(said.out.slice(0, 4)).toEqual([
      'keeper (pid 40): was not running',
      'c-storage (pid 41): was not running',
      'the audit service (pid 43): was not running',
      'the BFF (pid 42): was not running',
    ]);
    expect(world.signalled).toEqual([]);
    expect(await gone(paths.dir)).toBe(true);
  });

  it('removes the folder when only the folder is left, and when the data folder is already gone', async () => {
    const said = lines();
    const world = await standing();
    await rm(paths.data, { recursive: true });
    world.running.clear();
    await rm(paths.handle);

    expect(await runLocal(['down'], world.io(said))).toBe(0);
    expect(said.out[0]).toBe(
      'there is no handle and no process of the environment: only the environment folder is removed',
    );
    expect(said.out.at(-1)).toBe('down: everything is cleared');
    expect(await gone(paths.dir)).toBe(true);
  });

  it('keeps the folder and names the processes when there is no handle but the environment’s processes run', async () => {
    const said = lines();
    const world = await standing();
    await rm(paths.handle);
    const listing = [
      { pid: 7001, command: `${join(paths.build, 'c-storage')}` },
      { pid: 7002, command: `node --import tsx /x/scripts/src/local-main.ts keep ${root}` },
      { pid: 7003, command: `node --import tsx /x/scripts/src/local-main.ts keep /someone/elses` },
      { pid: 7004, command: '/usr/bin/vim notes.md' },
    ];

    const status = await runLocal(['down'], world.io(said, { listProcesses: () => listing }));

    expect(status).toBe(1);
    expect(said.out).toEqual([
      `pid 7001 is running: ${listing[0].command}`,
      `pid 7002 is running: ${listing[1].command}`,
    ]);
    expect(said.err).toHaveLength(1);
    expect(said.err[0]).toContain('end them with kill 7001 7002 and run pnpm local down again');
    expect(await gone(paths.data)).toBe(false);
    expect(world.signalled).toEqual([]);
  });

  it('keeps the folder and says so when there is no handle and the processes cannot be listed', async () => {
    const said = lines();
    const world = await standing();
    await rm(paths.handle);

    const status = await runLocal(
      ['down'],
      world.io(said, {
        listProcesses: () => {
          throw new Error('ps is not here');
        },
      }),
    );

    expect(status).toBe(1);
    expect(said.err[0]).toContain('the processes could not be listed (ps is not here)');
    expect(await gone(paths.data)).toBe(false);
  });

  it('refuses a handle that names a folder it did not make, signals nothing and deletes nothing', async () => {
    const said = lines();
    const elsewhere = join(root, 'precious');
    await mkdir(elsewhere);
    const world = await standing();
    await rm(paths.handle);
    await writeHandle(paths, handleOf({ ports, dataDir: elsewhere }));

    expect(await runLocal(['down'], world.io(said))).toBe(2);
    expect(said.err).toEqual([
      `the handle at ${paths.handle} cannot be trusted: its data folder is ${elsewhere}, not ${paths.data}, the only folder this command removes; nothing was changed`,
    ]);
    expect(world.signalled).toEqual([]);
    expect(await gone(elsewhere)).toBe(false);
    expect(await gone(paths.data)).toBe(false);
  });

  it('refuses a handle that is not one', async () => {
    for (const text of ['not json', 'null', JSON.stringify({ dataDir: paths.data, keeper: 40 })]) {
      const said = lines();
      await rm(paths.dir, { recursive: true, force: true });
      const world = await standing();
      await writeFile(paths.handle, text);

      expect(await runLocal(['down'], world.io(said)), text).toBe(2);
      expect(said.err[0]).toContain('cannot be trusted');
      expect(world.signalled).toEqual([]);
      expect(await gone(paths.data)).toBe(false);
    }
  });

  it('names a process that will not go, leaves the data and the handle, and ends red', async () => {
    const said = lines();
    const world = await standing();

    const status = await runLocal(
      ['down'],
      world.io(said, { signal: (pid) => void world.signalled.push(pid) }),
    );

    expect(status).toBe(1);
    expect(said.out).toContain('keeper (pid 40): asked to end, still running after 0.1 s');
    expect(said.out).toContain('nothing was removed: a process may still use the data');
    expect(said.out).toContain('  keeper: FOUND, pid 40 is running');
    expect(said.err[0]).toContain('down: NOT cleared: keeper (pid 40) is still running');
    expect(await gone(paths.handle)).toBe(false);
    expect(await gone(paths.data)).toBe(false);
  });

  it('leaves alone a number another program holds now, and a process it cannot prove is the stack’s', async () => {
    const said = lines();
    const world = await standing();
    const stranger = lines();

    const status = await runLocal(
      ['down'],
      world.io(stranger, {
        commandOf: (pid) => (pid === 40 ? '/usr/bin/vim notes.md' : commandsOf()[pid]),
      }),
    );

    expect(status).toBe(0);
    expect(world.signalled).toEqual([41, 43, 42]);
    expect(stranger.out).toContain(
      'keeper (pid 40): already gone; that number is now /usr/bin/vim notes.md, left alone',
    );
    expect(stranger.out).toContain("  keeper: gone (pid 40 is another program's now)");

    await rm(paths.dir, { recursive: true, force: true });
    const second = await standing();
    const unreadable = await runLocal(['down'], second.io(said, { commandOf: () => undefined }));
    expect(unreadable).toBe(1);
    expect(second.signalled).toEqual([]);
    expect(said.err[0]).toContain("could not be proved the stack's");
  });

  it('ends red and names the port when something else holds one after the teardown', async () => {
    const said = lines();
    const world = await standing();
    const stranger = createHttpServer();
    await new Promise<void>((resolve) => stranger.listen(ports.cStorage, resolve));
    try {
      expect(await runLocal(['down'], world.io(said))).toBe(1);
    } finally {
      await new Promise((resolve) => stranger.close(resolve));
    }

    expect(said.out).toContain(
      `  port ${ports.cStorage} (c-storage): FOUND, something is listening`,
    );
    expect(said.err).toEqual([
      `down: NOT cleared: port ${ports.cStorage} (c-storage) is held by something`,
    ]);
  });

  it('ends red and names the audit service’s port when something holds it after the teardown', async () => {
    const said = lines();
    const world = await standing();
    const stranger = createHttpServer();
    await new Promise<void>((resolve) => stranger.listen(auditPorts.open, resolve));
    try {
      expect(await runLocal(['down'], world.io(said))).toBe(1);
    } finally {
      await new Promise((resolve) => stranger.close(resolve));
    }

    expect(said.err).toEqual([
      `down: NOT cleared: port ${auditPorts.open} (the audit service's read side) is held by something`,
    ]);
  });

  it('ends red and names the folder when it is still there after the removal', async () => {
    const said = lines();
    const world = await standing();
    refusedRemoval.path = paths.dir;
    try {
      expect(await runLocal(['down'], world.io(said))).toBe(1);
    } finally {
      refusedRemoval.path = null;
    }

    expect(said.out).toContain(`  data folder and its database: FOUND at ${paths.data}`);
    expect(said.err[0]).toContain(`data folder and its database is still at ${paths.data}`);
    expect(said.err[0]).toContain('could not be removed');
  });

  it('stop ends the four processes, keeps the data, the build and the logs, and marks the handle stopped', async () => {
    const said = lines();
    const world = await standing();
    await writeFile(join(paths.data, 'bff.log'), 'a log');

    const status = await runLocal(['stop'], world.io(said));

    expect(status).toBe(0);
    expect(world.signalled).toEqual([40, 41, 43, 42]);
    expect(said.out).toEqual([
      'keeper (pid 40): stopped',
      'c-storage (pid 41): stopped',
      'the audit service (pid 43): stopped',
      'the BFF (pid 42): stopped',
      'read back after the stop:',
      '  keeper: gone',
      '  c-storage: gone',
      '  the audit service: gone',
      '  the BFF: gone',
      `  ports ${ports.front}, ${ports.cStorage}, ${ports.bff}, ${auditPorts.keyed}, ${auditPorts.open}: nothing is listening`,
      '  data folder and its database: kept',
      '  build folder: kept',
      'stop: the environment is stopped and its data is kept; pnpm local up resumes it, pnpm local down deletes it',
    ]);
    const handle = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
    expect(handle.stopped).toEqual({ at: '12:34' });
    expect(handle.cStorage.superAdminKey).toBe('sk');
    expect((await stat(paths.handle)).mode & 0o777).toBe(0o600);
    expect(await gone(join(paths.data, 'records.db'))).toBe(false);
    expect(await gone(join(paths.data, 'bff.log'))).toBe(false);
    expect(await gone(paths.build)).toBe(false);

    const read = lines();
    expect(await runLocal(['status'], baseIo(read))).toBe(0);
    expect(read.out).toEqual([
      'the environment is stopped (since 12:34) and its data is kept: pnpm local up resumes it, pnpm local down deletes it',
    ]);
  });

  it('stop says so, and changes nothing, when there is no handle or the environment is stopped already', async () => {
    const none = lines();
    expect(await runLocal(['stop'], baseIo(none))).toBe(0);
    expect(none.out).toEqual(['nothing is up: there is no handle, so there is nothing to stop']);

    const world = await standing();
    await runLocal(['stop'], world.io(lines()));
    world.signalled.length = 0;
    const again = lines();

    expect(await runLocal(['stop'], world.io(again))).toBe(0);
    expect(again.out).toEqual([
      'the environment is stopped already (since 12:34) and its data is kept',
    ]);
    expect(world.signalled).toEqual([]);
  });

  it('stop refuses a handle it cannot trust, and signals nothing', async () => {
    const said = lines();
    const world = await standing();
    await rm(paths.handle);
    await writeHandle(paths, handleOf({ ports, dataDir: join(root, 'precious') }));

    expect(await runLocal(['stop'], world.io(said))).toBe(2);
    expect(said.err[0]).toContain('cannot be trusted');
    expect(world.signalled).toEqual([]);
  });

  it('stop leaves the handle unmarked, and ends red, when a process will not go or cannot be proved the stack’s', async () => {
    const stuck = lines();
    const world = await standing();
    expect(
      await runLocal(
        ['stop'],
        world.io(stuck, { signal: (pid) => void world.signalled.push(pid) }),
      ),
    ).toBe(1);
    expect(stuck.out).toContain('the handle is left as it was: a process may still use the data');
    expect(stuck.err[0]).toContain('stop: NOT stopped: keeper (pid 40) is still running');
    expect(((await readHandle()) as Handle).stopped).toBeUndefined();

    await rm(paths.dir, { recursive: true, force: true });
    const unproved = lines();
    const second = await standing();
    expect(await runLocal(['stop'], second.io(unproved, { commandOf: () => undefined }))).toBe(1);
    expect(second.signalled).toEqual([]);
    expect(((await readHandle()) as Handle).stopped).toBeUndefined();
  });

  it('stop ends red, unmarked, when a port is held by something else or the data is not there to keep', async () => {
    const held = lines();
    const world = await standing();
    const stranger = createHttpServer();
    await new Promise<void>((resolve) => stranger.listen(ports.bff, resolve));
    try {
      expect(await runLocal(['stop'], world.io(held))).toBe(1);
    } finally {
      await new Promise((resolve) => stranger.close(resolve));
    }
    expect(held.err[0]).toContain(`port ${ports.bff} (the BFF) is held by something`);
    expect(((await readHandle()) as Handle).stopped).toBeUndefined();

    const audit = lines();
    const keyed = createHttpServer();
    await new Promise<void>((resolve) => keyed.listen(auditPorts.keyed, resolve));
    try {
      expect(await runLocal(['stop'], world.io(audit))).toBe(1);
    } finally {
      await new Promise((resolve) => keyed.close(resolve));
    }
    expect(audit.err[0]).toContain(
      `port ${auditPorts.keyed} (the audit service) is held by something`,
    );

    await rm(paths.dir, { recursive: true, force: true });
    const missing = lines();
    const bare = await standing();
    await rm(join(paths.data, 'records.db'));
    expect(await runLocal(['stop'], bare.io(missing))).toBe(1);
    expect(missing.err[0]).toContain('is missing, so there is nothing to resume');
    expect(((await readHandle()) as Handle).stopped).toBeUndefined();
  });

  it('down deletes a stopped environment as it deletes a running one', async () => {
    const said = lines();
    const world = await standing();
    await runLocal(['stop'], world.io(lines()));

    expect(await runLocal(['down'], world.io(said))).toBe(0);
    expect(said.out.at(-1)).toBe('down: everything is cleared');
    expect(await gone(paths.dir)).toBe(true);
  });
});

describe('local up', () => {
  /** A keeper stand-in: a child that publishes the handle, then serves the front's port. */
  const standIn = async (
    port: number,
    delayMs: number,
    demo: Partial<Handle['demo']> = {},
    over: Partial<Handle> = {},
  ) => {
    const handle = handleOf({
      ...over,
      demo: { ...handleOf().demo, ...demo },
      url: `http://localhost:${port}`,
      ports: { ...LOCAL_PORTS, front: port },
    });
    const script = `
      const fs = require('fs'); const http = require('http');
      setTimeout(() => {
        fs.writeFileSync(${JSON.stringify(paths.handle)}, ${JSON.stringify(JSON.stringify(handle))});
        http.createServer((_, r) => r.end('ok')).listen(${port}, '127.0.0.1', () => console.log('listening'));
      }, ${delayMs});
      setTimeout(() => {}, 20000);`;
    await mkdir(paths.dir, { recursive: true });
    return () =>
      startProcess(process.execPath, ['-e', script], { env: {}, logFile: paths.keeperLog });
  };

  /** What an earlier run left: its records, its whole builds noted as made from `CODE`, and a
   * handle, `stop`'s by default. */
  async function left(over: Partial<Handle> = { stopped: { at: '09:00' } }) {
    await mkdir(paths.data, { recursive: true });
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeFile(join(paths.data, 'records.db'), 'my rows');
    await writeFile(join(paths.build, 'c-storage'), 'old build');
    await writeFile(join(paths.build, 'audit'), 'old build');
    await writeFile(join(paths.build, 'built-from.json'), JSON.stringify(CODE));
    await writeFile(paths.keeperLog, 'the run before\n');
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, ...over }));
  }

  const buildNew = vi.fn(async (dir: string) => {
    await mkdir(join(dir, 'ui'), { recursive: true });
    await writeFile(join(dir, 'c-storage'), 'new build');
    await writeFile(join(dir, 'audit'), 'new build');
    return { cStorage: 'c', audit: 'a', uiDir: 'u', dir };
  });

  /** `up` with a keeper that comes up, answering what the parts would start from. */
  async function upAgain(said: ReturnType<typeof lines>, over: Partial<LocalIo> = {}) {
    const port = await freePort();
    const keeper = await standIn(port, 60);
    const kept: { current: Started | null } = { current: null };
    const startedFrom: { build: string; stopped: Handle['stopped'] }[] = [];
    buildNew.mockClear();
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build: buildNew,
          keeper: async () => {
            startedFrom.push({
              build: await readFile(join(paths.build, 'c-storage'), 'utf8'),
              stopped: ((await readHandle()) as Handle).stopped,
            });
            return (kept.current = await keeper());
          },
          ...over,
        }),
      );
      return { status, startedFrom };
    } finally {
      await kept.current?.stop();
    }
  }

  const records = () => readFile(join(paths.data, 'records.db'), 'utf8');
  const note = async () =>
    JSON.parse(await readFile(join(paths.build, 'built-from.json'), 'utf8')) as unknown;
  const noteOf = (value: string) => () => writeFile(join(paths.build, 'built-from.json'), value);

  it.each<[string, () => Promise<void>, Partial<typeof CODE>]>([
    ['another commit', async () => {}, { commit: 'c2' }],
    ['another worktree', async () => {}, { worktree: '/x/wip' }],
    ['a tree with changes', async () => {}, { clean: false }],
    ['builds of a tree with changes', noteOf(JSON.stringify({ ...CODE, clean: false })), {}],
    ['no note', () => rm(join(paths.build, 'built-from.json')), {}],
    ['a note that is not JSON', noteOf('half'), {}],
    ['an empty note', noteOf('null'), {}],
    ['a part of the build gone', () => rm(join(paths.build, 'audit')), {}],
  ])('builds again before the start, and keeps the data, with %s', async (_, arrange, moved) => {
    await left();
    await arrange();
    const said = lines();
    const code = { ...CODE, ...moved };

    const { status, startedFrom } = await upAgain(said, { code: () => code });

    expect(status).toBe(0);
    expect(said.out[0]).toBe(
      'resuming the stopped environment: its data is kept; its storage and screens may not be of this code, so they are built again first; this may take up to 5 s, until 12:34',
    );
    expect(buildNew).toHaveBeenCalledExactlyOnceWith(`${paths.build}.next`);
    expect(startedFrom).toEqual([{ build: 'new build', stopped: { at: '09:00' } }]);
    expect(await records()).toBe('my rows');
    expect(await note()).toEqual(code);
    await expect(stat(`${paths.build}.next`)).rejects.toThrow('ENOENT');
  });

  it('notes builds as not clean when the tree moved while they were made', async () => {
    await left();
    const said = lines();
    const code = vi
      .fn()
      .mockReturnValueOnce({ ...CODE, commit: 'c2' }) // the kept builds against today's
      .mockReturnValueOnce({ ...CODE, commit: 'c2' }) // before the build
      .mockReturnValue({ ...CODE, commit: 'c3' }); // after it

    expect((await upAgain(said, { code })).status).toBe(0);
    expect(await note()).toEqual({ ...CODE, commit: 'c3', clean: false });
  });

  it('leaves the stopped environment whole when the new build fails, and says so', async () => {
    await left();
    const said = lines();
    const build = async (dir: string) => {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'c-storage'), 'half a build');
      throw new Error('no go');
    };

    const status = await runLocal(
      ['up'],
      baseIo(said, { build, code: () => ({ ...CODE, commit: 'c2' }) }),
    );

    expect(status).toBe(1);
    expect(said.err).toEqual([
      'the new build failed: no go',
      'the environment and its data are left as they were; pnpm local up tries again',
    ]);
    expect(await records()).toBe('my rows');
    expect(await readFile(join(paths.build, 'c-storage'), 'utf8')).toBe('old build');
    expect(await note()).toEqual(CODE);
    expect(await readFile(paths.keeperLog, 'utf8')).toBe('the run before\n');
    expect(await readHandle()).toMatchObject({ stopped: { at: '09:00' } });
    await expect(stat(`${paths.build}.next`)).rejects.toThrow('ENOENT');
  });

  it('drops the note again at each rebuild of a watcher, though one was written since it started', async () => {
    await left({});
    const env: Record<string, string | undefined> = {};
    let report!: Parameters<LocalIo['watchUi']>[1];
    let ctrlC!: () => void;
    const run = runLocal(
      ['up', '--watch'],
      baseIo(lines(), {
        env,
        listProcesses: standingProcesses,
        watchUi: (_, told) => {
          report = told;
          return Promise.resolve({ close: () => Promise.resolve() });
        },
        interrupted: () => new Promise<void>((resolve) => (ctrlC = resolve)),
      }),
    );
    await vi.waitFor(() => expect(ctrlC).toBeDefined());
    await writeFile(join(paths.build, 'built-from.json'), JSON.stringify(CODE));

    report({ ok: true, ms: 1 });

    await vi.waitFor(() => expect(note()).rejects.toThrow('ENOENT'));
    ctrlC();
    expect(await run).toBe(0);
    // What the watched builds read, so the local copy's screens say when they were built.
    expect(env['CREDO_BUILD_TIME']).toBe('on');
  });

  it('keeps the data when a stopped environment has lost its build: stop says the next up builds it', async () => {
    await left({});
    await rm(paths.build, { recursive: true, force: true });
    const stopping = lines();

    expect(await runLocal(['stop'], baseIo(stopping, { alive: () => false }))).toBe(0);
    expect(stopping.out).toContain(
      '  build folder: not there; the next pnpm local up builds it again',
    );

    const said = lines();
    expect((await upAgain(said)).status).toBe(0);
    expect(await records()).toBe('my rows');
  });

  it('resumes a run that was not stopped and is gone, saying so, with its data', async () => {
    await left({});
    const said = lines();

    const { status, startedFrom } = await upAgain(said);

    expect(status).toBe(0);
    expect(said.out.slice(0, 2)).toEqual([
      'the environment had not been stopped (a crash or a restart): it is resumed',
      'resuming the stopped environment: its data is kept, and nothing is rebuilt since the code is the same; this may take up to 5 s, until 12:34',
    ]);
    expect(buildNew).not.toHaveBeenCalled();
    // the keeper finds the handle marked, so it takes up the data and seeds nothing
    expect(startedFrom).toEqual([{ build: 'old build', stopped: { at: '12:34' } }]);
    expect(await records()).toBe('my rows');
  });

  it('is not stopped by other programs that hold the old numbers now', async () => {
    await left({});
    const said = lines();
    const listProcesses = () => [
      // this very `up`, under the old keeper's number
      { pid: 40, command: `node --import tsx /x/scripts/src/local-main.ts up` },
      { pid: 41, command: '/usr/sbin/another' },
      { pid: 43, command: 'vim audit' },
      { pid: 42, command: 'node server.js' },
      // a BFF of another stack, whose number is not the handle's
      { pid: 77, command: 'node --import tsx /x/bff/src/main.ts' },
    ];

    expect((await upAgain(said, { listProcesses })).status).toBe(0);
  });

  it.each([0, 1, 2, 3])(
    'refuses and changes nothing while one of its own processes runs (%i)',
    async (at) => {
      await left({});
      const before = await readHandle();
      const said = lines();
      const own = standingProcesses()[at];
      const name = ['keeper', 'c-storage', 'the audit service', 'the BFF'][
        [40, 41, 43, 42].indexOf(own.pid)
      ];
      const build = vi.fn(() => Promise.reject(new Error('must not build')));

      const status = await runLocal(['up'], baseIo(said, { build, listProcesses: () => [own] }));

      expect(status).toBe(2);
      expect(said.err).toEqual([
        'the environment was not stopped and not all of it is gone: nothing was changed',
        `${name} (pid ${own.pid}) is still running`,
        'run pnpm local stop, then pnpm local up; a port another program holds has to be freed first',
      ]);
      expect(build).not.toHaveBeenCalled();
      expect(await readHandle()).toEqual(before);
      expect(await records()).toBe('my rows');
      expect(await readFile(paths.keeperLog, 'utf8')).toBe('the run before\n');
    },
  );

  it('refuses a run that was not stopped while one of its ports is held, and names the port', async () => {
    await left({});
    const before = await readHandle();
    const said = lines();
    const stranger = createHttpServer();
    await new Promise<void>((resolve) => stranger.listen(ports.bff, resolve));
    try {
      expect(await runLocal(['up'], baseIo(said))).toBe(2);
    } finally {
      await new Promise((resolve) => stranger.close(resolve));
    }
    expect(said.err[1]).toBe(`port ${ports.bff} (the BFF) is taken`);
    expect(await readHandle()).toEqual(before);
  });

  it('refuses a run that was not stopped whose data is not whole, naming what is missing and down', async () => {
    await left({});
    await rm(join(paths.data, 'records.db'));
    const before = await readHandle();
    const said = lines();

    expect(await runLocal(['up'], baseIo(said))).toBe(2);
    expect(said.err).toEqual([
      `the environment was not stopped, and its data is not whole: ${join(paths.data, 'records.db')} is missing`,
      'nothing was changed; pnpm local down deletes every company on this copy, your shops included, with what is left of the data, and pnpm local up then makes a new one',
    ]);
    expect(await readHandle()).toEqual(before);
    expect((await stat(join(paths.build, 'c-storage'))).isFile()).toBe(true);
    expect(existsSync(paths.lock)).toBe(false);
  });

  it('changes nothing when the processes cannot be listed, or the handle cannot be trusted', async () => {
    await left({});
    const said = lines();
    const listProcesses = () => {
      throw new Error('no ps');
    };

    expect(await runLocal(['up'], baseIo(said, { listProcesses }))).toBe(2);
    expect(said.err).toEqual([
      'the processes could not be listed (no ps), so it cannot be told whether the environment still runs: nothing was changed',
    ]);

    await writeFile(paths.handle, 'not json');
    const unread = lines();
    expect(await runLocal(['up'], baseIo(unread))).toBe(2);
    expect(unread.err[0]).toContain('already up');
    expect(await records()).toBe('my rows');
  });

  it('after a keeper that will not end on a resume, sends the person to up again, not down', async () => {
    await left();
    const said = lines();
    const dead = await startProcess(process.execPath, ['-e', 'process.exit(3)'], {
      env: {},
      logFile: join(root, 'keeper-stub.log'),
    });
    const stuck = { ...dead, stop: () => new Promise<void>(() => undefined) };

    await runLocal(['up'], baseIo(said, { keeper: () => Promise.resolve(stuck), settleMs: 50 }));

    expect(said.err.at(-1)).toContain('then run pnpm local up again');
    expect(await records()).toBe('my rows');
  });

  it('builds, starts the keeper, waits for the front and prints where to go and how to sign in', async () => {
    const port = await freePort();
    const said = lines();
    const keeper = await standIn(port, 80);
    const kept: { current: Started | null } = { current: null };
    const build = vi.fn(() =>
      Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
    );
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build,
          keeper: async () => (kept.current = await keeper()),
        }),
      );

      expect(status).toBe(0);
      expect(build).toHaveBeenCalledWith(paths.build);
      expect(said.out[0]).toBe(
        'building c-storage and the UI, then starting the stack: this may take up to 5 s, until 12:34',
      );
      expect(said.out).toContain('still working');
      // a stopped environment from before this piece holds no passkey, so no operator line
      expect(said.out.slice(-2)).toEqual([
        `the environment is up at http://localhost:${port}`,
        'the invited operator joins by http://localhost:3180/operator/join#tok, which makes a real passkey on this device',
      ]);
      expect(said.err).toEqual([]);
    } finally {
      await kept.current?.stop();
    }
  });

  it('prints the operator’s line when the handle holds a passkey', async () => {
    const port = await freePort();
    const said = lines();
    const keeper = await standIn(port, 60, { operatorPasskey: PASSKEY });
    const kept: { current: Started | null } = { current: null };
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
          keeper: async () => (kept.current = await keeper()),
        }),
      );

      expect(status).toBe(0);
      expect(said.out.slice(-3)).toEqual([
        `the environment is up at http://localhost:${port}`,
        `the operator signs in at http://localhost:${port}/operator with the sign-in button alone: this local stack answers for its passkey, and no device is asked`,
        'the invited operator joins by http://localhost:3180/operator/join#tok, which makes a real passkey on this device',
      ]);
      expect(said.out.join('\n')).not.toContain('cred-id');
      expect(said.out.join('\n')).not.toContain('not-a-key');
    } finally {
      await kept.current?.stop();
    }
  });

  it('prints what the keeper said of the shops, between the address and the operator’s lines', async () => {
    const port = await freePort();
    const said = lines();
    const shops = ['Tiệm Thử: http://x, sign in as chu', 'each shop was made with the password x'];
    const keeper = await standIn(port, 60, {}, { shops });
    const kept: { current: Started | null } = { current: null };
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
          keeper: async () => (kept.current = await keeper()),
        }),
      );

      expect(status).toBe(0);
      expect(said.out.slice(-4)).toEqual([
        `the environment is up at http://localhost:${port}`,
        ...shops,
        'the invited operator joins by http://localhost:3180/operator/join#tok, which makes a real passkey on this device',
      ]);
    } finally {
      await kept.current?.stop();
    }
  });

  it('refuses a file of shops that does not read, with 2, before anything is built or changed', async () => {
    await writeFile(paths.companies, '[{');
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, stopped: { at: '09:00' } }));
    const before = await readFile(paths.handle, 'utf8');
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));

    expect(await runLocal(['up'], baseIo(said, { build }))).toBe(2);

    expect(said.out).toEqual([]);
    expect(said.err[0]).toContain(`${paths.companies} does not read: `);
    expect(said.err[1]).toBe('nothing was changed');
    expect(build).not.toHaveBeenCalled();
    expect(await readFile(paths.handle, 'utf8')).toBe(before);
  });

  it('names a keeper that will not end, within the bound, and leaves its folder', async () => {
    const said = lines();
    const dead = await startProcess(process.execPath, ['-e', 'process.exit(3)'], {
      env: {},
      logFile: join(root, 'keeper-stub.log'),
    });
    const stuck = { ...dead, stop: () => new Promise<void>(() => undefined) };

    const status = await runLocal(
      ['up'],
      baseIo(said, {
        build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
        keeper: () => Promise.resolve(stuck),
        settleMs: 150,
      }),
    );

    expect(status).toBe(1);
    expect(said.err[0]).toContain('the environment did not come up');
    expect(said.err[1]).toContain(
      `the keeper (pid ${dead.child.pid}) did not end in 0.15 s and is left running`,
    );
    expect(said.err[1]).toContain(
      `kill ${dead.child.pid}, then run pnpm local down, which deletes this new copy`,
    );
    expect((await stat(paths.dir)).isDirectory()).toBe(true);
  });

  it('starts over a folder a failed removal left, and never reads a stale log as its own', async () => {
    const port = await freePort();
    const said = lines();
    const keeper = await standIn(port, 60);
    await writeFile(paths.keeperLog, 'listening: the stale run\n');
    await mkdir(paths.data, { recursive: true });
    await writeFile(join(paths.data, 'records.db'), 'stale');
    const kept: { current: Started | null } = { current: null };
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
          keeper: async () => (kept.current = await keeper()),
        }),
      );

      expect(status).toBe(0);
      expect(await readFile(paths.keeperLog, 'utf8')).not.toContain('stale');
      expect(await stat(join(paths.data, 'records.db')).catch(() => null)).toBeNull();
    } finally {
      await kept.current?.stop();
    }
  });

  it('fails plainly, and cleans up, when the handle it waited for cannot be read', async () => {
    const port = await freePort();
    const said = lines();
    const script = `
      require('fs').writeFileSync(${JSON.stringify(paths.handle)}, 'not json');
      require('http').createServer((_, r) => r.end('ok')).listen(${port}, '127.0.0.1', () => console.log('listening'));
      setTimeout(() => {}, 20000);`;
    const kept: { current: Started | null } = { current: null };

    const status = await runLocal(
      ['up'],
      baseIo(said, {
        ports: { ...ports, front: port },
        build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
        keeper: async () =>
          (kept.current = await startProcess(process.execPath, ['-e', script], {
            env: {},
            logFile: paths.keeperLog,
          })),
      }),
    );

    expect(status).toBe(1);
    expect(said.err[0]).toContain('the environment did not come up');
    await expect(stat(paths.dir)).rejects.toThrow('ENOENT');
  });

  it('resumes a stopped environment: its data is kept, nothing is rebuilt, a fresh handle replaces the stopped one', async () => {
    const port = await freePort();
    const said = lines();
    const keeper = await standIn(port, 60);
    await mkdir(paths.data, { recursive: true });
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeFile(join(paths.data, 'records.db'), 'my rows');
    await writeFile(join(paths.build, 'c-storage'), 'binary');
    await writeFile(join(paths.build, 'audit'), 'binary');
    await writeFile(join(paths.build, 'built-from.json'), JSON.stringify(CODE));
    await writeFile(paths.keeperLog, 'listening: the previous run\n');
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, stopped: { at: '09:00' } }));
    const build = vi.fn(() => Promise.reject(new Error('must not build')));
    const kept: { current: Started | null } = { current: null };
    try {
      const status = await runLocal(
        ['up'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build,
          keeper: async () => (kept.current = await keeper()),
        }),
      );

      expect(status).toBe(0);
      expect(said.out[0]).toBe(
        'resuming the stopped environment: its data is kept, and nothing is rebuilt since the code is the same; this may take up to 5 s, until 12:34',
      );
      expect(build).not.toHaveBeenCalled();
      expect(await readFile(join(paths.data, 'records.db'), 'utf8')).toBe('my rows');
      expect(await readFile(paths.keeperLog, 'utf8')).not.toContain('previous');
      expect(((await readHandle()) as Handle).stopped).toBeUndefined();
    } finally {
      await kept.current?.stop();
    }
  });

  it('builds new, and says why, when the stopped environment’s data is not intact', async () => {
    const said = lines();
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, stopped: { at: '09:00' } }));
    const build = vi.fn(() => Promise.reject(new Error('no go')));

    const status = await runLocal(['up'], baseIo(said, { build }));

    expect(status).toBe(1);
    expect(build).toHaveBeenCalledWith(paths.build);
    expect(said.out[0]).toBe(
      'the stopped environment’s data is not intact, so it starts new: building c-storage and the UI, then starting the stack: this may take up to 5 s, until 12:34',
    );
  });

  it('keeps the stopped environment, data and handle, when a resume fails', async () => {
    const said = lines();
    await mkdir(paths.data, { recursive: true });
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeFile(join(paths.data, 'records.db'), 'my rows');
    await writeFile(join(paths.build, 'c-storage'), 'binary');
    await writeFile(join(paths.build, 'audit'), 'binary');
    await writeFile(join(paths.build, 'built-from.json'), JSON.stringify(CODE));
    await writeHandle(paths, handleOf({ ports, dataDir: paths.data, stopped: { at: '09:00' } }));

    const status = await runLocal(
      ['up'],
      baseIo(said, {
        keeper: () =>
          startProcess(process.execPath, ['-e', 'process.exit(3)'], {
            env: {},
            logFile: paths.keeperLog,
          }),
      }),
    );

    expect(status).toBe(1);
    expect(await readFile(join(paths.data, 'records.db'), 'utf8')).toBe('my rows');
    expect(((await readHandle()) as Handle).stopped).toEqual({ at: '09:00' });
    // the way that keeps everything first, the one that deletes after it
    expect(said.err.slice(1)).toEqual([KEEP_LINE(''), DELETE_LINE]);
  });

  /** A keeper that dies before it listens. */
  const dying = () =>
    startProcess(process.execPath, ['-e', 'process.exit(3)'], {
      env: {},
      logFile: paths.keeperLog,
    });

  it('after a failed resume, names the folder whose code ran the data last, and keeps naming it', async () => {
    await left();
    const older = { ...CODE, worktree: '/x/older' };
    for (const attempt of [1, 2]) {
      const said = lines();
      buildNew.mockClear();

      expect(
        await runLocal(['up'], baseIo(said, { build: buildNew, code: () => older, keeper: dying })),
      ).toBe(1);

      expect(said.err.slice(1), `attempt ${attempt}`).toEqual([
        KEEP_LINE(' (/x/main)'),
        DELETE_LINE,
      ]);
      // the builds never ran the data, so the next `up` makes them again
      expect(buildNew).toHaveBeenCalledOnce();
      expect(await note()).toEqual({ ...CODE, clean: false });
    }
  });

  it('names no folder after a failed resume when no note says which, and leaves none behind', async () => {
    await left();
    await rm(join(paths.build, 'built-from.json'));
    const said = lines();

    expect(await runLocal(['up'], baseIo(said, { build: buildNew, keeper: dying }))).toBe(1);

    expect(said.err.slice(1)).toEqual([KEEP_LINE(''), DELETE_LINE]);
    await expect(note()).rejects.toThrow('ENOENT');
  });

  /** A lock as an `up` of process `pid` leaves it. */
  const lockOf = async (pid: number) => {
    await mkdir(paths.lock);
    await writeFile(join(paths.lock, String(pid)), '');
  };
  const runningUp = (pid: number) => [
    `a pnpm local up is running (pid ${pid}): nothing was changed`,
    `wait for it, or end it with Ctrl-C in its terminal; if pid ${pid} is no pnpm local up, remove ${paths.lock}`,
  ];
  /** The lock's own leftovers beside it: none may stay. */
  const locks = async () => (await readdir(root)).filter((name) => name.includes('.lock'));

  /** An `up` held inside its build: what it has built so far stands until `fail` is called. */
  async function building(over: Partial<LocalIo> = {}) {
    await left();
    let fail!: () => void;
    let cleanup: (() => void) | undefined;
    const forget = vi.fn();
    const run = runLocal(
      ['up'],
      baseIo(lines(), {
        code: () => ({ ...CODE, commit: 'c2' }),
        beforeSignalEnds: (given) => {
          cleanup = given;
          return forget;
        },
        build: async (dir) => {
          await mkdir(dir, { recursive: true });
          await writeFile(join(dir, 'c-storage'), 'half a build');
          await new Promise<void>((_, reject) => (fail = () => reject(new Error('no go'))));
          throw new Error('unreached');
        },
        ...over,
      }),
    );
    await vi.waitFor(() => expect(fail).toBeDefined());
    return { run, fail, forget, signal: () => cleanup!() };
  }

  it('refuses a second up while one builds, and leaves the first one’s build and lock as they are', async () => {
    const first = await building();
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));

    expect(await runLocal(['up'], baseIo(said, { build }))).toBe(2);

    expect(said.out).toEqual([]);
    expect(said.err).toEqual(runningUp(process.pid));
    expect(build).not.toHaveBeenCalled();
    expect(await readFile(join(`${paths.build}.next`, 'c-storage'), 'utf8')).toBe('half a build');
    expect(await locks()).toEqual([basename(paths.lock)]);
    first.fail();
    expect(await first.run).toBe(1);
    expect(first.forget).toHaveBeenCalledOnce();
    expect(await locks()).toEqual([]);
  });

  it.each(['stop', 'down'])('refuses %s while an up runs, and changes nothing', async (verb) => {
    const first = await building();
    const said = lines();
    const before = await readHandle();

    expect(await runLocal([verb], baseIo(said))).toBe(2);

    expect(said.out).toEqual([]);
    expect(said.err).toEqual(runningUp(process.pid));
    expect(await readHandle()).toEqual(before);
    expect(await records()).toBe('my rows');
    first.fail();
    await first.run;
  });

  it('gives the lock back when a signal ends it', async () => {
    const first = await building();
    expect(await locks()).toEqual([basename(paths.lock)]);

    first.signal();

    expect(await locks()).toEqual([]);
    first.fail();
    await first.run;
  });

  it('never removes a lock another has taken since', async () => {
    const first = await building();
    await rm(paths.lock, { recursive: true });
    await lockOf(4242);

    first.fail();
    await first.run;

    expect(await readdir(paths.lock)).toEqual(['4242']);
  });

  it('gives the lock back after a success, a failed start and an error thrown', async () => {
    await left();
    expect((await upAgain(lines())).status).toBe(0);
    expect(await locks()).toEqual([]);

    await rm(paths.dir, { recursive: true });
    await left();
    expect(await runLocal(['up'], baseIo(lines(), { keeper: dying }))).toBe(1);
    expect(await locks()).toEqual([]);

    const code = () => {
      throw new Error('no git');
    };
    await expect(runLocal(['up'], baseIo(lines(), { code }))).rejects.toThrow('no git');
    expect(await locks()).toEqual([]);
  });

  it('takes over the lock of an up whose process is gone, saying so in one line', async () => {
    await left();
    await lockOf(4242);
    const said = lines();

    expect((await upAgain(said, { alive: (pid) => pid !== 4242 })).status).toBe(0);

    expect(said.out[0]).toBe('the lock of a pnpm local up that is gone (pid 4242) is taken over');
    expect(said.out[1]).toContain('resuming the stopped environment');
    expect(await locks()).toEqual([]);
  });

  it('says nothing of a takeover another made first', async () => {
    await left();
    await lockOf(4242);
    const said = lines();
    const alive = () => {
      rmSync(join(paths.lock, '4242'));
      return false;
    };

    expect((await upAgain(said, { alive })).status).toBe(0);
    expect(said.out.join('\n')).not.toContain('taken over');
  });

  it('takes an empty lock folder as nobody’s', async () => {
    await left();
    await mkdir(paths.lock);
    const said = lines();

    expect((await upAgain(said)).status).toBe(0);
    expect(said.err).toEqual([]);
    expect(await locks()).toEqual([]);
  });

  it('changes nothing when the lock cannot be taken', async () => {
    await mkdir(paths.lock);
    await writeFile(join(paths.lock, 'stray'), '');
    const said = lines();

    expect(await runLocal(['up'], baseIo(said))).toBe(2);
    expect(said.err).toEqual([
      `the lock ${paths.lock} could not be taken: nothing was changed; remove it and try again`,
    ]);

    await rm(paths.lock, { recursive: true });
    await writeFile(paths.lock, 'a file');
    await expect(runLocal(['up'], baseIo(lines()))).rejects.toThrow('ENOTDIR');
    expect(await locks()).toEqual([basename(paths.lock)]);
  });

  it('refuses a flag it does not know, with the usage, before anything is touched', async () => {
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));

    expect(await runLocal(['up', '--wach'], baseIo(said, { build }))).toBe(2);
    expect(said.err).toEqual([
      'unknown flag --wach',
      'usage: pnpm local up [--watch] | status | activity <code> <record id> | stop | down',
    ]);
    expect(build).not.toHaveBeenCalled();
  });

  it('with --watch, after the stack is up, says what it watches and waits for Ctrl-C; a rebuild and an error are one line each and the watcher goes on', async () => {
    const port = await freePort();
    const said = lines();
    const keeper = await standIn(port, 40);
    const kept: { current: Started | null } = { current: null };
    const close = vi.fn(() => Promise.resolve());
    let ctrlC = () => undefined as void;
    let watched = '';
    try {
      const run = runLocal(
        ['up', '--watch'],
        baseIo(said, {
          ports: { ...ports, front: port },
          build: () => Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build }),
          keeper: async () => (kept.current = await keeper()),
          watchUi: (dir, report) => {
            // the lock is given back before the watcher starts, so another `up` may watch too
            expect(existsSync(paths.lock)).toBe(false);
            watched = dir;
            report({ ok: true, ms: 1234 });
            report({ ok: false, message: 'Unexpected token' });
            report({ ok: true, ms: 800 });
            return Promise.resolve({ close });
          },
          interrupted: () => new Promise<void>((resolve) => (ctrlC = resolve)),
        }),
      );
      await vi.waitFor(() => expect(watched).not.toBe(''));
      expect(close).not.toHaveBeenCalled();
      ctrlC();

      expect(await run).toBe(0);
      expect(watched).toBe(join(paths.build, 'ui'));
      expect(close).toHaveBeenCalledOnce();
      expect(said.out.slice(-6)).toEqual([
        `watching the UI's sources (ui/); each saved change is rebuilt into ${join(paths.build, 'ui')}`,
        `reload http://localhost:${port} to see it; a rebuild takes a few seconds`,
        'Ctrl-C stops the watcher only: the stack keeps running, and pnpm local stop stops it, keeping its data',
        '12:34 rebuilt the UI in 1.2 s',
        '12:34 rebuilt the UI in 0.8 s',
        'the watcher is stopped; the stack keeps running',
      ]);
      expect(said.err).toEqual(['12:34 the UI did not build, still watching: Unexpected token']);
    } finally {
      await kept.current?.stop();
    }
  });

  it('with --watch on a stack already up, starts only the watcher: no build, no keeper', async () => {
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));
    const keeper = vi.fn(() => Promise.reject(new Error('must not start')));
    const held: boolean[] = [];
    const watchUi = vi.fn(() => {
      held.push(existsSync(paths.lock));
      return Promise.resolve({ close: () => Promise.resolve() });
    });
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeFile(join(paths.build, 'built-from.json'), JSON.stringify(CODE));
    await writeHandle(paths, handleOf({ dataDir: paths.data }));

    const status = await runLocal(
      ['up', '--watch'],
      baseIo(said, { build, keeper, watchUi, listProcesses: standingProcesses }),
    );
    // the screens now follow the sources, so no later `up` takes them for a commit's
    await expect(stat(join(paths.build, 'built-from.json'))).rejects.toThrow('ENOENT');

    expect(status).toBe(0);
    expect(build).not.toHaveBeenCalled();
    expect(keeper).not.toHaveBeenCalled();
    expect(watchUi).toHaveBeenCalledWith(join(paths.build, 'ui'), expect.any(Function));
    expect(held).toEqual([false]);
    expect(said.out[0]).toBe(
      'the environment is already up: only the watcher starts, nothing is rebuilt or restarted',
    );
    expect(said.out[2]).toBe(
      'reload http://localhost:3180 to see it; a rebuild takes a few seconds',
    );
  });

  it('with --watch, ends with 1 and says so when the watcher cannot start', async () => {
    const said = lines();
    await mkdir(join(paths.build, 'ui'), { recursive: true });
    await writeHandle(paths, handleOf({ dataDir: paths.data }));

    const status = await runLocal(
      ['up', '--watch'],
      baseIo(said, { listProcesses: standingProcesses }),
    );

    expect(status).toBe(1);
    expect(said.err).toEqual(['the watcher did not start: not watched here']);
  });

  it('refuses when the environment has a handle already, before it builds anything', async () => {
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));
    await writeHandle(paths, handleOf({ dataDir: paths.data }));

    const status = await runLocal(
      ['up'],
      baseIo(said, { build, listProcesses: standingProcesses }),
    );

    expect(status).toBe(2);
    expect(build).not.toHaveBeenCalled();
    expect(said.err).toEqual([
      `the environment is already up: its handle is ${paths.handle}`,
      'nothing was changed; run pnpm local status to see what is up',
    ]);
    expect(await keeperOfHandle()).toBe(40);
  });

  it('refuses a taken port by naming it and its part, writes nothing and builds nothing', async () => {
    const said = lines();
    const build = vi.fn(() => Promise.reject(new Error('must not build')));
    const stranger = createHttpServer();
    await new Promise<void>((resolve) => stranger.listen(ports.cStorage, resolve));
    try {
      const status = await runLocal(['up'], baseIo(said, { build }));

      expect(status).toBe(2);
      expect(build).not.toHaveBeenCalled();
      expect(said.err).toEqual([
        `port ${ports.cStorage} (c-storage) is taken`,
        'nothing was changed; run pnpm local status to see what is up',
      ]);
      await expect(stat(paths.dir)).rejects.toThrow('ENOENT');
    } finally {
      await new Promise((resolve) => stranger.close(resolve));
    }
  });

  it('leaves nothing when the keeper dies at once: its log is the reason, and the folder is gone', async () => {
    const said = lines();
    const build = () =>
      Promise.resolve({ cStorage: 'c', audit: 'a', uiDir: 'u', dir: paths.build });
    const status = await runLocal(
      ['up'],
      baseIo(said, {
        build,
        keeper: () =>
          startProcess(process.execPath, ['-e', "console.log('no port for me'); process.exit(3)"], {
            env: {},
            logFile: paths.keeperLog,
          }),
      }),
    );

    expect(status).toBe(1);
    expect(said.err).toHaveLength(1);
    expect(said.err[0]).toContain(
      'the environment did not come up: the stack exited 3: no port for me',
    );
    await expect(stat(paths.dir)).rejects.toThrow('ENOENT');
  });

  it('leaves nothing when the build fails', async () => {
    const said = lines();

    const status = await runLocal(
      ['up'],
      baseIo(said, { build: () => Promise.reject(new Error('no go')) }),
    );

    expect(status).toBe(1);
    expect(said.err).toEqual(['the environment did not come up: no go']);
    await expect(stat(paths.dir)).rejects.toThrow('ENOENT');
  });
});

describe('a verb it does not know', () => {
  it('is refused with the usage, exit 2', async () => {
    const said = lines();

    expect(await runLocal(['sideways'], baseIo(said))).toBe(2);
    expect(said.err).toEqual([
      'usage: pnpm local up [--watch] | status | activity <code> <record id> | stop | down',
    ]);
  });
});
