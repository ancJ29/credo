import { confirmThenSend } from '../tests/give';
import { correctOrderRequestSchema, goneProduct, newFiledId } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_ROOT_NAME,
  demoId,
} from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { deliveryAt } from '../tests/deliveries';
import { firstMade } from '../tests/made';
import { orderAt } from '../tests/orders';
import { ApiError } from './api';
import { createFakeApi } from './fake';
import { newId } from './ids';

const as = (code: string) => ({
  client: `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === code)!.id}`,
});
const office = as('EMP-0001');
const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
const SOME_TIME = expect.any(Number) as number;
const SOME_NAME = expect.any(String) as string;
const OLD = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const status = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );

describe('the fake Api’s corrections', () => {
  const held = { client: office.client };
  const api = createFakeApi({
    device: { authId: () => held.client, operatorAuthId: () => null },
    cue: null,
    drift: false,
  });
  const cement = DEMO_PRODUCTS[0];
  const other = DEMO_PRODUCTS[1];
  const given = async (driverId: string | null) => {
    held.client = office.client;
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 2 }],
        extra: {},
      }),
    );
    if (driverId === null) {
      const confirmed = await api.confirmOrder(draft.record.id, { version: draft.v });
      if (confirmed.kind !== 'done') throw new Error('confirmed');
      return { id: draft.record.id, request: null, v: confirmed.doc.v };
    }
    const sent = await confirmThenSend(api, draft.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: draft.v,
      driverId,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('sent');
    return { id: draft.record.id, request: sent.doc.request.record.id, v: sent.doc.v };
  };
  const productVersion = async (id: string) => {
    const copy = await api.productsCopy('');
    if (!copy.changed) throw new Error('whole');
    return copy.data.records.find(({ record }) => record.id === id)!.v;
  };
  const lines = [
    { productId: cement.id, quantity: 3 },
    { productId: other.id, quantity: 1 },
  ];

  it('order-correct: puts the order and its waiting delivery right together, the driver reads the mark away, and each answer is as the BFF gives it', async () => {
    const one = await given(tung.id);
    const bad = { version: one.v, lines: [] };
    expect(correctOrderRequestSchema.safeParse(bad).success).toBe(false);
    expect(await status(api.correctOrder(one.id, bad))).toBe(400);
    expect(
      await status(
        api.correctOrder(one.id, { version: one.v, lines: [{ productId: 'ghost', quantity: 1 }] }),
      ),
    ).toBe(400);
    // a product the lists lack names it gone, a total too large names nothing
    const gone = await api
      .correctOrder(one.id, {
        version: one.v,
        lines: [{ productId: demoId(9999), quantity: 1 }],
      })
      .catch((error: unknown) => error);
    expect(gone).toMatchObject({ status: 400, detail: goneProduct(demoId(9999)) });
    await api.saveProduct(other.id, {
      version: await productVersion(other.id),
      name: other.name,
      unit: other.unit,
      price: 10 ** 12,
      stocked: true,
      extra: {},
    });
    const large = await api
      .correctOrder(one.id, { version: one.v, lines: [{ productId: other.id, quantity: 100_000 }] })
      .catch((error: unknown) => error);
    expect(large).toMatchObject({ status: 400, detail: null });
    expect(await api.correctOrder(one.id, { version: OLD, lines })).toMatchObject({
      kind: 'conflict',
    });
    const done = await api.correctOrder(one.id, { version: one.v, lines, note: 'Gọi trước' });
    if (done.kind !== 'done') throw new Error('corrected');
    expect(done.doc.record).toMatchObject({ note: 'Gọi trước' });
    expect(done.doc.record.lines.map((line) => line.quantity)).toEqual([3, 1]);
    expect(done.doc.record).not.toHaveProperty('corrected');
    expect(done.doc.request?.record).toMatchObject({
      lines: done.doc.record.lines,
      total: done.doc.record.total,
      note: 'Gọi trước',
      corrected: { by: SOME_NAME },
    });
    // the note taken off
    const plain = await api.correctOrder(one.id, { version: done.doc.v, lines, note: '' });
    if (plain.kind !== 'done') throw new Error('corrected');
    expect(plain.doc.request?.record).not.toHaveProperty('note');
    // the driver reads it away, and nobody else's delivery is theirs
    const mine = await deliveryAt(api, DEMO_TODAY, one.request!);
    held.client = as('EMP-0006').client;
    expect(await status(api.seenDelivery(one.request!, { version: mine.v }))).toBe(403);
    held.client = `fake.session.${tung.id}`;
    expect(await status(api.seenDelivery(one.request!, { version: 'x' }))).toBe(400);
    const fresh = await deliveryAt(api, DEMO_TODAY, one.request!);
    // a read over a version that moved while the mark stands is a conflict
    expect(await api.seenDelivery(one.request!, { version: OLD })).toMatchObject({
      kind: 'conflict',
    });
    const read = await api.seenDelivery(one.request!, { version: fresh.v });
    expect(read).toMatchObject({ kind: 'done' });
    expect((await deliveryAt(api, DEMO_TODAY, one.request!)).record).not.toHaveProperty(
      'corrected',
    );
    // a read again over the version it was read at is answered as it stands
    expect(await api.seenDelivery(one.request!, { version: fresh.v })).toMatchObject({
      kind: 'done',
    });
    expect(await api.seenDelivery(one.request!, { version: OLD })).toMatchObject({
      kind: 'done',
    });
  });

  it('order-correct: a day moved marks the delivery, the same day leaves it, and an order with no delivery is marked itself and read away by whoever may see orders', async () => {
    const one = await given(tung.id);
    held.client = office.client;
    const tomorrow = '2026-12-02';
    const v = (await deliveryAt(api, DEMO_TODAY, one.request!)).v;
    const same = await api.moveDelivery(one.request!, { version: v, day: DEMO_TODAY });
    expect(same).toMatchObject({ kind: 'done' });
    expect((await deliveryAt(api, DEMO_TODAY, one.request!)).record).not.toHaveProperty(
      'corrected',
    );
    const moved = await api.moveDelivery(one.request!, {
      version: (await deliveryAt(api, DEMO_TODAY, one.request!)).v,
      day: tomorrow,
    });
    expect(moved).toMatchObject({ kind: 'done' });
    expect((await deliveryAt(api, DEMO_TODAY, one.request!)).record.corrected).toEqual({
      at: SOME_TIME,
      by: SOME_NAME,
      what: { day: SOME_TIME },
    });
    // confirmed with no delivery: the order carries the mark
    const alone = await given(null);
    const marked = await api.correctOrder(alone.id, { version: alone.v, lines });
    if (marked.kind !== 'done') throw new Error('corrected');
    expect(marked.doc.record.corrected).toEqual({ at: SOME_TIME, by: SOME_NAME });
    expect(marked.doc.request).toBeNull();
    expect(await api.seenOrder(alone.id, { version: OLD })).toMatchObject({ kind: 'conflict' });
    expect(await api.seenOrder(alone.id, { version: marked.doc.v })).toMatchObject({
      kind: 'done',
    });
    expect((await orderAt(api, DEMO_TODAY, alone.id)).record).not.toHaveProperty('corrected');
    const again = await orderAt(api, DEMO_TODAY, alone.id);
    expect(await api.seenOrder(alone.id, { version: marked.doc.v })).toMatchObject({
      kind: 'done',
    });
    expect(await api.seenOrder(alone.id, { version: again.v })).toMatchObject({ kind: 'done' });
    expect(await status(api.seenOrder(alone.id, { version: 'x' }))).toBe(400);
  });

  it('order-correct: the root’s correction is marked with the root’s name', async () => {
    const alone = await given(null);
    held.client = 'fake.session';
    const done = await api.correctOrder(alone.id, { version: alone.v, lines });
    if (done.kind !== 'done') throw new Error('corrected');
    expect(done.doc.record.corrected?.by).toBe(DEMO_ROOT_NAME);
  });

  it('order-correct: a cue of 409 answers a correction and a mark read as the record stands, a conflict', async () => {
    const cued = (call: string, who = office.client) =>
      createFakeApi({
        device: { authId: () => who, operatorAuthId: () => null },
        cue: { call, status: 409 },
      });
    const [order] = DEMO_ORDERS;
    const [delivery] = DEMO_DELIVERIES;
    const stands = (id: string) => ({ kind: 'conflict', current: { record: { id } } });

    expect(
      await cued('correctOrder').correctOrder(order.id, { version: OLD, lines }),
    ).toMatchObject(stands(order.id));
    expect(await cued('seenOrder').seenOrder(order.id, { version: OLD })).toMatchObject(
      stands(order.id),
    );
    // the delivery's mark is the driver's to read
    const driver = cued('seenDelivery', `fake.session.${tung.id}`);
    expect(await driver.seenDelivery(delivery.id, { version: OLD })).toMatchObject(
      stands(delivery.id),
    );
  });

  it('order-correct: an order that may no longer be put right is a conflict as it is now, and one who may not edit orders or see them is refused', async () => {
    const one = await given(tung.id);
    // a driver may not correct an order, nor read an order's mark
    held.client = `fake.session.${tung.id}`;
    expect(await status(api.correctOrder(one.id, { version: one.v, lines }))).toBe(403);
    expect(await status(api.seenOrder(one.id, { version: one.v }))).toBe(403);
    held.client = office.client;
    // an order with a delivery already past its own status is not offered a correction
    const second = await given(tung.id);
    const found = await orderAt(api, DEMO_TODAY, second.id);
    expect(await api.cancelOrder(second.id, { version: found.v })).toMatchObject({ kind: 'done' });
    expect(
      await api.correctOrder(second.id, {
        version: (await orderAt(api, DEMO_TODAY, second.id)).v,
        lines,
      }),
    ).toMatchObject({ kind: 'conflict' });
  });
});

describe('the fake Api’s lines picked by size', () => {
  // the root, who both sets a list's fields and makes an order
  const api = createFakeApi({
    device: { authId: () => 'fake.session', operatorAuthId: () => null },
    cue: null,
    drift: false,
  });
  const cement = DEMO_PRODUCTS[0];
  const size = {
    key: 'size',
    label: { vi: 'Size', en: 'Size' },
    kind: 'words' as const,
    options: [],
    inList: false,
  };
  const cells = (quantity: number) => [{ of: { size: 'M' }, quantity }];
  const line = (quantity: number) => ({
    productId: cement.id,
    quantity,
    cells: cells(quantity),
  });
  const fields = async (pickedOnOrder?: true) => {
    const doc = await api.getProductSetup();
    await api.saveProductSetup(
      { customFields: [{ ...size, ...(pickedOnOrder ? { pickedOnOrder } : {}) }] },
      doc.version,
    );
  };
  const draft = (quantity: number) =>
    firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [line(quantity)],
        extra: {},
      }),
    );

  it('gives a part of a picked line by its cells, within what is left', async () => {
    await fields(true);
    const made = await draft(3);
    const confirmed = await api.confirmOrder(made.record.id, { version: made.v });
    if (confirmed.kind !== 'done') throw new Error('confirmed');
    const give = (quantity: number) => ({
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: confirmed.doc.v,
      driverId: tung.id,
      day: DEMO_TODAY,
      lines: [line(quantity)],
    });
    await expect(api.sendOrder(made.record.id, give(4))).rejects.toMatchObject({ status: 400 });
    const sent = await api.sendOrder(made.record.id, give(1));
    if (sent.kind !== 'done') throw new Error('sent');
    expect(sent.doc.request?.record.lines[0].picks?.cells).toEqual(cells(1));
  });

  it('refuses a field not ticked, and stores and keeps the words where it is', async () => {
    await fields();
    await expect(draft(2)).rejects.toMatchObject({
      status: 400,
      detail: 'cells by fields picked on orders',
    });
    const plain = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 2 }],
        extra: {},
      }),
    );
    const kept = await api.confirmOrder(plain.record.id, { version: plain.v });
    if (kept.kind !== 'done') throw new Error('confirmed');
    await expect(
      api.correctOrder(plain.record.id, { version: kept.doc.v, lines: [line(3)] }),
    ).rejects.toMatchObject({ detail: 'cells by fields picked on orders' });

    await fields(true);
    const made = await draft(2);
    expect(made.record.lines[0].picks).toEqual({
      fields: [{ key: 'size', label: size.label }],
      cells: cells(2),
    });
    const confirmed = await api.confirmOrder(made.record.id, { version: made.v });
    if (confirmed.kind !== 'done') throw new Error('confirmed');
    await fields();
    const done = await api.correctOrder(made.record.id, {
      version: confirmed.doc.v,
      lines: [line(3)],
    });
    if (done.kind !== 'done') throw new Error('corrected');
    expect(done.doc.record.lines[0].picks?.cells).toEqual(cells(3));

    // packed two steps on, then another size at the same quantity: back to be packed
    await fields(true);
    const config = await api.getConfig();
    await api.saveConfig({ ...config.config, repackOnCorrect: true }, config.version);
    const moved = await api.moveOrderStatus(made.record.id, {
      version: done.doc.v,
      status: 'accepted',
    });
    if (moved.kind !== 'done') throw new Error('pressed');
    const sized = (size: string) => [{ ...line(3), cells: [{ of: { size }, quantity: 3 }] }];
    const same = await api.correctOrder(made.record.id, {
      version: moved.doc.v,
      lines: sized('M'),
      note: 'Gọi trước',
    });
    if (same.kind !== 'done') throw new Error('corrected');
    expect(same.doc.record).toMatchObject({ status: 'accepted' });
    const other = await api.correctOrder(made.record.id, {
      version: same.doc.v,
      lines: sized('L'),
    });
    if (other.kind !== 'done') throw new Error('corrected');
    expect(other.doc.record).not.toHaveProperty('status');
  });
});

describe('the fake Api’s corrections of an order that is packed again (repack)', () => {
  it('order-correct: with the rule ticked, other goods take the order back to its confirmed step and the history says so; unticked it stays', async () => {
    const held = { client: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
      drift: false,
    });
    const cement = DEMO_PRODUCTS[0];
    /** An order confirmed and pressed one step on, then corrected to another quantity. */
    const corrected = async () => {
      const draft = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: cement.id, quantity: 2 }],
          extra: {},
        }),
      );
      const id = draft.record.id;
      const confirmed = await api.confirmOrder(id, { version: draft.v });
      if (confirmed.kind !== 'done') throw new Error('confirmed');
      const pressed = await api.moveOrderStatus(id, {
        version: confirmed.doc.v,
        status: 'accepted',
      });
      if (pressed.kind !== 'done') throw new Error('pressed');
      const done = await api.correctOrder(id, {
        version: pressed.doc.v,
        lines: [{ productId: cement.id, quantity: 3 }],
      });
      if (done.kind !== 'done') throw new Error('corrected');
      return { id, record: done.doc.record };
    };

    expect((await corrected()).record).toMatchObject({ status: 'accepted' });
    const doc = await api.getConfig();
    const saved = await api.saveConfig({ ...doc.config, repackOnCorrect: true }, doc.version);
    expect(saved).toMatchObject({ kind: 'saved' });
    const back = await corrected();
    expect(back.record).not.toHaveProperty('status');
    const { lines } = await api.orderHistory(back.id);
    expect(lines[0]).toMatchObject({
      action: 'order.correct',
      ruled: { status: 'confirmed', rule: 'repack-on-correct' },
    });
  });
});

describe('the fake Api’s corrections of an order counted short', () => {
  it('order-correct: takes it back to the counting step, as the server does', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      drift: false,
    });
    const step = (key: string, aside?: true) => ({ key, aside, word: { vi: key, en: key } });
    const line = {
      steps: [step('found'), step('short', true), step('counted'), step('awaited', true)],
      rest: 'awaited',
      count: 'found',
    };
    const { version } = await api.getFlowSetup();
    await api.saveFlowSetup({ line, version });
    const productId = DEMO_PRODUCTS[0].id;
    const done = async (answer: ReturnType<typeof api.countOrder>) => {
      const result = await answer;
      if (result.kind !== 'done') throw new Error('done');
      return result.doc;
    };
    const draft = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId, quantity: 5 }],
        extra: {},
      }),
    );
    const id = draft.record.id;
    const confirmed = await done(api.confirmOrder(id, { version: draft.v }));
    const found = await done(api.moveOrderStatus(id, { version: confirmed.v, status: 'found' }));
    const short = [{ productId, quantity: 2 }];
    const counted = await done(api.countOrder(id, { version: found.v, short }));
    const answered = await done(api.answerShort(id, { version: counted.v, answer: 'part' }));
    expect(answered.record.status).toBe('counted');

    const lines = [{ productId, quantity: 6 }];
    const corrected = await done(api.correctOrder(id, { version: answered.v, lines }));
    expect(corrected.record.status).toBe('found');
    expect(corrected.record).not.toHaveProperty('count');
  });
});
