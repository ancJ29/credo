import {
  type CStorageClient,
  listImportRoute,
  ROUTES,
  savedCustomerSchema,
  savedProductSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docsIn } from '../../tests/lists';
import { staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** A company whose store's writes of one list (or any key ending with `suffix`) go through `write` once
 * the test sets it. `puts` counts the ones asked. */
async function watched(suffix: string, options: Parameters<typeof staffTenant>[1] = {}) {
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
        if (!key.endsWith(suffix)) return put();
        puts.push(key);
        return at.write ? at.write(put) : put();
      },
    }),
  });
  return { t, puts, at };
}

/** Holds the first write that reaches `at` until `release` is called, and lets the others through. */
function holdFirst(at: { write?: unknown }) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let first = true;
  at.write = async (put: () => Promise<never>) => {
    if (first) {
      first = false;
      await gate;
    }
    return put();
  };
  return release;
}

const LISTS = [
  {
    name: 'customers',
    kind: 'customer',
    route: ROUTES.customers,
    importRoute: listImportRoute('customers'),
    saved: savedCustomerSchema,
    row: (over: object = {}) => ({ name: 'Mai Linh', extra: { phone: '0901' }, ...over }),
    other: { name: 'Tên khác' },
  },
  {
    name: 'products',
    kind: 'product',
    route: ROUTES.products,
    importRoute: listImportRoute('products'),
    saved: savedProductSchema,
    row: (over: object = {}) => ({
      name: 'Xi măng',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: {},
      ...over,
    }),
    other: { price: 96000 },
  },
] as const;

describe.each(LISTS)('A $name add pressed again is one record', (list) => {
  const suffix = `.${list.name}.list`;

  it('is one record, one number and one entry, the same answer, when the id is sent twice one after the other', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(suffix, { activity: recorded.client });
    const id = newId();
    const row = list.row({ id });

    const first = list.saved.parse((await t.rootCall.send('POST', list.route, row)).json());
    const again = await t.rootCall.send('POST', list.route, row);
    const second = list.saved.parse(again.json());

    expect(again.statusCode).toBe(200);
    expect(second.record).toEqual(first.record);
    expect(second.v).toBe(first.v);
    expect(first.record.id).toBe(id);
    expect(first.record.code).toMatch(/-001$/);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
    expect(puts).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
    // the code is drawn once: the next record's is the next number
    const next = list.saved.parse(
      (await t.rootCall.send('POST', list.route, list.row({ id: newId() }))).json(),
    );
    expect(next.record.code).toMatch(/-002$/);
  });

  it('is one record when two presses run side by side and the list moved under the second', async () => {
    const recorded = recordingActivity();
    const { t, puts, at } = await watched(suffix, { activity: recorded.client });
    const row = list.row({ id: newId() });
    const release = holdFirst(at);

    const slow = t.rootCall.send('POST', list.route, row);
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    const quick = await t.rootCall.send('POST', list.route, row);
    release();
    const late = await slow;

    expect([quick.statusCode, late.statusCode]).toEqual([200, 200]);
    expect(list.saved.parse(late.json()).record).toEqual(list.saved.parse(quick.json()).record);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
  });

  it('is a 409 that carries the record, nothing written or entered, when the id holds other content', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(suffix, { activity: recorded.client });
    const row = list.row({ id: newId() });
    const first = list.saved.parse((await t.rootCall.send('POST', list.route, row)).json());

    const again = await t.rootCall.send('POST', list.route, { ...row, ...list.other });

    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: 'Conflict',
      current: { v: first.v, record: first.record },
    });
    expect(puts).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
  });

  it('answers a record someone corrected since as other content, and one that typed its code as the same where the code is the held one', async () => {
    const { t } = await watched(suffix);
    const row = list.row({ id: newId(), code: 'TYPED-1' });
    await t.rootCall.send('POST', list.route, row);

    expect((await t.rootCall.send('POST', list.route, row)).statusCode).toBe(200);
    expect(
      (await t.rootCall.send('POST', list.route, { ...row, code: ' typed-1 ' })).statusCode,
    ).toBe(200);
    expect(
      (await t.rootCall.send('POST', list.route, { ...row, code: 'TYPED-2' })).statusCode,
    ).toBe(409);
  });

  it('is still a 409 with no record for a typed code another record holds', async () => {
    const { t } = await watched(suffix);
    await t.rootCall.send('POST', list.route, list.row({ id: newId(), code: 'HELD-1' }));

    const taken = await t.rootCall.send(
      'POST',
      list.route,
      list.row({ id: newId(), code: 'HELD-1' }),
    );

    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'Conflict' });
  });

  it('adds two records when no id is sent, and is "taken" for a typed code, as before', async () => {
    const { t } = await watched(suffix);

    const [a, b] = [
      await t.rootCall.send('POST', list.route, list.row()),
      await t.rootCall.send('POST', list.route, list.row()),
    ];
    const typed = list.row({ code: 'T-1' });
    const [c, d] = [
      await t.rootCall.send('POST', list.route, typed),
      await t.rootCall.send('POST', list.route, typed),
    ];

    expect([a.statusCode, b.statusCode, c.statusCode, d.statusCode]).toEqual([200, 200, 200, 409]);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(3);
  });

  it('adds the record in a company whose list lacks the id, though another company holds it, and refuses an id that is no ulid, and an import row with one', async () => {
    const one = await watched(suffix);
    const other = await watched(suffix);
    const id = newId();
    await one.t.rootCall.send('POST', list.route, list.row({ id }));

    const added = await other.t.rootCall.send('POST', list.route, list.row({ id }));
    const bad = await other.t.rootCall.send('POST', list.route, list.row({ id: 'x' }));
    const imported = await other.t.rootCall.send('POST', list.importRoute, {
      rows: [list.row({ id, code: 'IM-1' })],
    });

    expect(added.statusCode).toBe(200);
    expect(bad.statusCode).toBe(400);
    expect(JSON.stringify(imported.json())).toContain('invalid');
    expect(await docsIn(other.t.rootCall, list.name)).toHaveLength(1);
  });
});
