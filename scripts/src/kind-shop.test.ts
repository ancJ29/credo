import type { AddressInfo } from 'node:net';
import { buildApp } from '@credo/bff';
import { listClients, ROOT_NAME } from '@credo/bff/clients';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  ADDRESS_MAX,
  type ActivityClient,
  AUTH_HEADER,
  CANCEL_REASON_MAX,
  CLIENT_HEADER,
  copyRoute,
  deliveryRoutes,
  DEVICE_HEADER,
  LINES_MAX,
  type ListSetupDoc,
  NAME_MAX,
  NOTE_MAX,
  PROOF_MAX,
  ROUTES,
  type SessionReply,
  type StaffCopyData,
  vietnamDay,
} from '@credo/shared';
import { DEMO_KINDS, type DemoKind, demoKindOf } from '@credo/shared/demo-kinds';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { filledTo, SPARE_NOTES, SPARE_ORDERS } from './kind-shop-limits';
import { makeKindShop, type ShopStack } from './kind-shop';
import { createPhotoStore, newPhotoKey } from './running/photo-store';

/** The making over the product's own app and a store in memory, listening as the front does: no product is built. */
let store: ReturnType<typeof memoryStorage>;
let app: ReturnType<typeof buildApp>;
let stack: ShopStack;
beforeEach(async () => {
  store = memoryStorage();
  const key = newPhotoKey();
  const photos = createPhotoStore({
    keyId: key.keyId,
    secret: key.secret,
    allowedOrigin: () => 'http://localhost',
  });
  app = buildApp({
    storage: store.storage,
    now: Date.now,
    origin: 'http://localhost',
    serviceKey: 'a test',
    photoStore: photos.settingsAt(1),
    logger: false,
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as AddressInfo;
  stack = {
    storage: store.storage,
    url: `http://127.0.0.1:${port}`,
    // the log of the acts is another service, which nothing here reads
    activity: {
      append: () => Promise.resolve(),
    } as unknown as ActivityClient,
    photos: { store: photos.settingsAt(1), keep: photos.keep },
  };
});
afterEach(() => app.close());

const asRoot = async (code: string, password: string) => {
  const headers = { [CLIENT_HEADER]: code, [DEVICE_HEADER]: 'device-test-0001' };
  const { authId } = (
    await app.inject({
      method: 'POST',
      url: ROUTES.signIn,
      headers,
      payload: { name: ROOT_NAME, password },
    })
  ).json<SessionReply>();
  const of = async <T>(url: string) =>
    (
      await app.inject({ method: 'GET', url, headers: { ...headers, [AUTH_HEADER]: authId } })
    ).json<T>();
  const read = async <T>(url: string) => (await of<{ data: T }>(url)).data;
  return Object.assign(read, { of });
};

/** `run` with the kind's key standing for `kind`, as `pnpm seed` and the days read it. */
async function withKind<T>(kind: DemoKind, run: () => Promise<T>) {
  const at = DEMO_KINDS.findIndex(({ key }) => key === kind.key);
  const kinds = DEMO_KINDS as DemoKind[];
  const was = kinds[at];
  kinds[at] = kind;
  try {
    return await run();
  } finally {
    kinds[at] = was;
  }
}

type Records<T> = { records: { record: T }[] };
type Held = {
  id: string;
  status?: string;
  request?: unknown;
  outside?: { how: string };
  order?: { id: string };
  customer: { id: string; extra: Record<string, unknown> };
  name: string;
  state: string;
  note?: string;
  driverNote?: string;
  cancelReason?: string;
  lines: unknown[];
  extra: Record<string, unknown>;
};

/** Where the days of a making say how far they are: nowhere. */
const QUIET = () => undefined;

describe('the shop of a kind, for a command of the stack', () => {
  const KIND = demoKindOf('sportswear')!;

  it('fills a field to its last letter, ending in no space', () => {
    expect(filledTo('ab ', 6)).toBe('ab ab.');
    expect(filledTo('ab ', 5)).toBe('ab ab');
  });

  it('is told as one line: the filled shop, its people with a sign-in, the records at the limits and the empty company', async () => {
    const shop = await makeKindShop(stack, KIND, QUIET);

    expect(Object.keys(shop)).toEqual([
      'code',
      'name',
      'rootName',
      'rootPassword',
      'people',
      'limits',
      'empty',
    ]);
    expect(Object.keys(shop.limits)).toEqual(['customer', 'orders', 'deliveries']);
    expect(Object.keys(shop.empty)).toEqual(['code', 'rootName', 'rootPassword']);
    expect(shop.people).toHaveLength(KIND.staff.people.length);
    expect(Object.keys(shop.people[0])).toEqual([
      'code',
      'name',
      'password',
      'drives',
      'department',
    ]);
    expect(shop.people.some((one) => one.drives)).toBe(true);
    expect(shop.people.some((one) => !one.drives)).toBe(true);

    const read = await asRoot(shop.code, shop.rootPassword);
    const customers = await read<Records<Held>>(copyRoute('customers'));
    const customer = customers.records.find(({ record }) => record.id === shop.limits.customer)!;
    expect(customer.record.name).toHaveLength(NAME_MAX);
    expect(customer.record.extra['address']).toHaveLength(ADDRESS_MAX);

    const today = vietnamDay(Date.now());
    const orders = (await read<Records<Held>>(copyRoute(`orders/${today}` as 'staff'))).records.map(
      ({ record }) => record,
    );
    const [delivered, stopped] = shop.limits.orders.map((id) => orders.find((o) => o.id === id)!);
    expect(delivered.lines).toHaveLength(LINES_MAX);
    expect(delivered.note).toHaveLength(NOTE_MAX);
    expect(delivered.state).toBe('fulfilled');
    expect(stopped.state).toBe('cancelled');
    expect(stopped.cancelReason).toHaveLength(CANCEL_REASON_MAX);

    const notes = (
      await read<Records<Held>>(copyRoute(`deliveries/${today}` as 'staff'))
    ).records.map(({ record }) => record);
    const [done, failed] = shop.limits.deliveries.map((id) => notes.find((n) => n.id === id)!);
    expect(done.state).toBe('delivered');
    expect(done.driverNote).toHaveLength(NOTE_MAX);
    expect(failed.state).toBe('cancelled');
    expect(failed.cancelReason).toHaveLength(CANCEL_REASON_MAX);
    // the company's own fields stand beside those at the limits, and the limits' records hold theirs
    for (const [route, own, added] of [
      [ROUTES.orderFields, KIND.documents!.orders!, 'orderChannel'],
      [ROUTES.deliveryFields, KIND.documents!.deliveries!, 'crates'],
    ] as const) {
      const { setup } = await read.of<ListSetupDoc>(route);
      const keys = setup.customFields.map(({ key }) => key);
      expect(keys.slice(0, own.length)).toEqual(own.map(({ key }) => key));
      expect(keys).toContain(added);
      // no two of them read by one name
      expect(new Set(setup.customFields.map(({ label }) => label.vi)).size).toBe(keys.length);
    }
    expect(delivered.extra['orderChannel']).toBe('Zalo');
    expect(done.extra['crates']).toBe('12');

    const { photos } = await read.of<{ photos: unknown[] }>(deliveryRoutes.photo(done.id));
    expect(photos).toHaveLength(PROOF_MAX);

    // an order sent with a carrier and not delivered, and a waiting note of a customer with nothing to reach them by
    const [, , sent, noContact] = shop.limits.orders.map((id) => orders.find((o) => o.id === id)!);
    expect(sent).toMatchObject({ state: 'confirmed', outside: { how: 'carrier' } });
    const bare = notes.find((n) => n.id === shop.limits.deliveries[2])!;
    expect(bare.state).toBe('waiting');
    expect(bare.order?.id ?? noContact.id).toBe(noContact.id);
    expect(bare.customer.extra['phone']).toBeUndefined();
    expect(bare.customer.extra['address']).toBeDefined();

    // what a command may change stands outside the lists named: a draft, orders nobody was given, the driver's notes
    // the kind picks sizes and colours: one more order of ten lines, every size by three colours, with its note
    const bySize = orders.find((o) => o.id === shop.limits.orders[4])!;
    expect(bySize.lines).toHaveLength(10);
    for (const line of bySize.lines as { quantity: number; picks: { cells: unknown[] } }[]) {
      expect(line.picks.cells).toHaveLength(21);
      expect(line.quantity).toBe(210);
    }
    expect(notes.find((n) => n.id === shop.limits.deliveries[3])!.lines).toEqual(bySize.lines);
    const named = new Set([...shop.limits.orders, ...shop.limits.deliveries]);
    const drafts = orders.filter(
      (o) => o.state === 'draft' && o.customer.id === shop.limits.customer,
    );
    expect(drafts).toHaveLength(1);
    expect(
      orders.filter(
        (o) =>
          o.state === 'confirmed' &&
          !o.request &&
          !o.outside &&
          o.customer.id === shop.limits.customer &&
          !named.has(o.id),
      ),
    ).toHaveLength(SPARE_ORDERS);
    expect(
      notes.filter(
        (n) => n.state === 'waiting' && n.customer.id === shop.limits.customer && !named.has(n.id),
      ),
    ).toHaveLength(SPARE_NOTES);

    // the empty one holds the kind's settings, no record, and its first setup open
    const empty = await asRoot(shop.empty.code, shop.empty.rootPassword);
    const staff = await empty<StaffCopyData>(copyRoute('staff'));
    expect(staff.people).toHaveLength(1);
    expect(staff.setup.departments).toEqual([]);
    expect((await empty<Records<Held>>(copyRoute('customers'))).records).toEqual([]);
    expect((await empty<Records<Held>>(copyRoute('products'))).records).toEqual([]);
    const me = await app.inject({
      method: 'POST',
      url: ROUTES.signIn,
      headers: { [CLIENT_HEADER]: shop.empty.code, [DEVICE_HEADER]: 'device-test-0002' },
      payload: { name: ROOT_NAME, password: shop.empty.rootPassword },
    });
    expect(me.json()).toHaveProperty('firstSetup');
  }, 30_000);

  it('takes what a company holds as it is: priced products added to a form’s lines, no customer of its own, a person in no department, and nobody who drives', async () => {
    const kind = structuredClone(demoKindOf('hardware')!);
    delete kind.days;
    delete kind.staff.owner;
    kind.customers.records = [];
    // a department alone holds the right to deliver, and nobody stands in it
    kind.staff.base = { ...kind.staff.base, 'deliveries.canDeliver': false };
    for (const one of kind.staff.departments) {
      one.permissions = { ...one.permissions, 'deliveries.canDeliver': false };
    }
    kind.staff.departments.push({
      name: 'Chưa có ai',
      permissions: { 'deliveries.canDeliver': true },
      extra: {},
    });
    kind.staff.people[0].department = null;
    kind.flow = null;
    // a field picked on orders that no product has a word of: nothing to fill, no order more
    kind.products.fields.push({
      key: 'cut',
      label: { vi: 'Kiểu cắt', en: 'Cut' },
      kind: 'words',
      options: [],
      inList: false,
      pickedOnOrder: true,
    });

    const shop = await withKind(kind, () => makeKindShop(stack, kind, QUIET));

    expect(shop.people.filter((one) => one.drives)).toEqual([]);
    expect(shop.people.filter((one) => one.department === null)).toHaveLength(1);
    expect(shop.limits.orders).toHaveLength(4);
    expect(shop.limits.deliveries).toEqual([]);
    const read = await asRoot(shop.code, shop.rootPassword);
    expect((await read<Records<Held>>(copyRoute('products'))).records).toHaveLength(LINES_MAX);
  }, 30_000);

  it('adds no product to a company that holds as many as a form’s lines', async () => {
    const kind = demoKindOf('cloth')!;
    expect(kind.products.records).toHaveLength(LINES_MAX);

    const shop = await makeKindShop(stack, kind, QUIET);

    const read = await asRoot(shop.code, shop.rootPassword);
    const products = (await read<Records<Held>>(copyRoute('products'))).records;
    expect(products).toHaveLength(LINES_MAX);
  }, 30_000);

  it('throws where the days of the kind stop part way', async () => {
    const kind = structuredClone(KIND);
    kind.days = {} as NonNullable<typeof kind.days>;

    await expect(withKind(kind, () => makeKindShop(stack, kind, QUIET))).rejects.toThrow(
      'stopped, the shop left as it is',
    );
  }, 30_000);

  it('throws where a company cannot be made or filled, with the reason: nobody is handed half a shop', async () => {
    await expect(
      makeKindShop({ ...stack, url: 'http://127.0.0.1:1' }, KIND, QUIET),
    ).rejects.toThrow('not filled');
    await expect(makeKindShop(stack, KIND, QUIET)).rejects.toThrow(
      'the code shop-sportswear holds a company already',
    );
    expect((await listClients(store.storage)).map(({ code }) => code)).toEqual(['shop-sportswear']);
  }, 30_000);
});
