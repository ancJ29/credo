import { confirmThenSend } from '../tests/give';
import { newFiledId, unpricedProduct } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_EMPLOYEES, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { firstMade } from '../tests/made';
import { ApiError } from './api';
import { createFakeApi } from './fake';
import { newId } from './ids';

const office = `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!.id}`;
const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
const [cement, sand] = DEMO_PRODUCTS;
const status = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );
const made = (prices?: 'off' | 'some' | 'none', as = office, held = { client: as }) =>
  createFakeApi({
    device: { authId: () => held.client, operatorAuthId: () => null },
    cue: null,
    prices,
  });
const row = { name: 'Công lắp', unit: 'lần', stocked: false, extra: {} };

describe('the fake Api’s rule about prices, as the back end holds it', () => {
  it('asks a price of a product added, saved and imported while prices are required, and none while they are not', async () => {
    const required = made(undefined, 'fake.session');
    expect(await status(required.addProduct(row))).toBe(400);
    expect((await required.importProducts([{ ...row, code: 'CL-1' }])).results[0]).toEqual({
      kind: 'refused',
      reason: 'invalid',
    });
    const one = await required.productsCopy('');
    if (!one.changed) throw new Error('whole');
    const [{ v, record }] = one.data.records;
    expect(
      await status(required.saveProduct(record.id, { ...row, version: v, price: undefined })),
    ).toBe(400);

    const optional = made('off', 'fake.session');
    const added = await optional.addProduct(row);
    expect(added.kind).toBe('added');
    if (added.kind !== 'added') throw new Error('added');
    expect(added.doc.record).not.toHaveProperty('price');
    expect((await optional.importProducts([{ ...row, code: 'CL-1' }])).results[0].kind).toBe(
      'added',
    );
    const saved = await optional.saveProduct(added.doc.record.id, {
      ...row,
      version: added.doc.v,
      price: 5000,
    });
    expect(saved.kind).toBe('saved');
  });

  it('prices an order from the products that hold a price, writes none for those that hold none, and keeps no total while one line has none', async () => {
    const api = made('some');
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [
          { productId: cement.id, quantity: 2 },
          { productId: sand.id, quantity: 1 },
        ],
        extra: {},
      }),
    );
    expect(draft.record.lines[0]).toHaveProperty('price', cement.price);
    expect(draft.record.lines[1]).not.toHaveProperty('price');
    expect(draft.record).not.toHaveProperty('total');

    // an order of the priced product alone holds a total again, over a save
    const again = await api.saveOrder(draft.record.id, {
      version: draft.v,
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: cement.id, quantity: 2 }],
      extra: {},
    });
    expect(again.kind).toBe('done');
    if (again.kind !== 'done') throw new Error('done');
    expect(again.doc.record.total).toBe(2 * cement.price!);
  });

  it('gives an order of products with no price to a driver as a note with no total, takes no payment on it and corrects it', async () => {
    const api = made('none');
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 2 }],
        extra: {},
      }),
    );
    const sent = await confirmThenSend(api, draft.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: draft.v,
      driverId: tung.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('sent');
    expect(sent.doc.request.record).not.toHaveProperty('total');
    expect(sent.doc.request.record.lines[0]).not.toHaveProperty('amount');
    const paid = await api.recordPayment(draft.record.id, {
      id: newId(),
      amount: 1000,
      day: DEMO_TODAY,
      method: 'cash',
    });
    // an order with no total takes no payment: the answer is the order as it stands, a conflict
    expect(paid.kind).toBe('conflict');
    const corrected = await api.correctOrder(draft.record.id, {
      version: sent.doc.v,
      lines: [{ productId: cement.id, quantity: 5 }],
    });
    expect(corrected.kind).toBe('done');
    if (corrected.kind !== 'done') throw new Error('done');
    expect(corrected.doc.record).not.toHaveProperty('total');
    expect(corrected.doc.request?.record).not.toHaveProperty('total');
  });

  it('refuses a save and a correction naming a product with no price while prices are required', async () => {
    const held = { client: office };
    const api = made('none', office, held);
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 2 }],
        extra: {},
      }),
    );
    // the settings are the root's to save here: this office person may not
    held.client = 'fake.session';
    const read = await api.getConfig();
    await api.saveConfig({ ...read.config, prices: true }, read.version);
    held.client = office;
    const error = await api
      .saveOrder(draft.record.id, {
        version: draft.v,
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 3 }],
        extra: {},
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).detail).toBe(unpricedProduct(cement.id, cement.code));
  });

  it('refuses a correction that adds a product with no price while prices are required, and keeps a line the order held as it was', async () => {
    const held = { client: office };
    const api = made('some', office, held);
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 2 }],
        extra: {},
      }),
    );
    const sent = await confirmThenSend(api, draft.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: draft.v,
      driverId: tung.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done') throw new Error('sent');
    // the settings are the root's to save here: this office person may not
    held.client = 'fake.session';
    const read = await api.getConfig();
    await api.saveConfig({ ...read.config, prices: true }, read.version);
    held.client = office;
    const error = await api
      .correctOrder(draft.record.id, {
        version: sent.doc.v,
        lines: [
          { productId: cement.id, quantity: 2 },
          { productId: sand.id, quantity: 1 },
        ],
      })
      .catch((caught: unknown) => caught);
    expect((error as ApiError).detail).toBe(unpricedProduct(sand.id));
  });
});
