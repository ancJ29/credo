import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '@credo/bff';
import { createClient, deleteClient, listClients, ROOT_NAME } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  CLIENT_HEADER,
  type CStorageClient,
  DEVICE_HEADER,
  recordKeys,
  ROUTES,
  storedClientSchema,
  storedUserSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCAL_ROOT_PASSWORD, readShops, setUpShops, type Shop } from './local-companies';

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

  it('are read as the file holds them', async () => {
    const read = (await readShops(await fileOf([FIRST]))) as { shops: Shop[] };

    expect(read.shops).toEqual([FIRST]);
  });
});
