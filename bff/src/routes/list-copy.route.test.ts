import {
  type CStorageClient,
  copyRoute,
  customersCopySchema,
  productsCopySchema,
  ROUTES,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docsIn, putInList } from '../../tests/lists';
import { staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

const LISTS = [
  {
    name: 'customers',
    schema: customersCopySchema,
    row: (over: object = {}) => ({ code: 'KH-1', name: 'Mai Linh', extra: {}, ...over }),
    save: { name: 'Renamed', extra: {} },
  },
  {
    name: 'products',
    schema: productsCopySchema,
    row: (over: object = {}) => ({
      code: 'SP-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: {},
      ...over,
    }),
    save: { name: 'Renamed', unit: 'bao', price: 1000, stocked: false, extra: {} },
  },
] as const;
type List = (typeof LISTS)[number];

const hold = (t: Tenant, list: List, over: object = {}) =>
  putInList(t.client, t.id, list.name, { id: newId(), ...list.row(), ...over });

/** The copy a call is sent; the status must be 200. */
async function copy(list: List, call: Tenant['rootCall'], version?: string) {
  const reply = await call.get(
    copyRoute(list.name) + (version === undefined ? '' : `?version=${version}`),
  );
  expect(reply.statusCode).toBe(200);
  return list.schema.parse(reply.json());
}

describe.each(LISTS)(
  'The $name copy is the list as it is stored, or "no change" while it stands',
  (list) => {
    it('answers the stored list untouched, its records in the order added, under the tag the store gives it', async () => {
      const t = await staffTenant(cs);
      expect(await copy(list, t.rootCall)).toEqual({
        changed: true,
        version: '',
        data: { records: [] },
      });
      await hold(t, list, { code: 'ZZ-2' });
      await hold(t, list, { code: 'AA-1' });
      await t.rootCall.send('POST', ROUTES[list.name], { ...list.row(), code: undefined });

      const stored = await t.client.getRecord(t.keys[list.name]);
      const answer = await copy(list, t.rootCall);

      expect(answer).toEqual({ changed: true, version: stored?.tag, data: stored?.data });
      expect((await docsIn(t.rootCall, list.name)).map(({ record }) => record.code)).toEqual([
        'ZZ-2',
        'AA-1',
        list.name === 'customers' ? 'KH-001' : 'SP-001',
      ]);
    });

    it('answers "no change" to the version just given, without reading the list', async () => {
      const read: string[] = [];
      const t = await staffTenant(cs, {
        wrap: (client) => ({
          ...client,
          getRecord: (key) => (read.push(key), client.getRecord(key)),
        }),
      });
      await hold(t, list);
      const { version } = await copy(list, t.rootCall);
      read.length = 0;

      expect(await copy(list, t.rootCall, version)).toEqual({ changed: false, version });
      expect(read).not.toContain(t.keys[list.name]);
    });

    it('moves with an add, a save, an import and a delete, each saying from what version to what', async () => {
      const t = await staffTenant(cs);
      const route = ROUTES[list.name];
      type Moved = { v: string; record: { id: string }; copy: { before: string; after: string } };
      let last!: Moved;
      const steps = [
        () => t.rootCall.send('POST', route, list.row()),
        () =>
          t.rootCall.send('PUT', `${route}/${last.record.id}`, { ...list.save, version: last.v }),
        () => t.rootCall.send('DELETE', `${route}/${last.record.id}`, { version: last.v }),
      ];
      for (const step of steps) {
        const { version } = await copy(list, t.rootCall);
        const reply = await step();
        expect(reply.statusCode).toBe(200);
        last = { ...last, ...reply.json<Moved>() };
        expect(last.copy).toEqual({
          before: version,
          after: (await copy(list, t.rootCall)).version,
        });
      }
      const { version } = await copy(list, t.rootCall);
      await t.rootCall.send('POST', `${route}/import`, { rows: [list.row({ code: 'AC-3' })] });
      expect((await copy(list, t.rootCall, version)).changed).toBe(true);
    });

    it('is the same for everybody signed in to the company who is sent it, and a 401 to no one signed in', async () => {
      const t = await staffTenant(cs);
      await hold(t, list);
      // the right to see customers, which their list asks and the products' does not
      const seeing = { 'customers.canView': true };
      const plain = await t.staff('PLAIN', { own: seeing });
      const priced = await t.staff('PRICED', { own: { ...seeing, 'prices.canView': true } });

      const stored = await copy(list, t.rootCall);
      expect(await copy(list, priced.call)).toEqual(stored);
      // The money in a list is sent to who may see it: the products lose their prices, the customers hold none.
      const sent = await copy(list, plain.call);
      if (list.name === 'customers') expect(sent).toEqual(stored);
      else {
        if (!stored.changed || !sent.changed) throw new Error('the list');
        expect(sent.version).toBe(`${stored.version}.n`);
        expect(sent.data.records.map(({ record }) => (record as { price?: number }).price)).toEqual(
          [undefined],
        );
        expect(
          stored.data.records.map(({ record }) => (record as { price?: number }).price),
        ).toEqual([95000]);
      }
      expect((await t.as('nobody').get(copyRoute(list.name))).statusCode).toBe(401);
    });

    it('refuses a version that is no version, and a query with more, with 400', async () => {
      const t = await staffTenant(cs);
      const { v } = await hold(t, list);
      for (const query of ['nothing', 'A'.repeat(64), '', `${v}&other=1`]) {
        const reply = await t.rootCall.get(`${copyRoute(list.name)}?version=${query}`);
        expect(reply.statusCode, query).toBe(400);
      }
    });

    it('sends a save that lands while the copy is answered at the next check at the latest', async () => {
      let late: (() => Promise<unknown>) | null = null;
      const t = await staffTenant(cs, {
        wrap: (client): CStorageClient => ({
          ...client,
          getRecord: async (key) => {
            const found = await client.getRecord(key);
            if (late && key.endsWith(`.${list.name}.list`)) {
              const write = late;
              late = null;
              await write();
            }
            return found;
          },
        }),
      });
      await hold(t, list, { code: 'AA-1' });
      late = () => putInList(t.client, t.id, list.name, { id: newId(), ...list.row() });
      const answered = await copy(list, t.rootCall);

      const next = await copy(list, t.rootCall, answered.version);
      expect(next.changed && next.data.records).toHaveLength(2);
    });

    it('is a 500 that names the list and never a record of it when what is stored does not parse', async () => {
      const t = await staffTenant(cs);
      const bad = newId();
      await t.client.putRecord(t.keys[list.name], { records: [{ v: bad, record: { id: bad } }] });

      const reply = await t.rootCall.get(copyRoute(list.name));

      expect(reply.statusCode).toBe(500);
      expect(reply.body).not.toContain(bad);
    });
  },
);

describe('The two lists’ copies move apart', () => {
  it('leaves the customers’ version where it was when a product is saved', async () => {
    const t = await staffTenant(cs);
    const [customers, products] = LISTS;
    await hold(t, customers);
    const { version } = await copy(customers, t.rootCall);
    await hold(t, products);
    expect(await copy(customers, t.rootCall, version)).toEqual({ changed: false, version });
  });
});
