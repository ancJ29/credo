import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { buildApp } from '@credo/bff';
import { createClient, deleteClient, listClients, ROOT_NAME } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  copyRoute,
  type CStorageClient,
  type Customer,
  DEVICE_HEADER,
  type Product,
  productRoutes,
  recordKeys,
  ROUTES,
  type SessionReply,
  type StaffCopyData,
  storedClientSchema,
  storedUserSchema,
} from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type DaysSink,
  type Fills,
  LOCAL_ROOT_PASSWORD,
  readShops,
  setUpShops,
  type Shop,
} from './local-companies';

// Invented shops, one of each shape: a sign-in code, an email with drawn letters, another code.
const FIRST = { code: 'mot-thu', name: 'Tiệm Thử Một', owner: { name: 'Chủ Một', code: 'CHU' } };
const SECOND = {
  code: 'hai-thu',
  name: 'Tiệm Thử Hai',
  markLetters: 'TH',
  owner: { name: 'Chủ Hai', email: 'Chu@Hai-Thu.example' },
};
const THIRD = { code: 'ba-thu', name: 'Tiệm Thử Ba', owner: { name: 'Chủ Ba', code: 'quay' } };
const ORIGIN = 'http://localhost:4000';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-local-companies-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

let files = 0;
const fileOf = async (content: unknown) => {
  const path = join(dir, `shops-${++files}.json`);
  await writeFile(path, typeof content === 'string' ? content : JSON.stringify(content));
  return path;
};

/** One start of the copy, its `made` kept from one to the next as the handle keeps it. */
async function start(storage: CStorageClient, shops: unknown, made: Record<string, string> = {}) {
  let noted = made;
  const lines = await setUpShops({
    storage,
    path: await fileOf(shops),
    origin: ORIGIN,
    made,
    note: (now) => {
      noted = now;
      return Promise.resolve();
    },
  });
  return { lines, made: noted };
}

const signIn = async (storage: CStorageClient, code: string, name: string, password: string) => {
  const app = buildApp({
    storage,
    now: Date.now,
    origin: 'http://localhost',
    serviceKey: 'a test',
    logger: false,
  });
  const reply = await app.inject({
    method: 'POST',
    url: ROUTES.signIn,
    headers: { [CLIENT_HEADER]: code, [DEVICE_HEADER]: 'device-test-0001' },
    payload: { name, password },
  });
  await app.close();
  return reply;
};

const tenantOf = (records: Map<string, unknown>, code: string) =>
  recordKeys.tenant(storedClientSchema.parse(records.get(recordKeys.client(code))).id);

const settingsOf = (records: Map<string, unknown>, code: string) =>
  records.get(tenantOf(records, code).settings) as Record<
    string,
    { record: Record<string, unknown> }
  >;

const snapshot = (records: Map<string, unknown>) => JSON.stringify([...records].sort());

describe('the shops of the local copy', () => {
  it('are made empty, each owner signing in by their own name and by "root" with the one password', async () => {
    const { storage } = memoryStorage();

    const { lines, made } = await start(storage, [FIRST, SECOND, THIRD]);

    expect(lines).toEqual([
      `Tiệm Thử Một: ${ORIGIN}/login?client-code=mot-thu, sign in as chu`,
      `Tiệm Thử Hai: ${ORIGIN}/login?client-code=hai-thu, sign in as chu@hai-thu.example`,
      `Tiệm Thử Ba: ${ORIGIN}/login?client-code=ba-thu, sign in as quay`,
      `each shop was made with the password ${LOCAL_ROOT_PASSWORD}`,
    ]);
    expect(Object.keys(made).sort()).toEqual(['ba-thu', 'hai-thu', 'mot-thu']);
    for (const [code, name] of [
      ['mot-thu', 'chu'],
      ['mot-thu', 'CHU'],
      ['hai-thu', 'chu@hai-thu.example'],
      ['ba-thu', 'quay'],
    ]) {
      for (const typed of [name, ROOT_NAME]) {
        const reply = await signIn(storage, code, typed, LOCAL_ROOT_PASSWORD);
        expect(reply.json(), `${code} ${typed}`).toMatchObject({ user: { root: true } });
        expect((await signIn(storage, code, typed, 'Demo1234?')).statusCode).toBe(401);
      }
    }
  });

  it('open every section of Settings with no first setup, and take the letters given', async () => {
    const { records, storage } = memoryStorage();

    await start(storage, [FIRST, SECOND]);

    for (const code of ['mot-thu', 'hai-thu']) {
      expect(settingsOf(records, code)).not.toHaveProperty('settings-shown');
      expect(settingsOf(records, code)).not.toHaveProperty('first-setup');
    }
    expect(settingsOf(records, 'hai-thu').config.record.markLetters).toBe('TH');
    expect(settingsOf(records, 'mot-thu').config.record).not.toHaveProperty('markLetters');
    expect(settingsOf(records, 'hai-thu')['signin-methods'].record).toMatchObject({
      code: true,
      email: true,
    });
    expect(settingsOf(records, 'mot-thu')['signin-methods'].record).toMatchObject({ email: false });
  });

  it('are made once: a second start changes nothing, and a new entry is added to a kept copy', async () => {
    const { records, storage } = memoryStorage();
    const first = await start(storage, [FIRST]);
    const before = snapshot(records);

    const again = await start(storage, [FIRST], first.made);

    expect(again).toEqual(first);
    expect(snapshot(records)).toBe(before);
    const more = await start(storage, [FIRST, THIRD], first.made);
    expect(more.lines[1]).toBe(`Tiệm Thử Ba: ${ORIGIN}/login?client-code=ba-thu, sign in as quay`);
    expect((await listClients(storage)).map(({ code }) => code).sort()).toEqual([
      'ba-thu',
      'mot-thu',
    ]);
  });

  it('leave a company made by hand under their code as it is, to the byte', async () => {
    const { records, storage } = memoryStorage();
    await createClient(storage, { code: 'mot-thu', name: 'Của tôi', madeAt: 1 });
    const before = snapshot(records);

    const { lines, made } = await start(storage, [FIRST]);

    expect(lines).toEqual([
      'Tiệm Thử Một: the code mot-thu holds a company already, left as it is',
    ]);
    expect(made).toEqual({});
    expect(snapshot(records)).toBe(before);
  });

  it('do not come back once deleted, and a company made later under the code is left', async () => {
    const { records, storage } = memoryStorage();
    const first = await start(storage, [FIRST]);
    const index = await storage.getRecord(recordKeys.client('mot-thu'));
    await deleteClient(storage, {
      code: 'mot-thu',
      index: { ...storedClientSchema.parse(index!.data), tag: index!.tag },
      by: newId(),
      now: Date.now,
    });

    const after = await start(storage, [FIRST], first.made);

    expect(after.lines).toEqual(['Tiệm Thử Một: deleted on this copy, not made again']);
    expect(await listClients(storage)).toEqual([]);
    await createClient(storage, { code: 'mot-thu', name: 'Của tôi', madeAt: 1 });
    const before = snapshot(records);
    expect((await start(storage, [FIRST], first.made)).lines).toEqual([
      'Tiệm Thử Một: the code mot-thu holds a company already, left as it is',
    ]);
    expect(snapshot(records)).toBe(before);
  });

  /** A store that refuses the write of a root's new password, the last step of a shop's making. */
  const failingAtTheLast = (storage: CStorageClient, over: Partial<CStorageClient> = {}) => ({
    ...storage,
    putRecord: (key: string, data: unknown, tag: string | null) => {
      const user = storedUserSchema.safeParse(data);
      if (user.success && user.data.passwordAt > 0) return Promise.reject(new Error('disk full'));
      return storage.putRecord(key, data, tag);
    },
    ...over,
  });

  it('that fail part way are removed, said in one line, and the others are still made', async () => {
    const { records, storage } = memoryStorage();
    await createClient(storage, { code: 'ba-thu', name: 'Của tôi', madeAt: 1 });
    const before = snapshot(records);

    const { lines, made } = await start(failingAtTheLast(storage), [FIRST, THIRD]);

    expect(lines).toEqual([
      expect.stringMatching(/^Tiệm Thử Một: not made: PUT \S+ answered \d+$/),
      'Tiệm Thử Ba: the code ba-thu holds a company already, left as it is',
    ]);
    expect(made).toEqual({});
    expect(snapshot(records)).toBe(before);
  });

  it('that cannot be removed either say both reasons', async () => {
    const { storage } = memoryStorage();
    const broken = failingAtTheLast(storage, {
      removeRecord: () => Promise.reject(new Error('no removal')),
    });

    const { lines } = await start(broken, [FIRST]);

    expect(lines[0]).toContain('; and it could not be removed: no removal');
  });

  it('are none where there is no file, or an empty one, and the line names it', async () => {
    const { records, storage } = memoryStorage();
    const absent = join(dir, 'absent.json');
    const options = { storage, origin: ORIGIN, made: {}, note: () => Promise.resolve() };

    expect(await setUpShops({ ...options, path: absent })).toEqual([
      `no shops: there is no file ${absent}, so no company is made`,
    ]);
    const empty = await fileOf([]);
    expect(await setUpShops({ ...options, path: empty })).toEqual([
      `no shops: ${empty} names none, so no company is made`,
    ]);
    expect(records.size).toBe(0);
  });

  it('are not made from a file that does not read, and why is said', async () => {
    const shop = (over: Record<string, unknown>) => [{ ...FIRST, ...over }];
    const cases: [unknown, string][] = [
      ['[{', 'JSON'],
      [{}, 'the file: '],
      [shop({ code: 'Not A Code' }), '0.code: '],
      [shop({ code: 'operator' }), '0.code: a code kept from companies'],
      [shop({ name: '' }), '0.name: '],
      [shop({ colour: '#fff' }), 'colour'],
      [shop({ markLetters: 'ABC' }), '0.markLetters: one or two letters the app draws'],
      [shop({ owner: { name: 'Chủ' } }), '0.owner: a code or an email'],
      [shop({ owner: { name: 'Chủ', code: 'a b c' } }), '0.owner.code: a code'],
      [shop({ owner: { name: 'Chủ', email: 'chu' } }), '0.owner.email: '],
      [[FIRST, { ...THIRD, code: FIRST.code }], '1: the code mot-thu stands twice'],
    ];
    for (const [content, why] of cases) {
      const path = await fileOf(content);
      const read = await readShops(path);
      expect(read, why).toContain(`${path} does not read: `);
      expect(read).toContain(why);
    }
    const folder = join(dir, 'a-folder');
    await mkdir(folder);
    expect(await readShops(folder)).toContain(`${folder} does not read: EISDIR`);
    const { records, storage } = memoryStorage();
    const { lines } = await start(storage, '[{');
    expect(lines).toEqual([expect.stringMatching(/^no shop was made: .*does not read/)]);
    expect(records.size).toBe(0);
  });

  it('are refused where one names a kind there is none of, the kinds named', async () => {
    const read = await readShops(await fileOf([{ ...FIRST, kind: 'nothing' }]));

    expect(read).toContain(
      `0.kind: a kind of \`pnpm seed\`: ${DEMO_KINDS.map((kind) => kind.key).join(', ')}`,
    );
  });

  it('are read as the file holds them', async () => {
    const read = (await readShops(await fileOf([FIRST]))) as { shops: Shop[] };

    expect(read.shops).toEqual([FIRST]);
  });
});

/** The product's own app over its own store, listening on a free port of this machine, as the front stands before it. */
async function listening(storage: CStorageClient, down: () => boolean = () => false) {
  const app = buildApp({
    storage,
    now: Date.now,
    origin: 'http://localhost',
    serviceKey: 'a test',
    logger: false,
  });
  const calls: string[] = [];
  app.addHook('onRequest', async (request, reply) => {
    calls.push(request.url);
    // the sealed calls of a fill alone: a shop's making goes by the back end's own code, in this process
    if (down() && request.url === '/api/request') {
      await reply.status(503).send({ error: 'Unavailable' });
    }
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as AddressInfo;
  return { app, calls, origin: `http://127.0.0.1:${port}` };
}

describe('a shop of the local copy that names a kind', () => {
  const KIND = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
  const SHOP = { ...FIRST, kind: KIND.key };
  let server: Awaited<ReturnType<typeof listening>>;
  let store: ReturnType<typeof memoryStorage>;
  beforeEach(async () => {
    store = memoryStorage();
    server = await listening(store.storage);
  });
  afterEach(() => server.app.close());

  /** A start of the copy at the listening address. */
  const up = async (
    shops: unknown,
    made: Record<string, string> = {},
    fills?: Fills,
    days?: DaysSink,
  ) => {
    let noted = made;
    let notedFills: Fills = fills ?? {};
    const every: Fills[] = [];
    const lines = await setUpShops({
      storage: store.storage,
      path: await fileOf(shops),
      origin: server.origin,
      made,
      fills,
      days,
      note: (now, filled) => {
        noted = now;
        notedFills = filled;
        every.push(filled);
        return Promise.resolve();
      },
    });
    return { lines, made: noted, fills: notedFills, every };
  };
  const notWhole = `${SHOP.name}: its making or filling did not end, so it may not be whole; unless you finished it by hand, to make it new: pnpm local down (it deletes every shop on this copy), then pnpm local up`;
  /** The owner's session and what the lists hold. */
  const asRoot = async () => {
    const reply = await signIn(store.storage, SHOP.code, ROOT_NAME, LOCAL_ROOT_PASSWORD);
    const { authId } = reply.json<SessionReply>();
    const headers = {
      [CLIENT_HEADER]: SHOP.code,
      [DEVICE_HEADER]: 'device-test-0001',
      [AUTH_HEADER]: authId,
    };
    const read = async <T>(name: 'customers' | 'products' | 'staff') =>
      (await server.app.inject({ method: 'GET', url: copyRoute(name), headers })).json<{
        data: T;
      }>().data;
    return {
      headers,
      products: async () =>
        (await read<{ records: { v: string; record: Product }[] }>('products')).records,
      customers: async () => (await read<{ records: { record: Customer }[] }>('customers')).records,
      people: async () => (await read<StaffCopyData>('staff')).people,
    };
  };
  const counts = async () => {
    const root = await asRoot();
    return [
      (await root.products()).length,
      (await root.customers()).length,
      (await root.people()).length,
    ];
  };
  const whole = [
    KIND.products.records.length,
    KIND.customers.records.length,
    KIND.staff.people.length + 1,
  ];
  const address = () => `${server.origin}/login?client-code=${SHOP.code}`;

  it('is filled as it is made, each of its people signing in with the one password, and its line says so', async () => {
    const { lines } = await up([SHOP]);

    expect(lines).toEqual([
      `${SHOP.name}: ${address()}, sign in as chu, filled as sportswear, each person signing in by their code`,
      `each shop was made with the password ${LOCAL_ROOT_PASSWORD}`,
    ]);
    expect(await counts()).toEqual(whole);
    for (const { code } of KIND.staff.people) {
      const reply = await signIn(store.storage, SHOP.code, code, LOCAL_ROOT_PASSWORD);
      expect([code, reply.statusCode]).toEqual([code, 200]);
    }
  }, 30_000);

  it('is never called again by a later start: a changed record, a deleted one and a changed entry are left as they are', async () => {
    const first = await up([SHOP]);
    const root = await asRoot();
    const [changed, deleted] = await root.products();
    const send = async (method: 'PUT' | 'DELETE', id: string, payload: object) =>
      (
        await server.app.inject({
          method,
          url: productRoutes.one(id),
          headers: root.headers,
          payload,
        })
      ).statusCode;
    const { record } = changed;
    expect(
      await send('PUT', record.id, {
        version: changed.v,
        name: 'Changed by hand',
        unit: record.unit,
        stocked: record.stocked,
        extra: record.extra,
      }),
    ).toBe(200);
    expect(await send('DELETE', deleted.record.id, { version: deleted.v })).toBe(200);
    const before = snapshot(store.records);
    const held = KIND.products.records[2];
    const { name } = held;
    server.calls.length = 0;
    try {
      held.name = 'The entry changed';
      const again = await up([SHOP], first.made);

      expect(again.lines[0]).toBe(`${SHOP.name}: ${address()}, sign in as chu`);
      expect(server.calls).toEqual([]);
      expect(snapshot(store.records)).toBe(before);
    } finally {
      held.name = name;
    }
  }, 30_000);

  it('is left as it is where the kind is added to the file after it was made', async () => {
    const first = await up([FIRST]);
    server.calls.length = 0;

    await up([SHOP], first.made);

    expect(server.calls).toEqual([]);
    expect(await counts()).toEqual([0, 0, 1]);
  });

  it('that cannot be filled says so in one line with the command, stays made, and is not tried again; the others go on', async () => {
    await server.app.close();
    server = await listening(store.storage, () => true);

    const first = await up([SHOP, THIRD]);

    expect(first.lines).toEqual([
      `${SHOP.name}: ${address()}, sign in as chu`,
      `${SHOP.name}: not filled: POST /api/auth/sign-in was refused with 503: Unavailable; by hand: pnpm seed --kind sportswear --areas settings,staff,customers,products,stock,flow --same-password (address ${server.origin}, code ${SHOP.code})`,
      `${THIRD.name}: ${server.origin}/login?client-code=ba-thu, sign in as quay`,
      `each shop was made with the password ${LOCAL_ROOT_PASSWORD}`,
    ]);
    expect(Object.keys(first.made).sort()).toEqual(['ba-thu', 'mot-thu']);
    expect(first.fills).toEqual({ 'mot-thu': 'filling', 'ba-thu': 'filled' });
    server.calls.length = 0;
    const again = await up([SHOP, THIRD], first.made, first.fills);
    expect(again.lines.filter((line) => line.includes('not filled'))).toEqual([]);
    expect(again.lines.slice(0, 2)).toEqual([
      `${SHOP.name}: ${address()}, sign in as chu`,
      notWhole,
    ]);
    expect(again.lines.filter((line) => line === notWhole)).toHaveLength(1);
    expect(server.calls).toEqual([]);
  });

  it('that meets a fault of the seed’s own says it on the same line, the shop still made', async () => {
    const { records } = KIND.products;
    try {
      KIND.products.records = null as unknown as typeof records;
      const { lines } = await up([SHOP]);

      expect(lines[1]).toMatch(/^Tiệm Thử Một: not filled: .*null.*; by hand: pnpm seed --kind/);
    } finally {
      KIND.products.records = records;
    }
  }, 30_000);

  it('is noted as filling before it is made and as filled after, and a later start says nothing of it', async () => {
    const first = await up([SHOP]);

    expect(first.every).toEqual([
      { 'mot-thu': 'filling' },
      { 'mot-thu': 'filling' },
      { 'mot-thu': 'filled' },
    ]);
    const again = await up([SHOP], first.made, first.fills);
    expect(again.lines).not.toContain(notWhole);
  }, 30_000);

  it('whose start ended part way through its fill says at each later start that it may not be whole, and nothing is written', async () => {
    const first = await up([SHOP]);
    const before = snapshot(store.records);
    server.calls.length = 0;

    for (let start = 0; start < 2; start++) {
      const again = await up([SHOP], first.made, { 'mot-thu': 'filling' });
      expect(again.lines[1]).toBe(notWhole);
      expect(again.fills).toEqual({ 'mot-thu': 'filling' });
    }

    expect(server.calls).toEqual([]);
    expect(snapshot(store.records)).toBe(before);
  }, 30_000);

  it('whose start ended before its id was noted says the same, and the company is left as it is', async () => {
    await createClient(store.storage, { code: SHOP.code, name: SHOP.name, madeAt: 1 });
    const before = snapshot(store.records);

    const again = await up([SHOP], {}, { 'mot-thu': 'filling' });

    expect(again.lines).toEqual([notWhole]);
    expect(again.made).toEqual({});
    expect(snapshot(store.records)).toBe(before);
  });

  it('whose code a company made by hand holds is noted as neither', async () => {
    await createClient(store.storage, { code: SHOP.code, name: 'Của tôi', madeAt: 1 });

    const first = await up([SHOP]);

    expect(first.fills).toEqual({});
  });

  it('whose days stop part way stays noted as filling', async () => {
    const days = KIND.days;
    try {
      KIND.days = {} as NonNullable<typeof days>;
      const first = await up([SHOP], {}, undefined, {} as DaysSink);

      expect(first.lines[1]).toContain('stopped, the shop left as it is');
      expect(first.fills).toEqual({ 'mot-thu': 'filling' });
    } finally {
      KIND.days = days;
    }
  }, 30_000);

  it('of a kind with no days is noted as filled, and nothing is said of days', async () => {
    const days = KIND.days;
    try {
      delete KIND.days;
      const first = await up([SHOP], {}, undefined, {} as DaysSink);

      expect(first.lines[0]).not.toContain('orders of the last');
      expect(first.fills).toEqual({ 'mot-thu': 'filled' });
    } finally {
      KIND.days = days;
    }
  }, 30_000);

  it('is filled whole again on a copy made new', async () => {
    await up([SHOP]);
    await server.app.close();
    store = memoryStorage();
    server = await listening(store.storage);

    await up([SHOP]);

    expect(await counts()).toEqual(whole);
  }, 30_000);
});
