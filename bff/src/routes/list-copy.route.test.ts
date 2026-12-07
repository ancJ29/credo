import { randomUUID } from 'node:crypto';
import {
  type CStorageClient,
  customersCopySchema,
  productsCopySchema,
  recordKeys,
  ROUTES,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { staffTenant } from '../../tests/staff';
import { bffOn, scoped, seedTenant, signIn, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Keys = ReturnType<typeof recordKeys.tenant>;

/** The two lists, each with its copy's route and schema, a record as stored, and a record's doc key. */
const LISTS = [
  {
    name: 'customers',
    one: 'customer',
    route: ROUTES.customers,
    copy: '/api/copies/customers',
    schema: customersCopySchema,
    key: (keys: Keys, id: string) => keys.customer(id),
    row: (over: object = {}) => ({ code: 'KH-1', name: 'Mai Linh', extra: {}, ...over }),
    save: { name: 'Renamed', extra: {} },
  },
  {
    name: 'products',
    one: 'product',
    route: ROUTES.products,
    copy: '/api/copies/products',
    schema: productsCopySchema,
    key: (keys: Keys, id: string) => keys.product(id),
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
type Call = Tenant['rootCall'];

/** A record written straight to c-storage, as the store keeps it. */
async function hold(t: Tenant, list: List, over: object = {}) {
  const record = { id: randomUUID(), ...list.row(), ...over };
  await t.client.putRecord(list.key(t.keys, record.id), record);
  return record;
}

/** The copy a call is sent; the status must be 200. */
async function copy(list: List, call: Call, version?: string) {
  const reply = await call.get(
    version === undefined ? list.copy : `${list.copy}?version=${version}`,
  );
  expect(reply.statusCode).toBe(200);
  return list.schema.parse(reply.json());
}

/** The whole answer, and the version it is at. */
async function whole(list: List, call: Call) {
  const answer = await copy(list, call);
  if (!answer.changed) throw new Error('a call with no version is answered whole');
  return answer;
}

/** The codes of a whole answer, in the order it holds them. */
const codesOf = (answer: Awaited<ReturnType<typeof whole>>) =>
  (Object.values(answer.data)[0] as Record<string, { code: string }>[]).map(
    (doc) => Object.values(doc).find((one) => typeof one === 'object')?.code,
  );

describe.each(LISTS)(
  'The $name copy is every record in one answer, or "no change" while the list stands',
  (list) => {
    it('answers every record in code order with its tag as its version when no version is sent', async () => {
      const t = await staffTenant(cs);
      await hold(t, list, { code: 'ZZ-2' });
      await hold(t, list, { code: 'AA-1' });
      const answer = await whole(list, t.rootCall);
      expect(codesOf(answer)).toEqual(['AA-1', 'ZZ-2']);
      // each record as its own page reads it
      for (const doc of Object.values(answer.data)[0] as Record<string, { id: string }>[]) {
        const record = doc[list.one];
        const one = await t.rootCall.get(`${list.route}/${record.id}`);
        expect(one.json()).toEqual(doc);
      }
    });

    it('answers "no change" to the version just given, without listing a record', async () => {
      const lists: string[] = [];
      const t = await staffTenant(cs, {
        wrap: (client) => ({
          ...client,
          listRecords: (prefix, after) => {
            lists.push(prefix);
            return client.listRecords(prefix, after);
          },
        }),
      });
      await hold(t, list);
      const { version } = await whole(list, t.rootCall);
      lists.length = 0;
      expect(await copy(list, t.rootCall, version)).toEqual({ changed: false, version });
      expect(lists).toEqual([]);
    });

    it('gives the old version the new list after an add, a save and an import', async () => {
      const t = await staffTenant(cs);
      const first = await t.rootCall.send('POST', list.route, list.row());
      expect(first.statusCode).toBe(200);
      const doc = first.json<Record<string, { id: string } & { version?: string }>>();
      const changes: (() => Promise<unknown>)[] = [
        () => t.rootCall.send('POST', list.route, list.row({ code: 'AB-2' })),
        async () => {
          const now = (await t.rootCall.get(`${list.route}/${doc[list.one].id}`)).json<{
            version: string;
          }>();
          return t.rootCall.send('PUT', `${list.route}/${doc[list.one].id}`, {
            ...list.save,
            version: now.version,
          });
        },
        () =>
          t.rootCall.send('POST', `${list.route}/import`, { rows: [list.row({ code: 'AC-3' })] }),
      ];
      for (const change of changes) {
        const held = (await whole(list, t.rootCall)).version;
        expect(((await change()) as { statusCode: number }).statusCode).toBe(200);
        const next = await copy(list, t.rootCall, held);
        expect(next.changed).toBe(true);
        expect(next.version).not.toBe(held);
      }
    });

    it('gives the root, a reader of the list and whoever may add or change an order the same version, and refuses someone without any of those with 403 before any read', async () => {
      const reads: string[] = [];
      const t = await staffTenant(cs, {
        wrap: (client: CStorageClient) => ({
          ...client,
          listRecords: (prefix, after) => {
            reads.push(prefix);
            return client.listRecords(prefix, after);
          },
          listTag: (prefix) => {
            reads.push(prefix);
            return client.listTag(prefix);
          },
        }),
      });
      await hold(t, list);
      const reader = await t.staff('READER', { own: { [`${list.name}.canView`]: true } });
      const maker = await t.staff('MAKER', { own: { 'orders.canCreate': true } });
      const changer = await t.staff('CHANGER', { own: { 'orders.canEdit': true } });
      const other = await t.staff('OTHER', {
        own: { [`${list.name === 'customers' ? 'products' : 'customers'}.canView`]: true },
      });
      const plain = await t.staff('PLAIN', { own: { 'staff.canCreate': true } });
      const root = (await whole(list, t.rootCall)).version;
      for (const person of [reader, maker, changer]) {
        expect((await whole(list, person.call)).version).toBe(root);
      }
      reads.length = 0;
      expect((await plain.call.get(list.copy)).statusCode).toBe(403);
      // seeing the other list is no sight of this one
      expect((await other.call.get(list.copy)).statusCode).toBe(403);
      expect((await other.call.get(list.route)).statusCode).toBe(403);
      expect(reads).toEqual([]);
    });

    it('refuses a version that is no tag with 400', async () => {
      const t = await staffTenant(cs);
      for (const version of ['nothing', 'A'.repeat(64), '']) {
        expect((await t.rootCall.get(`${list.copy}?version=${version}`)).statusCode, version).toBe(
          400,
        );
      }
      expect(
        (await t.rootCall.get(`${list.copy}?version=${'a'.repeat(64)}&other=1`)).statusCode,
      ).toBe(400);
    });

    it('sends a save that lands after the tag was read at the next check', async () => {
      let late: (() => Promise<unknown>) | null = null;
      const t = await staffTenant(cs, {
        wrap: (client: CStorageClient) => ({
          ...client,
          listRecords: async (prefix, after) => {
            const page = await client.listRecords(prefix, after);
            if (late && prefix.endsWith(`.${list.one}.`)) {
              const write = late;
              late = null;
              await write();
            }
            return page;
          },
        }),
      });
      await hold(t, list, { code: 'AA-1' });
      late = () => hold(t, list, { code: 'LATE-1' });
      const answered = await whole(list, t.rootCall);
      expect(codesOf(answered)).toEqual(['AA-1']);
      const next = await copy(list, t.rootCall, answered.version);
      expect(next.changed).toBe(true);
      if (next.changed) expect(codesOf(next)).toEqual(['AA-1', 'LATE-1']);
    });

    it('holds none of another company’s records in a company’s copy', async () => {
      const base = await bffOn(cs);
      await seedTenant(base.client, 'alpha');
      await seedTenant(base.client, 'beta');
      const call = async (code: string) => {
        const app = scoped(base.app, code);
        const authId = (await signIn(app)).body.authId;
        return {
          id: (await base.client.getRecord(recordKeys.client(code)))!.data as { id: string },
          get: (url: string) => app.inject({ method: 'GET', url, headers: withAuth(authId) }),
          send: (url: string, payload: object) =>
            app.inject({ method: 'POST', url, headers: withAuth(authId), payload }),
        };
      };
      const alpha = await call('alpha');
      const beta = await call('beta');
      expect((await alpha.send(list.route, list.row())).statusCode).toBe(200);
      const mine = list.schema.parse((await alpha.get(list.copy)).json());
      const theirs = list.schema.parse((await beta.get(list.copy)).json());
      expect(mine.changed && codesOf(mine)).toEqual([list.row().code]);
      expect(theirs.changed && codesOf(theirs)).toEqual([]);
      expect(theirs.version).not.toBe(mine.version);
    });
  },
);

describe('The two lists’ copies move apart', () => {
  it('leaves the customers’ version where it was when a product is saved', async () => {
    const t = await staffTenant(cs);
    const [customers, products] = LISTS;
    await hold(t, customers);
    const held = (await whole(customers, t.rootCall)).version;
    await hold(t, products);
    expect(await copy(customers, t.rootCall, held)).toEqual({ changed: false, version: held });
  });
});
