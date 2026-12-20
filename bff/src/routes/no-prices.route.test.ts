import {
  listImportRoute,
  orderRoutes,
  recordKeys,
  ROUTES,
  savedOrderSchema,
  savedProductSchema,
  startingConfig,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The company's own choice about prices, as its settings hold it: `undefined` is no choice made. */
const choose = (t: { client: Parameters<typeof putPart>[0]; id: string }, prices?: boolean) =>
  putPart(t.client, t.id, 'config', {
    ...startingConfig('Acme'),
    ...(prices === undefined ? {} : { prices }),
  });

const product = (over: object = {}) => ({
  code: 'SP-9',
  name: 'Công lắp',
  unit: 'lần',
  stocked: false,
  extra: {},
  ...over,
});

describe('A product’s price is required while the company requires prices, and optional while it does not', () => {
  it('refuses an add, an import row and a save with no price while no choice is made or the choice is on', async () => {
    for (const prices of [undefined, true]) {
      const t = await staffTenant(cs);
      await choose(t, prices);
      const add = await t.rootCall.send('POST', ROUTES.products, product());
      expect(add.statusCode, String(prices)).toBe(400);
      const imported = await t.rootCall.send('POST', listImportRoute('products'), {
        rows: [product()],
      });
      expect(imported.json()).toEqual({ results: [{ kind: 'refused', reason: 'invalid' }] });
      const held = savedProductSchema.parse(
        (await t.rootCall.send('POST', ROUTES.products, product({ price: 5000 }))).json(),
      );
      const save = await t.rootCall.send('PUT', `${ROUTES.products}/${held.record.id}`, {
        version: held.v,
        name: 'Công lắp',
        unit: 'lần',
        stocked: false,
        extra: {},
      });
      expect(save.statusCode, String(prices)).toBe(400);
    }
  });

  it('takes an add, an import row and a save with no price while the company chose them optional, and keeps none: never a 0', async () => {
    const t = await staffTenant(cs);
    await choose(t, false);
    const add = await t.rootCall.send('POST', ROUTES.products, product());
    expect(add.statusCode).toBe(200);
    const added = savedProductSchema.parse(add.json());
    expect(added.record).not.toHaveProperty('price');
    const imported = await t.rootCall.send('POST', listImportRoute('products'), {
      rows: [product({ code: 'SP-8' }), product({ code: 'SP-7', price: 7000 })],
    });
    expect(imported.json<{ results: { kind: string }[] }>().results.map((one) => one.kind)).toEqual(
      ['added', 'added'],
    );
    // a price held may be emptied by a save
    const priced = savedProductSchema.parse(
      (
        await t.rootCall.send('POST', ROUTES.products, product({ code: 'SP-6', price: 9000 }))
      ).json(),
    );
    const save = await t.rootCall.send('PUT', `${ROUTES.products}/${priced.record.id}`, {
      version: priced.v,
      name: 'Công lắp',
      unit: 'lần',
      stocked: false,
      extra: {},
    });
    expect(save.statusCode).toBe(200);
    expect(savedProductSchema.parse(save.json()).record).not.toHaveProperty('price');
  });

  it('reads a company that holds no settings as one that requires prices', async () => {
    const t = await staffTenant(cs);
    const key = recordKeys.tenant(t.id).settings;
    const held = (await t.client.getRecord(key))!;
    await t.client.putRecord(key, {}, held.tag);
    const add = await t.rootCall.send('POST', ROUTES.products, product());
    expect(add.statusCode).toBe(400);
  });
});

describe('An order of products with no price is written, given and delivered in quantities', () => {
  /** A tenant that chose no prices, with a product it holds none for, and one it holds. */
  async function bareTenant() {
    const w = await ordersTenant(cs);
    await choose(w.t, false);
    const reply = await w.t.rootCall.send('POST', ROUTES.products, product({ code: 'SP-NONE' }));
    return { w, bare: savedProductSchema.parse(reply.json()).record };
  }

  it('writes lines with no price and no amount and no total, a confirmed order’s note too, and takes no payment', async () => {
    const { w, bare } = await bareTenant();
    const draft = await w.made({ lines: [{ productId: bare.id, quantity: 3 }] });
    expect(draft.record.lines).toEqual([
      { productId: bare.id, code: 'SP-NONE', name: 'Công lắp', unit: 'lần', quantity: 3 },
    ]);
    expect(draft.record).not.toHaveProperty('total');

    const sent = await w.confirmed(draft);
    const note = (await w.requestDoc(sent.record.request!.id)).record;
    expect(note.lines).toEqual(draft.record.lines);
    expect(note).not.toHaveProperty('total');

    const pay = await w.t.rootCall.send('POST', orderRoutes.payments(sent.record.id), {
      id: newId(),
      amount: 1000,
      day: DAY,
      method: 'cash',
    });
    expect(pay.statusCode).toBe(409);
    expect((await w.storedOrder(sent.record.id)).payments).toBeUndefined();
  });

  it('prices the lines whose product holds a price and gives the order no total while one does not', async () => {
    const { w, bare } = await bareTenant();
    const draft = await w.made({
      lines: [
        { productId: w.ids.cement, quantity: 2 },
        { productId: bare.id, quantity: 1 },
      ],
    });
    expect(draft.record.lines[0]).toMatchObject({ price: 95000, amount: 190000 });
    expect(draft.record.lines[1]).not.toHaveProperty('price');
    expect(draft.record).not.toHaveProperty('total');
    // a save again of an order of all priced lines holds its total again
    const again = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody({ lines: [{ productId: w.ids.cement, quantity: 2 }] }),
      version: draft.v,
    });
    expect(savedOrderSchema.parse(again.json()).record.total).toBe(190000);
    // the whole order given: its note holds no total, as its order holds none
    const sent = await w.confirmed(
      await w.made({
        lines: [
          { productId: w.ids.cement, quantity: 2 },
          { productId: bare.id, quantity: 4 },
        ],
      }),
    );
    const whole = (await w.requestDoc(sent.record.request!.id)).record;
    expect(whole).not.toHaveProperty('total');
    // a part of it, wholly priced, is given: its order holds no total, so its note holds none
    const mixed = await w.made({
      lines: [
        { productId: w.ids.cement, quantity: 2 },
        { productId: bare.id, quantity: 4 },
      ],
    });
    const part = await w.confirmed(mixed, undefined, {
      lines: [{ productId: w.ids.cement, quantity: 2 }],
    });
    const note = (await w.requestDoc(part.record.request!.id)).record;
    expect(note.lines).toHaveLength(1);
    expect(note).not.toHaveProperty('total');
  });

  it('refuses a save, naming the product, while prices are required and the product holds none', async () => {
    const { w, bare } = await bareTenant();
    const draft = await w.made({ lines: [{ productId: bare.id, quantity: 1 }] });
    await choose(w.t, true);
    const refused = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ lines: [{ productId: bare.id, quantity: 1 }] }),
    );
    expect(refused.statusCode).toBe(400);
    expect(refused.json<{ details: string }>().details).toBe(`product-unpriced:${bare.id}`);
    // a save again names the product with its code, as the draft holds it
    const resave = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody({ lines: [{ productId: bare.id, quantity: 2 }] }),
      version: draft.v,
    });
    expect(resave.json<{ details: string }>().details).toBe(`product-unpriced:${bare.id}:SP-NONE`);
  });

  it('corrects an order: a line kept keeps none, a line added of a product with none is refused while prices are required', async () => {
    const { w, bare } = await bareTenant();
    const sent = await w.confirmed(await w.made({ lines: [{ productId: bare.id, quantity: 2 }] }));
    const ask = (version: string, lines: object[]) =>
      w.office.call.send('PUT', orderRoutes.correct(sent.record.id), { version, lines });
    const kept = await ask(sent.v, [{ productId: bare.id, quantity: 5 }]);
    expect(kept.statusCode).toBe(200);
    const done = savedOrderSchema.parse(kept.json());
    expect(done.record.lines).toEqual([
      { productId: bare.id, code: 'SP-NONE', name: 'Công lắp', unit: 'lần', quantity: 5 },
    ]);
    expect(done.record).not.toHaveProperty('total');
    await choose(w.t, true);
    const other = await w.t.rootCall.send(
      'POST',
      ROUTES.products,
      product({ code: 'SP-2', price: 10 }),
    );
    expect(other.statusCode).toBe(200);
    const kept2 = await ask(done.v, [{ productId: bare.id, quantity: 6 }]);
    expect(kept2.statusCode).toBe(200);
    // another product with none, added to the order, is refused while required
    await choose(w.t, false);
    const none2 = await w.t.rootCall.send('POST', ROUTES.products, product({ code: 'SP-3' }));
    const second = savedProductSchema.parse(none2.json()).record;
    await choose(w.t, true);
    const refused = await ask(savedOrderSchema.parse(kept2.json()).v, [
      { productId: bare.id, quantity: 6 },
      { productId: second.id, quantity: 1 },
    ]);
    expect(refused.statusCode).toBe(400);
    expect(refused.json<{ details: string }>().details).toBe(`product-unpriced:${second.id}`);
  });
});
