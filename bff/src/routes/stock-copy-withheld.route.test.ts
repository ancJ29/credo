import {
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  productRoutes,
  stockCopySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A clerk who holds every right of the office but the one to see products, and the office, which holds it. */
async function stockTenant() {
  const w = await ordersTenant(cs);
  const clerk = await w.t.staff('CLERK', {
    department: { ...OFFICE_RIGHTS, 'products.canView': false },
  });
  // a count leaves the stock list a record, so that it has a tag
  const first = await w.office.call.get(productRoutes.stock(w.ids.cement));
  const { version } = first.json<{ version: string }>();
  const counted = await w.office.call.send('POST', productRoutes.count(w.ids.cement), {
    counted: 40,
    version,
  });
  expect(counted.statusCode).toBe(200);
  return { w, clerk };
}

describe('The stock’s copy is sent to who may see products', () => {
  it('sends the office the whole list under the plain tag and a person without the right the list read as empty under a version that says so', async () => {
    const { w, clerk } = await stockTenant();
    const url = copyRoute('stock');
    const office = stockCopySchema.parse((await w.office.call.get(url)).json());
    const sent = stockCopySchema.parse((await clerk.call.get(url)).json());
    if (!office.changed || !sent.changed) throw new Error('whole');
    expect(office.data.records).toHaveLength(1);
    expect(office.version).not.toContain('.');
    expect(sent.data.records).toEqual([]);
    expect(sent.version).toBe(`${office.version}.w`);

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
    // the product’s own stock page still asks the right
    expect((await clerk.call.get(productRoutes.stock(w.ids.cement))).statusCode).toBe(403);
  });

  it('answers the minute’s ask by the same rule: a right given or taken away brings the stock at the next ask, and the other copies go as they did', async () => {
    const { w, clerk } = await stockTenant();
    const ask = async (call: typeof clerk.call, held: Record<string, string>) =>
      (await call.send('POST', COPIES_ROUTE, { held })).json<CopiesReply>();
    const first = await ask(clerk.call, { stock: '', customers: '' });
    expect(first.moved.stock?.data).toEqual({ records: [] });
    expect(first.moved.stock?.version).toMatch(/\.w$/);
    expect(first.failed).toEqual([]);
    expect(first.moved.customers).toBeDefined();
    const versions = Object.fromEntries(
      Object.entries(first.moved).map(([name, one]) => [name, one!.version]),
    );
    // held at what it was sent: nothing moves
    expect((await ask(clerk.call, versions)).moved).toEqual({});
    // a person who holds the right, holding what the clerk held, is sent the stock whole, under its plain tag
    const given = await ask(w.office.call, versions);
    expect(Object.keys(given.moved)).toEqual(['stock']);
    expect(given.moved.stock?.version).toBe(first.moved.stock?.version.slice(0, 26));
    expect(JSON.stringify(given.moved.stock?.data)).toContain(w.ids.cement);
    // and the clerk, holding the plain tag, is sent the list read as empty
    const taken = await ask(clerk.call, { stock: given.moved.stock!.version });
    expect(taken.moved.stock?.data).toEqual({ records: [] });
  });
});
