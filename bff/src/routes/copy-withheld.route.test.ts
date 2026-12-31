import {
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  customersCopySchema,
  dayCopy,
  ordersCopySchema,
  productRoutes,
  stockCopySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof ordersTenant>>;

/** A driver: signed in, and sent none of these lists. */
const DRIVER = { 'deliveries.canDeliver': true };

/** The lists a right keeps from a person: the right that is taken off the office's to make who does not hold
 * one, a record the list holds, and what leaves it a record to tag. */
const KINDS = [
  {
    name: 'stock' as const,
    schema: stockCopySchema,
    lacking: { ...OFFICE_RIGHTS, 'products.canView': false },
    records: 1,
    holds: (w: Tenant) => w.ids.cement,
    async seed(w: Tenant) {
      const first = await w.office.call.get(productRoutes.stock(w.ids.cement));
      const { version } = first.json<{ version: string }>();
      const counted = await w.office.call.send('POST', productRoutes.count(w.ids.cement), {
        counted: 40,
        version,
      });
      expect(counted.statusCode).toBe(200);
    },
  },
  {
    name: 'customers' as const,
    schema: customersCopySchema,
    lacking: {
      ...OFFICE_RIGHTS,
      'customers.canView': false,
      'orders.canView': false,
      'orders.canEdit': false,
    },
    records: 2,
    holds: (w: Tenant) => w.ids.anh,
    seed: () => Promise.resolve(),
  },
  {
    name: dayCopy('orders', DAY),
    schema: ordersCopySchema,
    lacking: { ...OFFICE_RIGHTS, 'orders.canView': false },
    records: 1,
    holds: () => '"records":[{',
    async seed(w: Tenant) {
      await w.made();
    },
  },
];

describe.each(KINDS)('The $name copy is sent to who holds a right to it', (kind) => {
  async function tenant() {
    const w = await ordersTenant(cs);
    const clerk = await w.t.staff('CLERK', { department: kind.lacking });
    const driver = await w.t.staff('DRV-3', { department: DRIVER });
    await kind.seed(w);
    return { w, clerk, driver };
  }

  it('sends the office the whole list under the plain tag and a person without the right the list read as empty under a version that says so', async () => {
    const { w, clerk, driver } = await tenant();
    const url = copyRoute(kind.name);
    const office = kind.schema.parse((await w.office.call.get(url)).json());
    const sent = kind.schema.parse((await clerk.call.get(url)).json());
    if (!office.changed || !sent.changed) throw new Error('whole');
    expect(office.data.records).toHaveLength(kind.records);
    expect(office.version).not.toContain('.');
    expect(sent.data.records).toEqual([]);
    expect(sent.version).toBe(`${office.version}.w`);
    // a driver is sent the same, under marks of their own beside it (an order's prices and own fields)
    const driven = kind.schema.parse((await driver.call.get(url)).json());
    if (!driven.changed) throw new Error('whole');
    expect(driven.data).toEqual(sent.data);
    expect(driven.version).toMatch(/\.w$/);

    // asked again at the version each holds: no change, and never a refusal
    expect((await clerk.call.get(`${url}?version=${sent.version}`)).json()).toEqual({
      changed: false,
      version: sent.version,
    });
    // a copy made for the other is no copy at the same version: the list comes, in each one's own shape
    expect((await clerk.call.get(`${url}?version=${office.version}`)).json()).toMatchObject({
      changed: true,
      version: sent.version,
    });
    const given = await w.office.call.get(`${url}?version=${sent.version}`);
    expect(given.json()).toMatchObject({ changed: true, version: office.version });
  });

  it('answers the minute’s ask by the same rule: a right given or taken away brings the list at the next ask', async () => {
    const { w, clerk, driver } = await tenant();
    const ask = async (call: typeof clerk.call, held: Record<string, string>) =>
      (await call.send('POST', COPIES_ROUTE, { held })).json<CopiesReply>();
    const first = await ask(driver.call, { [kind.name]: '' });
    expect(first.moved[kind.name]?.data).toEqual({ records: [] });
    expect(first.moved[kind.name]?.version).toMatch(/\.w$/);
    expect(first.failed).toEqual([]);
    const bare = first.moved[kind.name]!.version;
    // held at what it was sent: nothing moves
    expect((await ask(driver.call, { [kind.name]: bare })).moved).toEqual({});
    // a person who holds the right, holding what the driver held, is sent the list whole, under its plain tag
    const given = await ask(w.office.call, { [kind.name]: bare });
    expect(given.moved[kind.name]?.version).toBe(bare.split('.')[0]);
    expect(JSON.stringify(given.moved[kind.name]?.data)).toContain(kind.holds(w));
    // and one without it, holding the plain tag, is sent the list read as empty
    const taken = await ask(clerk.call, { [kind.name]: given.moved[kind.name]!.version });
    expect(taken.moved[kind.name]?.data).toEqual({ records: [] });
  });
});

describe('A product’s own stock page', () => {
  it('still asks the right to see products', async () => {
    const w = await ordersTenant(cs);
    const clerk = await w.t.staff('CLERK', {
      department: { ...OFFICE_RIGHTS, 'products.canView': false },
    });
    expect((await clerk.call.get(productRoutes.stock(w.ids.cement))).statusCode).toBe(403);
  });
});
