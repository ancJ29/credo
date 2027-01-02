import {
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  dayCopy,
  orderRoutes,
  type ProductDoc,
  productsCopySchema,
  ROUTES,
  savedOrderSchema,
  savedProductSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docsIn } from '../../tests/lists';

type Call = Parameters<typeof docsIn>[0];
/** The products as a call is sent them. */
const productsOf = async (call: Call) => (await docsIn(call, 'products')) as ProductDoc[];
import { DAY, OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';
import { newId } from '../ids';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The office's rights without the one to prices and the one that closes a driver's day (which collects), and a clerk who makes and saves with them. */
const NO_PRICES = { ...OFFICE_RIGHTS, 'prices.canView': false, 'deliveries.canEdit': false };

async function pricedTenant() {
  const w = await ordersTenant(cs);
  const clerk = await w.t.staff('CLERK', { department: NO_PRICES });
  return { w, clerk };
}

const hasMoney = (value: unknown): boolean =>
  /"(price|amount|total|payments)"/.test(JSON.stringify(value));

describe('Who may not see prices is sent none, by every copy and every answer', () => {
  it('sends the products without a price, under a version that names the sight, and the office the whole list under the plain tag', async () => {
    const { w, clerk } = await pricedTenant();
    const url = copyRoute('products');
    const office = productsCopySchema.parse((await w.office.call.get(url)).json());
    const sent = productsCopySchema.parse((await clerk.call.get(url)).json());
    if (!office.changed || !sent.changed) throw new Error('whole');
    expect(office.data.records.every(({ record }) => record.price !== undefined)).toBe(true);
    expect(hasMoney(sent.data.records)).toBe(false);
    expect(sent.data.records.map(({ record }) => record.code)).toEqual(
      office.data.records.map(({ record }) => record.code),
    );
    expect(office.version).not.toContain('.');
    expect(sent.version).toBe(`${office.version}.n`);

    // asked again at the version each holds: no change
    expect((await clerk.call.get(`${url}?version=${sent.version}`)).json()).toEqual({
      changed: false,
      version: sent.version,
    });
    // a copy made for the other sight is no copy at the same version: the whole list comes
    const swapped = await clerk.call.get(`${url}?version=${office.version}`);
    expect(swapped.json()).toMatchObject({ changed: true, version: sent.version });
    const given = await w.office.call.get(`${url}?version=${sent.version}`);
    expect(given.json()).toMatchObject({ changed: true, version: office.version });
  });

  it('answers the minute’s ask by the same rule: a right given or taken away brings the lists at the next ask', async () => {
    const { w, clerk } = await pricedTenant();
    const orders = dayCopy('orders', DAY);
    await w.made();
    const ask = async (call: typeof clerk.call, held: Record<string, string>) =>
      (await call.send('POST', COPIES_ROUTE, { held })).json<CopiesReply>();
    const first = await ask(clerk.call, { [orders]: '', products: '' });
    const versions = Object.fromEntries(
      Object.entries(first.moved).map(([name, one]) => [name, one!.version]),
    );
    expect(versions[orders]).toMatch(/\.n$/);
    expect(hasMoney(first.moved)).toBe(false);
    // held at the versions it was sent: nothing moves
    expect((await ask(clerk.call, versions)).moved).toEqual({});
    // the same device now holds the plain tags, as one that had the right did: it is sent both lists, bare
    const plain = Object.fromEntries(Object.entries(versions).map(([n, v]) => [n, v.slice(0, 26)]));
    const again = await ask(clerk.call, plain);
    expect(Object.keys(again.moved).sort()).toEqual(['products', orders].sort());
    expect(hasMoney(again.moved)).toBe(false);
    // and a person who has the right, holding what the clerk held, is sent the lists whole
    const given = await ask(w.office.call, versions);
    expect(Object.keys(given.moved).sort()).toEqual(['products', orders].sort());
    expect(hasMoney(given.moved)).toBe(true);
  });

  it('sends a day’s orders and a write’s answer without a price, an amount or a total, while the store keeps them', async () => {
    const { w, clerk } = await pricedTenant();
    const made = await clerk.call.send('POST', ROUTES.orders, w.body());
    expect(made.statusCode).toBe(201);
    const answer = savedOrderSchema.parse(made.json());
    expect(hasMoney(answer.record)).toBe(false);
    expect(answer.record.lines.map((line) => line.quantity)).toEqual([10, 2]);
    // the order is priced from the lists as ever
    const stored = await w.storedOrder(answer.record.id);
    expect(stored.total).toBe(10 * 95000 + 2 * 320000);
    expect(stored.lines.map((line) => line.price)).toEqual([95000, 320000]);

    const day = await w.ordersOn(DAY, clerk.call);
    expect(hasMoney(day)).toBe(false);
    expect(day.records.map(({ record }) => record.id)).toEqual([answer.record.id]);

    // a save of the draft over the version read answers without prices too, and a stale one's conflict as well
    const saved = await clerk.call.send('PUT', orderRoutes.one(answer.record.id), {
      ...w.resaveBody(),
      version: answer.v,
    });
    expect(saved.statusCode).toBe(200);
    expect(hasMoney(saved.json())).toBe(false);
    const stale = await clerk.call.send('PUT', orderRoutes.one(answer.record.id), {
      ...w.resaveBody(),
      version: answer.v,
      note: 'again',
    });
    expect(stale.statusCode).toBe(409);
    expect(hasMoney(stale.json())).toBe(false);
    expect((await w.storedOrder(answer.record.id)).total).toBe(10 * 95000 + 2 * 320000);
  });

  it('sends who sees no price the payment state of each order and no sum, in the day’s list, a write’s answer and the minute’s ask, while the office is sent the sums as ever', async () => {
    const { w, clerk } = await pricedTenant();
    const cashier = await w.t.staff('CASHIER', {
      department: { ...OFFICE_RIGHTS, 'payments.canEdit': true },
    });
    const pay = (id: string, amount: number) =>
      cashier.call.send('POST', orderRoutes.payments(id), {
        id: newId(),
        amount,
        day: DAY,
        method: 'cash',
      });
    const total = 10 * 95000 + 2 * 320000;
    const draft = await w.made();
    const unpaid = await w.confirmed(await w.made());
    const partial = await w.confirmed(await w.made());
    const paid = await w.confirmed(await w.made());
    expect((await pay(partial.record.id, 500_000)).statusCode).toBe(200);
    const closing = await pay(paid.record.id, total);
    expect(closing.statusCode).toBe(200);

    const states = (docs: { record: { id: string; paid?: string } }[]) =>
      Object.fromEntries(docs.map(({ record }) => [record.id, record.paid]));
    const expected = {
      [draft.record.id]: undefined,
      [unpaid.record.id]: 'unpaid',
      [partial.record.id]: 'partial',
      [paid.record.id]: 'paid',
    };
    const day = await w.ordersOn(DAY, clerk.call);
    expect(hasMoney(day)).toBe(false);
    expect(states(day.records)).toEqual(expected);
    // the minute's ask sends the same
    const ask = await clerk.call.get(copyRoute(dayCopy('orders', DAY)));
    expect(hasMoney(ask.json())).toBe(false);
    expect(states(ask.json<{ data: typeof day }>().data.records)).toEqual(expected);
    // a write's answer to a cashier who sees no price: the state it makes, and no sum
    const blind = await w.t.staff('BLIND', {
      department: { ...NO_PRICES, 'payments.canEdit': true },
    });
    const part = await blind.call.send('POST', orderRoutes.payments(unpaid.record.id), {
      id: newId(),
      amount: 1000,
      day: DAY,
      method: 'cash',
    });
    expect(part.statusCode).toBe(200);
    expect(hasMoney(part.json())).toBe(false);
    expect(savedOrderSchema.parse(part.json()).record.paid).toBe('partial');
    // the store keeps the sums, and the office is sent them and no state of its own
    expect((await w.storedOrder(partial.record.id)).payments).toHaveLength(1);
    expect((await w.storedOrder(partial.record.id)) as object).not.toHaveProperty('paid');
    const office = await w.ordersOn(DAY, w.office.call);
    expect(
      office.records.find(({ record }) => record.id === partial.record.id)?.record,
    ).toMatchObject({ payments: [{ amount: 500_000 }] });
    expect(JSON.stringify(office)).not.toContain('"paid"');
  });

  it('sends a driver the total of a delivery and no price of its lines, under a version that says so', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-X', { department: { 'deliveries.canDeliver': true } });
    const sent = await w.confirmed(await w.made(), driver);
    const own = await w.requestDoc(sent.record.request!.id, driver.call);
    const full = await w.requestDoc(sent.record.request!.id);
    expect(own.record.total).toBe(full.record.total);
    expect(own.record.total).toBeGreaterThan(0);
    expect(hasMoney(own.record.lines)).toBe(false);
    const reply = await driver.call.get(copyRoute(dayCopy('deliveries', DAY)));
    expect(reply.json<{ version: string }>().version).toMatch(/\.c\.w$/);
    // a driver, who may not see orders, is sent none of them
    expect(await w.ordersOn(DAY, driver.call)).toEqual({ records: [] });
  });

  it('keeps the stored price in a save by who is sent none, and refuses a body of a save that names one, 403, and takes a price on an add', async () => {
    const { w, clerk } = await pricedTenant();
    const [held] = await productsOf(w.office.call);
    const route = `${ROUTES.products}/${held.record.id}`;
    const values = { name: 'Renamed', unit: held.record.unit, stocked: false, extra: {} };

    const named = await clerk.call.send('PUT', route, { ...values, version: held.v, price: 1 });
    expect(named.statusCode).toBe(403);
    expect(
      (await productsOf(w.office.call)).find(({ record }) => record.id === held.record.id)!.record
        .price,
    ).toBe(held.record.price);

    const saved = await clerk.call.send('PUT', route, { ...values, version: held.v });
    expect(saved.statusCode).toBe(200);
    expect(savedProductSchema.parse(saved.json()).record).not.toHaveProperty('price');
    const after = (await productsOf(w.office.call)).find(
      ({ record }) => record.id === held.record.id,
    )!;
    expect(after.record).toEqual({ ...held.record, name: 'Renamed', stocked: false });

    // the add with no price is the company's own rule: prices are required, so it is refused as it was
    const bare = await clerk.call.send('POST', ROUTES.products, { ...values, code: 'NEW-2' });
    expect(bare.statusCode).toBe(400);
    // an add takes the price the person names: it is stored, and the answer withholds it from them
    const added = await clerk.call.send('POST', ROUTES.products, {
      ...values,
      code: 'NEW-1',
      price: 5000,
    });
    expect(added.statusCode).toBe(200);
    expect(added.json<{ record: object }>().record).not.toHaveProperty('price');
    expect(
      (await productsOf(w.office.call)).find(({ record }) => record.code === 'NEW-1')!.record.price,
    ).toBe(5000);
    // a person who sees prices names one as ever
    const priced = await w.office.call.send('PUT', route, {
      ...values,
      version: after.v,
      price: 7000,
    });
    expect(priced.statusCode).toBe(200);
    expect(savedProductSchema.parse(priced.json()).record.price).toBe(7000);
  });
});
