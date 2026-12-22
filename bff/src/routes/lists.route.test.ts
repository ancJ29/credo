import {
  type ActivityEntry,
  CODE_TAKEN,
  CStorageError,
  type CStorageClient,
  IMPORT_CALL_ROWS,
  KINDS,
  newestOf,
  importCustomersReplySchema,
  importProductsReplySchema,
  listImportRoute,
  PERMISSIONS,
  RECORD_DELETED,
  ROUTES,
  savedCustomerSchema,
  savedProductSchema,
  ULID,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn, docsIn, putInList } from '../../tests/lists';
import { staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

/** The two lists, each with a row that holds and what a save sends. */
const LISTS = [
  {
    name: 'customers',
    kind: 'customer',
    route: ROUTES.customers,
    importRoute: listImportRoute('customers'),
    imported: importCustomersReplySchema,
    saved: savedCustomerSchema,
    code: 'KH-',
    row: (over: object = {}) => ({ code: 'KH-1', name: 'Mai Linh', extra: {}, ...over }),
    // A field of the row that is required, to leave out.
    required: ['code', 'name'],
    save: (over: object = {}) => ({ name: 'Mới', extra: { phone: '0901', zalo: 'kept' }, ...over }),
    badSaves: [{ phone: '0901' }, { name: '' }, { name: 'x'.repeat(201) }, { extra: 'text' }],
  },
  {
    name: 'products',
    kind: 'product',
    route: ROUTES.products,
    importRoute: listImportRoute('products'),
    imported: importProductsReplySchema,
    saved: savedProductSchema,
    code: 'SP-',
    row: (over: object = {}) => ({
      code: 'SP-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: {},
      ...over,
    }),
    required: ['code', 'name', 'unit', 'price', 'stocked'],
    save: (over: object = {}) => ({
      name: 'Xi măng PCB40',
      unit: 'tấn',
      price: 1_850_000,
      stocked: false,
      extra: { note: 'Giao tận nơi' },
      ...over,
    }),
    badSaves: [
      { name: '' },
      { extra: 'text' },
      { price: 0 },
      { price: -5 },
      { price: 95000.5 },
      { price: '95000' },
      { unit: '' },
      { unit: 'x'.repeat(21) },
      { stocked: 'yes' },
    ],
  },
] as const;
type List = (typeof LISTS)[number];

/** A record another person added, with the version it holds. */
const hold = (t: Tenant, list: List, over: object = {}) =>
  putInList(t.client, t.id, list.name, { id: newId(), ...list.row(), ...over });

const codesOf = async (t: Tenant, list: List) =>
  (await docsIn(t.rootCall, list.name)).map(({ record }) => record.code);

/** The root's import of rows; an answer that is not a 200 fails on its status. */
async function imported(t: Tenant, list: List, rows: unknown[]) {
  const reply = await t.rootCall.send('POST', list.importRoute, { rows });
  expect(reply.statusCode).toBe(200);
  return list.imported.parse(reply.json()).results;
}
const outcome = (result: { kind: string; reason?: string }) =>
  result.kind === 'added' ? 'added' : result.reason;

/** A clerk's add, answered as the app reads it. */
async function added(call: Call, list: List, row: object) {
  const reply = await call.send('POST', list.route, row);
  expect(reply.statusCode).toBe(200);
  return list.saved.parse(reply.json());
}
const one = (list: List, id: string) => `${list.route}/${id}`;

/** A company whose store's writes to the list go through `write` once the test sets it: it may do the
 * write, or answer or throw in its place. `puts` counts the ones asked since it was last emptied. */
async function watched(list: List, options: Parameters<typeof staffTenant>[1] = {}) {
  const puts: string[] = [];
  const at: {
    write?: (
      put: () => ReturnType<CStorageClient['putRecord']>,
    ) => ReturnType<CStorageClient['putRecord']>;
  } = {};
  const t: Tenant = await staffTenant(cs, {
    ...options,
    wrap: (client) => ({
      ...client,
      putRecord(key, data, ifTag) {
        const put = () => client.putRecord(key, data, ifTag);
        // the sessions' and the staff's own writes are not the list's
        if (!key.endsWith(`.${list.name}.list`)) return put();
        puts.push(key);
        return at.write ? at.write(put) : put();
      },
    }),
  });
  return { t, puts, at };
}
const down = () => Promise.reject(new CStorageError(503, 'down'));
const unanswered = async (put: () => Promise<unknown>) => {
  await put();
  throw new CStorageError(null, 'c-storage did not answer a put');
};

describe.each(LISTS)('Every write to the $name asks its own right on the server', (list) => {
  const READS = { [`${list.name}.canView`]: true };
  const WRITES = [
    { act: 'an add', right: 'canCreate', send: (call: Call) => call.send('POST', list.route, {}) },
    {
      act: 'a save',
      right: 'canEdit',
      send: (call: Call) => call.send('PUT', one(list, newId()), {}),
    },
    {
      act: 'a delete',
      right: 'canDelete',
      send: (call: Call) => call.send('DELETE', one(list, newId()), {}),
    },
    {
      act: 'an import',
      right: 'root alone',
      send: (call: Call) => call.send('POST', list.importRoute, { rows: [list.row()] }),
    },
  ];

  it('refuses each, 403 before the body is read, to a person who holds every other right, and to one not signed in, 401', async () => {
    const { t, puts } = await watched(list);

    for (const { act, right, send } of WRITES) {
      const others = PERMISSIONS.filter((id) => id !== `${list.name}.${right}`);
      const person = await t.staff(right.toUpperCase().replace(' ', '-'), {
        own: Object.fromEntries(others.map((id) => [id, true])),
      });
      expect((await send(person.call)).statusCode, act).toBe(403);
      expect((await send(t.as('nobody'))).statusCode, act).toBe(401);
    }

    expect(puts).toEqual([]);
  });

  it('lets a person with that one right do it, without the sight of the list', async () => {
    const t = await staffTenant(cs);
    const held = await hold(t, list);
    const adder = await t.staff('ADDER', {
      own: { [`${list.name}.canCreate`]: true, 'prices.canView': true },
    });
    const changer = await t.staff('CHANGER', {
      own: { [`${list.name}.canEdit`]: true, 'prices.canView': true },
    });
    const remover = await t.staff('REMOVER', { own: { [`${list.name}.canDelete`]: true } });

    await added(adder.call, list, list.row({ code: 'A-1' }));
    const saved = await changer.call.send('PUT', one(list, held.record.id), {
      ...list.save(),
      version: held.v,
    });
    const gone = await remover.call.send('DELETE', one(list, held.record.id), {
      version: list.saved.parse(saved.json()).v,
    });

    expect([saved.statusCode, gone.statusCode]).toEqual([200, 200]);
    expect(await codesOf(t, list)).toEqual(['A-1']);
  });

  it('draws no line for who only sees: the sight of the list gives no write', async () => {
    const t = await staffTenant(cs);
    const reader = await t.staff('READER', { own: READS });

    for (const { act, send } of WRITES) {
      expect((await send(reader.call)).statusCode, act).toBe(403);
    }
  });
});

describe.each(LISTS)('An import of $name is one write, with a result a row', (list) => {
  it('adds the rows that hold in the order sent, each under a minted id and a version of its own, in one write', async () => {
    const { t, puts } = await watched(list);

    const results = await imported(t, list, [
      list.row({ code: 'kh-2', name: 'Two', extra: { phone: '0901 234 567', note: 'Gate 2' } }),
      'not an object',
      list.row({ code: 'KH-1', name: 'One' }),
    ]);

    expect(results.map(outcome)).toEqual(['added', 'invalid', 'added']);
    expect(puts).toHaveLength(1);
    const docs = await docsIn(t.rootCall, list.name);
    expect(docs.map(({ record }) => record)).toEqual(
      results.flatMap((result) =>
        // the import answers the record as made; the list keeps it with its form
        result.kind === 'added'
          ? [{ ...result.record, schemaVersion: newestOf(KINDS[list.kind]) }]
          : [],
      ),
    );
    expect(docs[0].record).toMatchObject({
      code: 'KH-2',
      name: 'Two',
      extra: { phone: '0901 234 567', note: 'Gate 2' },
    });
    expect(new Set(docs.flatMap(({ v, record }) => [v, record.id])).size).toBe(4);
    for (const { v, record } of docs) expect([v, record.id].join(' ')).toMatch(/^\S{26} \S{26}$/);
  });

  it('takes a whole call of rows, and answers 400 to a call with none, with more, or with a key it does not know', async () => {
    const t = await staffTenant(cs);
    const send = (payload: unknown) => t.rootCall.send('POST', list.importRoute, payload);
    const rows = (count: number) =>
      Array.from({ length: count }, (_, at) => list.row({ code: `X-${at}` }));

    const full = await imported(t, list, rows(IMPORT_CALL_ROWS));
    const answers = await Promise.all([
      send({ rows: [] }),
      send({ rows: rows(IMPORT_CALL_ROWS + 1) }),
      send({ rows: [list.row()], extra: 1 }),
      send({}),
    ]);

    expect(full).toHaveLength(IMPORT_CALL_ROWS);
    expect(answers.map((answer) => answer.statusCode)).toEqual([400, 400, 400, 400]);
    expect(await codesOf(t, list)).toHaveLength(IMPORT_CALL_ROWS);
  });

  it('refuses a row without something it needs, with an empty name, a key it does not know or an extra that is no object, and writes nothing where none holds', async () => {
    const { t, puts } = await watched(list);
    const without = list.required.map((field) => {
      const { [field]: _left, ...rest } = list.row({ code: 'A-1' }) as Record<string, unknown>;
      return rest;
    });

    const results = await imported(t, list, [
      ...without,
      list.row({ name: '   ' }),
      list.row({ password: 'x' }),
      list.row({ extra: [1] }),
    ]);

    expect(new Set(results.map(outcome))).toEqual(new Set(['invalid']));
    expect(puts).toEqual([]);
    expect(await codesOf(t, list)).toEqual([]);
  });

  it('reads a code in capitals, refuses one that is no code, one the list holds in any case and one twice in the file, and the one there stays as it was', async () => {
    const t = await staffTenant(cs);
    const held = await hold(t, list, { code: 'HELD-1', name: 'Held' });

    const results = await imported(t, list, [
      list.row({ code: 'held-1', name: 'Again' }),
      list.row({ code: ' new-1 ', name: 'First' }),
      list.row({ code: 'NEW-1', name: 'Second' }),
      ...['A', 'A'.repeat(21), 'has space', 'a.b'].map((code) => list.row({ code })),
      list.row({ code: 'NEW-2' }),
    ]);

    expect(results.map(outcome)).toEqual([
      'taken',
      'added',
      'taken',
      ...Array.from({ length: 4 }, () => 'invalid'),
      'added',
    ]);
    const docs = await docsIn(t.rootCall, list.name);
    expect(docs[0]).toEqual(held);
    expect(docs.slice(1).map(({ record }) => [record.code, record.name])).toEqual([
      ['NEW-1', 'First'],
      ['NEW-2', list.row().name],
    ]);
  });

  it('sends the same file again and has every row refused as already in the list', async () => {
    const t = await staffTenant(cs);
    const file = [list.row({ code: 'A-1' }), list.row({ code: 'A-2' })];
    await imported(t, list, file);

    expect((await imported(t, list, file)).map(outcome)).toEqual(['taken', 'taken']);
    expect(await codesOf(t, list)).toEqual(['A-1', 'A-2']);
  });

  it('is a 503 that added none of them when the store takes no write or the list moves at every try, and the same call sent again adds them all', async () => {
    const recorded = recordingActivity();
    const { t, at } = await watched(list, { activity: recorded.client });
    const rows = [list.row({ code: 'A-1' }), list.row({ code: 'A-2' })];
    const send = () => t.rootCall.send('POST', list.importRoute, { rows });

    at.write = down;
    const refused = await send();
    at.write = () => Promise.resolve('moved');
    const moved = await send();
    at.write = undefined;

    expect([refused.statusCode, moved.statusCode]).toEqual([503, 503]);
    expect(await codesOf(t, list)).toEqual([]);
    expect(recorded.entries.map(({ memo }) => (memo as { outcome: string }).outcome)).toEqual([
      'refused',
      'refused',
    ]);
    expect((await imported(t, list, rows)).map(outcome)).toEqual(['added', 'added']);
  });

  it('answers its rows as added, once, when the store wrote them and its answer was lost, one entry for each', async () => {
    const recorded = recordingActivity();
    const { t, at } = await watched(list, { activity: recorded.client });
    at.write = unanswered;

    const results = await imported(t, list, [list.row({ code: 'A-1' }), list.row({ code: 'A-2' })]);

    expect(results.map(outcome)).toEqual(['added', 'added']);
    expect(await codesOf(t, list)).toEqual(['A-1', 'A-2']);
    expect(recorded.entries).toMatchObject(
      results.map((result) => ({
        action: `${list.kind}.import`,
        memo: { before: null, after: (result as { record: object }).record, outcome: 'saved' },
      })),
    );
  });
});

describe('A product says whether its stock is kept, and a price is a whole number of đồng', () => {
  it('keeps stocked as sent, refuses one that is no yes or no, and a price that is not a whole number above zero or is above 10¹²', async () => {
    const t = await staffTenant(cs);
    const [, products] = LISTS;
    const bad = [
      ...['Có', 1, null].map((stocked) => ({ stocked })),
      ...[0, -5, 95000.5, '95000', 10 ** 12 + 1].map((price) => ({ price })),
    ];

    const results = await imported(t, products, [
      products.row({ code: 'A-1', stocked: true, price: 10 ** 12 }),
      products.row({ code: 'A-2', stocked: false }),
      ...bad.map((over, at) => products.row({ code: `B-${at}`, ...over })),
    ]);

    expect(results.map(outcome)).toEqual(['added', 'added', ...bad.map(() => 'invalid')]);
    expect((await docsIn(t.rootCall, 'products')).map(({ record }) => record)).toMatchObject([
      { stocked: true, price: 10 ** 12 },
      { stocked: false },
    ]);
  });
});

describe.each(LISTS)(
  'A $name code left empty is made by the server: after the highest, never given twice',
  (list) => {
    const noCode = (over: object = {}) => {
      const { code: _code, ...rest } = list.row() as Record<string, unknown>;
      return { ...rest, ...over };
    };
    const codeOf = async (t: Tenant, row: object) =>
      (await added(t.rootCall, list, row)).record.code;

    it('makes the first code with three digits, then the next after the highest in the list, with more digits past 999', async () => {
      const t = await staffTenant(cs);

      expect(await codeOf(t, noCode())).toBe(`${list.code}001`);
      await hold(t, list, { code: `${list.code}009` });
      expect(await codeOf(t, noCode())).toBe(`${list.code}010`);
      await hold(t, list, { code: `${list.code}999` });
      expect(await codeOf(t, noCode())).toBe(`${list.code}1000`);
    });

    it('draws the number in the write that uses it, and does not give a deleted record’s again', async () => {
      const { t, puts } = await watched(list);
      const made = await added(t.rootCall, list, noCode());
      expect(puts).toHaveLength(1);
      const gone = await t.rootCall.send('DELETE', one(list, made.record.id), { version: made.v });
      expect(gone.statusCode).toBe(200);

      expect(await codeOf(t, noCode())).toBe(`${list.code}002`);
    });

    it('gives adds made at the same moment a code each', async () => {
      const t = await staffTenant(cs);

      await Promise.all([1, 2, 3].map((n) => added(t.rootCall, list, noCode({ name: `N${n}` }))));

      expect((await codesOf(t, list)).sort()).toEqual([1, 2, 3].map((n) => `${list.code}00${n}`));
    });

    it('leaves a typed code as typed, and an import’s code required: a row without one is invalid and no number is drawn', async () => {
      const t = await staffTenant(cs);

      expect(await codeOf(t, list.row({ code: 'typed-1' }))).toBe('TYPED-1');
      expect((await imported(t, list, [noCode()])).map(outcome)).toEqual(['invalid']);
      expect(await codeOf(t, noCode())).toBe(`${list.code}001`);
    });
  },
);

describe.each(LISTS)('A clerk adds one of the $name as the import adds a row', (list) => {
  it('answers the record with its version and how its list moved, and enters it', async () => {
    const recorded = recordingActivity();
    const t = await staffTenant(cs, { activity: recorded.client });
    const first = await added(t.rootCall, list, list.row({ code: ' kh-9 ' }));
    const second = await added(t.rootCall, list, list.row({ code: 'KH-8' }));

    expect(first.record).toMatchObject({ ...list.row(), code: 'KH-9' });
    expect(first.record.id).toMatch(ULID);
    const { copy: _first, ...doc } = first;
    expect((await docsIn(t.rootCall, list.name))[0]).toEqual(doc);
    expect(first.copy.before).toBe('');
    expect(second.copy.before).toBe(first.copy.after);
    expect(recorded.entries[0]).toMatchObject({
      action: `${list.kind}.create`,
      targetId: first.record.id,
      memo: { before: null, after: first.record, outcome: 'saved' },
    });
  });

  it('refuses a code the list holds, in any case, 409, and a body with more or less than an add, 400, and writes nothing', async () => {
    const { t, puts } = await watched(list);
    await hold(t, list, { code: 'HELD-1' });
    const send = async (row: object) => (await t.rootCall.send('POST', list.route, row)).statusCode;
    const bad = [
      { id: 'not-an-id' },
      { version: newVersion() },
      { colour: 'red' },
      { code: 'A' },
      { name: '' },
      // the code alone may be left out of an add by hand
      ...list.required.filter((field) => field !== 'code').map((field) => ({ [field]: undefined })),
    ];

    expect([
      await send(list.row({ code: 'HELD-1' })),
      await send(list.row({ code: ' held-1 ' })),
    ]).toEqual([409, 409]);
    for (const over of bad) {
      expect(await send(list.row({ code: 'A-1', ...over })), JSON.stringify(over)).toBe(400);
    }

    expect(puts).toEqual([]);
    expect(await codesOf(t, list)).toEqual(['HELD-1']);
  });

  it('answers 503 when the store could not take the write, and the same add then lands', async () => {
    const { t, at } = await watched(list);
    at.write = down;
    const refused = await t.rootCall.send('POST', list.route, list.row());
    at.write = undefined;

    expect(refused.statusCode).toBe(503);
    expect((await added(t.rootCall, list, list.row())).record.code).toBe(list.row().code);
  });
});

describe.each(LISTS)('One of the $name is saved over the version it was read at', (list) => {
  const save = (call: Call, id: string, version: unknown, over: object = {}) =>
    call.send('PUT', one(list, id), { ...list.save(over), version });

  it('stores every value sent over the one read, keeps its id, its code and its place, and answers it with its new version', async () => {
    const t = await staffTenant(cs);
    const held = await hold(t, list);
    await hold(t, list, { code: 'ZZ-9' });

    const reply = await save(t.rootCall, held.record.id, held.v);

    expect(reply.statusCode).toBe(200);
    const { copy, ...doc } = list.saved.parse(reply.json());
    expect(doc.record).toEqual({ ...held.record, ...list.save() });
    expect(doc.v).not.toBe(held.v);
    expect((await docsIn(t.rootCall, list.name))[0]).toEqual(doc);
    expect(copy.after).not.toBe(copy.before);
  });

  it('changes the code in the one save, in capitals, and keeps it where the save leaves it out', async () => {
    const t = await staffTenant(cs);
    const held = await hold(t, list);

    const changed = list.saved.parse(
      (await save(t.rootCall, held.record.id, held.v, { code: 'new-7' })).json(),
    );
    expect(changed.record.code).toBe('NEW-7');

    const left = list.saved.parse(
      (await save(t.rootCall, held.record.id, changed.v, { name: 'Again' })).json(),
    );
    expect(left.record).toMatchObject({ code: 'NEW-7', name: 'Again' });
    expect(await codesOf(t, list)).toEqual(['NEW-7']);
  });

  it('refuses a code another record holds, 409 marked CODE_TAKEN with no current, and writes nothing; a newer record is still the conflict', async () => {
    const { t, puts } = await watched(list);
    const held = await hold(t, list);
    await hold(t, list, { code: 'ZZ-9' });
    puts.length = 0;

    const taken = await save(t.rootCall, held.record.id, held.v, { code: 'zz-9' });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ details: CODE_TAKEN });
    expect(taken.json()).not.toHaveProperty('current');
    expect(puts).toEqual([]);
    expect(await codesOf(t, list)).toEqual([list.row().code, 'ZZ-9']);

    const own = await save(t.rootCall, held.record.id, held.v, { code: list.row().code });
    expect(own.statusCode).toBe(200);
    const stale = await save(t.rootCall, held.record.id, held.v, { code: 'ZZ-9' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toHaveProperty('current');
  });

  it('never gives again the number a change of the code frees, nor one a delete frees', async () => {
    const t = await staffTenant(cs);
    const first = await added(t.rootCall, list, {
      ...list.row(),
      code: undefined,
    });
    expect(first.record.code).toBe(`${list.code}001`);
    const moved = list.saved.parse(
      (await save(t.rootCall, first.record.id, first.v, { code: 'FREE-1' })).json(),
    );
    const second = await added(t.rootCall, list, { ...list.row(), code: undefined });
    expect(second.record.code).toBe(`${list.code}002`);

    const gone = await t.rootCall.send('DELETE', one(list, second.record.id), {
      version: second.v,
    });
    expect(gone.statusCode).toBe(200);
    const third = await added(t.rootCall, list, { ...list.row(), code: undefined });
    expect(third.record.code).toBe(`${list.code}003`);
    expect(moved.record.code).toBe('FREE-1');
  });

  it('lets two people save two records at once', async () => {
    const t = await staffTenant(cs);
    const [a, b] = [await hold(t, list, { code: 'A-1' }), await hold(t, list, { code: 'B-1' })];
    const clerk = await t.staff('CLERK', {
      own: { [`${list.name}.canEdit`]: true, 'prices.canView': true },
    });

    const replies = await Promise.all([
      save(t.rootCall, a.record.id, a.v, { name: 'Root’s' }),
      save(clerk.call, b.record.id, b.v, { name: 'Clerk’s' }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([200, 200]);
    const docs = await docsIn(t.rootCall, list.name);
    expect(docs.map(({ record }) => record.name)).toEqual(['Root’s', 'Clerk’s']);
  });

  it('refuses the second of two saves of one record, 409, with the first’s as it is now', async () => {
    const recorded = recordingActivity();
    const t = await staffTenant(cs, { activity: recorded.client });
    const held = await hold(t, list);
    const first = list.saved.parse(
      (await save(t.rootCall, held.record.id, held.v, { name: 'First' })).json(),
    );

    const second = await save(t.rootCall, held.record.id, held.v, { name: 'Second' });

    expect(second.statusCode).toBe(409);
    const { v, record } = first;
    expect(second.json<{ current: unknown }>().current).toEqual({ v, record });
    expect((await docIn(t.rootCall, list.name, held.record.id)).record.name).toBe('First');
    expect(recorded.entries.at(-1)).toMatchObject({ memo: { outcome: 'refused' } });
  });

  it('answers a save pressed again after its answer was lost, and another person’s of the same values, with the record as it is: written once, entered once', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(list, { activity: recorded.client });
    const held = await hold(t, list);
    const clerk = await t.staff('CLERK', {
      own: { [`${list.name}.canEdit`]: true, 'prices.canView': true },
    });
    const first = list.saved.parse((await save(t.rootCall, held.record.id, held.v)).json());
    const written = puts.length;

    const replies = [
      await save(t.rootCall, held.record.id, held.v),
      // the same values, the keys of `extra` in another order
      await save(clerk.call, held.record.id, held.v, {
        extra: Object.fromEntries(Object.entries(list.save().extra).reverse()),
      }),
    ];

    for (const reply of replies) {
      expect(reply.statusCode).toBe(200);
      expect(list.saved.parse(reply.json())).toEqual({
        ...first,
        copy: { before: first.copy.after, after: first.copy.after },
      });
    }
    expect(puts).toHaveLength(written);
    const entered = recorded.entries.filter(({ targetId }) => targetId === held.record.id);
    expect(entered).toMatchObject([{ action: `${list.kind}.save`, memo: { outcome: 'saved' } }]);
  });

  it('counts a save whose answer the store lost as saved', async () => {
    const { t, at } = await watched(list);
    const held = await hold(t, list);
    at.write = unanswered;

    const reply = await save(t.rootCall, held.record.id, held.v);

    expect(reply.statusCode).toBe(200);
    const { v, record } = list.saved.parse(reply.json());
    expect(await docIn(t.rootCall, list.name, held.record.id)).toEqual({ v, record });
  });

  it('answers 404 to an id that is no id and to one the list lacks, the second saying it is gone', async () => {
    const t = await staffTenant(cs);

    expect((await save(t.rootCall, 'nope', newVersion())).statusCode).toBe(404);
    const lacked = await save(t.rootCall, newId(), newVersion());
    expect(lacked.statusCode).toBe(404);
    expect(lacked.json()).toMatchObject({ details: RECORD_DELETED });
  });

  it('refuses a save carrying a code that is no code, an id or a value that does not fit, or lacking its version, 400, and writes nothing', async () => {
    const { t, puts } = await watched(list);
    const held = await hold(t, list);

    for (const over of [{ code: 'a b' }, { id: newId() }, { other: 1 }, ...list.badSaves]) {
      const reply = await save(t.rootCall, held.record.id, held.v, over);
      expect(reply.statusCode, JSON.stringify(over)).toBe(400);
    }
    for (const version of [undefined, 'not a tag']) {
      expect((await save(t.rootCall, held.record.id, version)).statusCode).toBe(400);
    }

    expect(puts).toEqual([]);
  });

  it('enters the one record before and after it and never the list: under 4 KB on a list of 1,000', async () => {
    const entries: ActivityEntry[] = [];
    const recorded = recordingActivity();
    const t = await staffTenant(cs, {
      activity: { ...recorded.client, log: (sent) => Promise.resolve(void entries.push(...sent)) },
    });
    const docs = Array.from({ length: 1000 }, (_, at) => ({
      v: newVersion(),
      record: { id: newId(), ...list.row({ code: `X-${at}` }) },
    }));
    await t.client.putRecord(t.keys[list.name], { records: docs });
    const [held] = docs;

    const reply = await save(t.rootCall, held.record.id, held.v);

    expect(reply.statusCode).toBe(200);
    const [entry] = entries;
    expect(entry).toMatchObject({
      action: `${list.kind}.save`,
      targetId: held.record.id,
      memo: { before: held.record, after: { ...held.record, ...list.save() } },
    });
    expect(JSON.stringify(entry.memo).length).toBeLessThan(4096);
  });
});

describe.each(LISTS)('One of the $name is deleted for good', (list) => {
  const remove = (call: Call, id: string, body: object) => call.send('DELETE', one(list, id), body);

  it('takes it out at the version read, its code free again, and enters it as it was', async () => {
    const recorded = recordingActivity();
    const t = await staffTenant(cs, { activity: recorded.client });
    const held = await hold(t, list);
    const kept = await hold(t, list, { code: 'ZZ-9' });

    const reply = await remove(t.rootCall, held.record.id, { version: held.v });

    expect(reply.statusCode).toBe(200);
    expect(await docsIn(t.rootCall, list.name)).toEqual([kept]);
    const again = await added(t.rootCall, list, list.row());
    expect(again.copy.before).toBe(reply.json<{ copy: { after: string } }>().copy.after);
    expect(recorded.entries[0]).toMatchObject({
      action: `${list.kind}.delete`,
      targetId: held.record.id,
      memo: { before: held.record, after: null, outcome: 'saved' },
    });
  });

  it('refuses a record saved since, 409 with it as it is now, one gone already, 404 that says so, and a body without its version or with more, 400', async () => {
    const t = await staffTenant(cs);
    const held = await hold(t, list);
    const now = await hold(t, list, { id: held.record.id, name: 'Someone else' });

    const stale = await remove(t.rootCall, held.record.id, { version: held.v });
    const gone = await remove(t.rootCall, newId(), { version: held.v });

    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: unknown }>().current).toEqual(now);
    expect(gone.statusCode).toBe(404);
    expect(gone.json()).toMatchObject({ details: RECORD_DELETED });
    for (const body of [{}, { version: now.v, id: 'x' }]) {
      expect((await remove(t.rootCall, held.record.id, body)).statusCode).toBe(400);
    }
    expect(await docsIn(t.rootCall, list.name)).toEqual([now]);
  });
});
