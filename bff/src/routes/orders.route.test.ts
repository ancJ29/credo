import {
  addDays,
  copyRoute,
  amountOf,
  closeRequestFor,
  customerIdOf,
  driverDay,
  DELIVER_DATE_REFUSED,
  ORDER_DATE_REFUSED,
  orderDayOf,
  DEFAULT_LINE,
  PARTS_MAX,
  dayCopy,
  savedDeliverySchema,
  type CStorageClient,
  deliveryRoutes,
  customerRoutes,
  GONE_CUSTOMER,
  goneProduct,
  type OrderDoc,
  orderRoutes,
  reconciliationRoutes,
  ROUTES,
  newFiledId,
  withheldFrom,
  CUSTOMER_KIND,
  newestOf,
  NO_LINES_REFUSED,
  UNNAMED_REFUSED,
  savedOrderSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn, putInList } from '../../tests/lists';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { personCalls } from '../../tests/staff';
import { DEMO_PREPARED_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

describe('the permissions to see orders, to make and send them, and to deliver are set as piece 2’s', () => {
  it('lets whoever may only see orders read the day and write nothing', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const reads = await Promise.all([
      w.viewer.call.get(copyRoute(dayCopy('orders', DAY))),
      w.viewer.call.get(copyRoute(dayCopy('deliveries', DAY))),
    ]);
    const writes = await Promise.all([
      w.viewer.call.send('POST', ROUTES.orders, w.body()),
      w.viewer.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(),
        version: draft.v,
      }),
      w.viewer.call.send('POST', orderRoutes.cancel(draft.record.id), {
        version: draft.v,
      }),
    ]);

    expect(reads.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect(writes.map((reply) => reply.statusCode)).toEqual([403, 403, 403]);
  });

  it('refuses whoever may only see orders the confirm, the send and a request’s cancel', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const request = await w.requestDoc(sent.record.request!.id);

    const writes = await Promise.all([
      w.give(draft, {}, w.viewer.call),
      w.viewer.call.send('POST', orderRoutes.send(draft.record.id), w.sendBody(draft)),
      w.viewer.call.send('POST', deliveryRoutes.cancel(request.record.id), {
        version: request.v,
      }),
    ]);

    expect(writes.map((reply) => reply.statusCode)).toEqual([403, 403, 403]);
  });

  it('lets a person who may deliver, and no more, make none: they are only offered in Confirm', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-3', { department: { 'deliveries.canDeliver': true } });

    const reply = await driver.call.send('POST', ROUTES.orders, w.body());

    expect(reply.statusCode).toBe(403);
    expect(await personCalls.drivers(w.office.call)).toEqual(['DRV-1', 'DRV-2', 'DRV-3']);
  });

  it('keeps the two imports the root’s alone, whatever orders a person may do', async () => {
    const w = await ordersTenant(cs);

    const sent = await w.office.call.send('POST', '/api/customers/import', { rows: [] });

    expect(sent.statusCode).toBe(403);
  });
});

describe('a day’s orders are one copy, the same for everybody who may see orders', () => {
  it('is the day’s list as it is stored, in the order added, and empty for a day nothing was ordered on', async () => {
    const w = await ordersTenant(cs);
    const first = await w.made();
    const sent = await w.confirmed(await w.made());
    await w.made({ day: '2026-10-27' });

    const stored = [first, sent].map(({ v, record }) => ({ v, record }));
    for (const { call } of [w.office, w.viewer, { call: w.t.rootCall }]) {
      const day = await w.ordersOn(DAY, call);
      expect(day.records).toEqual(stored);
    }
    // A person who holds no right to prices is sent the list without them, and nothing else changed.
    const clerk = await w.t.staff('NO-PRICE', { own: { 'orders.canView': true } });
    const bare = await w.ordersOn(DAY, clerk.call);
    expect(bare.records).toEqual(withheldFrom(stored, 'none'));
    expect(
      bare.records.every(({ record }) => record.lines.every((line) => !('price' in line))),
    ).toBe(true);
    expect(sent.record.request?.driver.code).toBe('DRV-1');
    // and one who may not see orders is sent the day read as empty
    expect(await w.ordersOn(DAY, w.someone.call)).toEqual({ records: [] });
    expect(await w.ordersOn('2026-10-26')).toEqual({ records: [] });
  });

  it('answers "no change" at the version the day stands at, a 401 unsigned and a 404 to a day that is no date; a write to another day leaves the version as it is', async () => {
    const w = await ordersTenant(cs);
    const { copy } = await w.made();
    const route = copyRoute(dayCopy('orders', DAY));
    await w.made({ day: '2026-10-27' });

    const again = await w.office.call.get(`${route}?version=${copy.after}`);
    expect(again.json()).toEqual({ changed: false, version: copy.after });
    expect((await w.t.app.inject({ method: 'GET', url: route })).statusCode).toBe(401);
    for (const day of ['2026-02-30', 'today']) {
      const none = await w.office.call.get(copyRoute(dayCopy('orders', day)));
      expect(none.statusCode).toBe(404);
    }
  });

  it('holds every order of two made at the same moment, and how a write moved the day comes with its answer', async () => {
    const w = await ordersTenant(cs);

    const made = await Promise.all([w.made(), w.made()]);

    const day = await w.ordersOn(DAY);
    expect(day.records.map(({ v }) => v).sort()).toEqual(made.map(({ v }) => v).sort());
    const moves = made.map(({ copy }) => copy);
    const first = moves.find(({ before }) => before === '')!;
    expect(moves).toContainEqual({ before: first.after, after: expect.any(String) as string });
  });
});

describe('a new order is priced by the app, and a confirmed one keeps its prices and customer', () => {
  it('prices each line at the product’s price and sums the total, with the unit and the amount of each line', async () => {
    const w = await ordersTenant(cs);

    const { record: order } = await w.made({
      lines: [
        { productId: w.ids.sand, quantity: 2 },
        { productId: w.ids.fee, quantity: 1 },
      ],
    });

    expect(
      order.lines.map((line) => [line.code, line.unit, line.price, line.quantity, line.amount]),
    ).toEqual([
      ['VT-2', 'm³', 320000, 2, 640000],
      ['DV-1', 'lần', 50000, 1, 50000],
    ]);
    expect(order.total).toBe(690000);
    expect(order.customer).toMatchObject({ code: 'KH-1', name: 'Anh Hùng' });
    expect(order.state).toBe('draft');
  });

  it('keeps a part of a unit as it was sent: 2,5 of sand is stored and answered as 2.5 with its amount, the total the sum of the amounts', async () => {
    const w = await ordersTenant(cs);

    const { record: order } = await w.made({
      lines: [
        { productId: w.ids.sand, quantity: 2.5 },
        { productId: w.ids.fee, quantity: 0.001 },
      ],
    });

    expect(order.lines.map((line) => [line.code, line.quantity, line.amount])).toEqual([
      ['VT-2', 2.5, 800000],
      ['DV-1', 0.001, 50],
    ]);
    expect(order.total).toBe(800050);
  });

  it('refuses a product twice, a price or a total sent, a quantity finer than a thousandth, and a customer or product the lists lack, 400, and writes nothing', async () => {
    const w = await ordersTenant(cs);
    const line = { productId: w.ids.cement, quantity: 1 };
    const unknown = newId();

    const replies = await Promise.all(
      [
        { lines: [line, line] },
        { lines: [{ ...line, price: 1 }] },
        { total: 1 },
        { lines: [{ ...line, quantity: 2.5555 }] },
        { lines: [{ ...line, quantity: 0 }] },
        { customerId: unknown },
        { lines: [{ productId: unknown, quantity: 1 }] },
      ].map((over) => w.office.call.send('POST', ROUTES.orders, w.body(over))),
    );

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400, 400, 400, 400]);
    expect(await w.shownOn(DAY)).toEqual([]);
  });

  it('keeps a confirmed order’s prices, and its customer’s phone and address, as they were, when the lists change after', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const sent = await w.confirmed(draft);
    await putInList(w.t.client, w.t.id, 'products', {
      id: w.ids.cement,
      code: 'VT-1',
      name: 'Xi măng đổi',
      unit: 'bao',
      price: 1,
      stocked: true,
      extra: {},
    });
    await putInList(w.t.client, w.t.id, 'customers', {
      id: w.ids.anh,
      code: 'KH-1',
      name: 'Anh Hùng đổi',
      extra: { phone: '0000', address: 'nơi khác' },
    });

    const again = await w.read(DAY, sent.record.id);
    const request = await w.requestDoc(again.record.request!.id);

    expect(again.record.total).toBe(1_590_000);
    expect(again.record.lines[0].price).toBe(95000);
    expect(again.record.customer.name).toBe('Anh Hùng');
    expect(again.record.customer.extra).toEqual({ phone: '0901 111 222', address: '12 Lê Lợi' });
    expect(request.record.customer.extra).toEqual({ phone: '0901 111 222', address: '12 Lê Lợi' });
  });
});

describe('a draft is saved and changed again, or confirmed; a confirmed order is not changed', () => {
  it('changes a draft over its version, repricing it, and keeps its number', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const saved = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ customerId: w.ids.lan, lines: [{ productId: w.ids.sand, quantity: 1 }] }),
        version: draft.v,
      }),
    );

    expect(saved.record.number).toBe(draft.record.number);
    expect(saved.record.customer).toMatchObject({ code: 'KH-2' });
    expect(saved.record.total).toBe(320000);
    expect(saved.v).not.toBe(draft.v);
    expect((await w.read(DAY, draft.record.id)).record.total).toBe(320000);
  });

  it('refuses a save of a confirmed order, 409, and the order stays as it was', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());

    const reply = await w.office.call.send('PUT', orderRoutes.one(sent.record.id), {
      ...w.resaveBody({ lines: [{ productId: w.ids.fee, quantity: 1 }] }),
      version: sent.v,
    });

    expect(reply.statusCode).toBe(409);
    expect(reply.json<{ current: OrderDoc }>().current.record.total).toBe(1_590_000);
    expect((await w.read(DAY, sent.record.id)).record.total).toBe(1_590_000);
  });
});

describe('each order and each request has a number that is never given twice', () => {
  it('numbers orders DH- and requests GH-, counting past a cancelled one’s', async () => {
    const w = await ordersTenant(cs);
    const one = await w.made();
    await w.cancelled(one);
    const two = await w.made();
    const sent = await w.confirmed(two);
    const request = await w.requestDoc(sent.record.request!.id);

    expect([one.record.number, two.record.number]).toEqual(['DH-261028-001', 'DH-261028-002']);
    expect(request.record.number).toBe('GH-261028-001');
    const cancelRequest = await w.office.call.send(
      'POST',
      deliveryRoutes.cancel(request.record.id),
      { version: request.v },
    );
    expect(cancelRequest.statusCode).toBe(200);
    const after = await w.read(DAY, two.record.id);
    const again = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.send(two.record.id), w.sendBody(after)),
    );
    expect(again.record.request?.number).toBe('GH-261028-002');
    expect((await w.made()).record.number).toBe('DH-261028-003');
    // each list keeps the count of its own day and no record of numbering stands beside them
    expect((await w.ordersOn(DAY)).numbering).toEqual({ orders: 3 });
    expect((await w.deliveriesOn(DAY)).numbering).toEqual({ deliveries: 2 });
  });
});

describe('a request’s number is drawn in the list of the day it was made, in the write of the request', () => {
  it('gives two orders confirmed side by side GH-<day>-001 and -002, never one twice: the later write meets the day’s list moved and draws again', async () => {
    let held = 0;
    const gate: { release?: () => void; wait?: Promise<void> } = {};
    const w = await ordersTenant(cs, {
      wrap: (client) => ({
        ...client,
        async putRecords(writes) {
          if (writes.some(({ key }) => key.includes('.deliveries.')) && held++ === 0) {
            await gate.wait;
          }
          return client.putRecords(writes);
        },
      }),
    });
    const [a, b] = [await w.made(), await w.made()];
    gate.wait = new Promise<void>((resolve) => {
      gate.release = resolve;
    });

    const slow = w.confirmed(a);
    await vi.waitFor(() => expect(held).toBe(1));
    const quick = await w.confirmed(b);
    gate.release!();
    const late = await slow;

    expect(quick.record.request?.number).toBe('GH-261028-001');
    expect(late.record.request?.number).toBe('GH-261028-002');
    expect((await w.deliveriesOn(DAY)).numbering).toEqual({ deliveries: 2 });
  });

  it('dates a request by the day it was made, not the day it is for or the day of its order: a request made a day after its order is GH-<its day>-001', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const sent = await w.confirmed(draft, w.driverOne, {
      id: newFiledId('deliveries', '2026-10-29', newId()),
      day: '2026-10-30',
    });

    expect(draft.record.number).toBe('DH-261028-001');
    expect(sent.record.request?.number).toBe('GH-261029-001');
    expect((await w.deliveriesOn('2026-10-29')).numbering).toEqual({ deliveries: 1 });
  });
});

describe('the next order and request take the prefix and digits the root set, and those made before keep theirs', () => {
  it('numbers by the setups: SO-<day>-0001 and GV-<day>-0001, the count going on from the morning’s, the codes made before untouched', async () => {
    const w = await ordersTenant(cs);
    const before = await w.made();
    const sentBefore = await w.confirmed(before);
    await putPart(w.t.client, w.t.id, 'order-setup', { numbering: { prefix: 'SO-', digits: 4 } });
    await putPart(w.t.client, w.t.id, 'delivery-setup', {
      numbering: { prefix: 'GV-', digits: 4 },
    });

    const after = await w.made();
    const sentAfter = await w.confirmed(after);

    expect(before.record.number).toBe('DH-261028-001');
    expect(sentBefore.record.request?.number).toBe('GH-261028-001');
    expect(after.record.number).toBe('SO-261028-0002');
    expect(sentAfter.record.request?.number).toBe('GV-261028-0002');
    expect((await w.read(DAY, before.record.id)).record.number).toBe('DH-261028-001');
  });
});

describe('Confirm names a driver and a day, and makes the order confirmed with its request', () => {
  it('confirms a draft to a driver on a day, and the order shows the request’s number, driver and day', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const sent = await w.confirmed(draft, w.driverTwo, { day: '2026-10-29' });

    expect(sent.record.state).toBe('confirmed');
    expect(sent.record.request).toMatchObject({
      number: 'GH-261028-001',
      day: '2026-10-29',
      driver: w.asDriver(w.driverTwo),
    });
    // the answer carries the request it made, with how both days moved
    expect(sent.request).toMatchObject({
      record: { id: sent.record.request!.id, state: 'waiting' },
      copy: { before: '' },
    });
  });

  it('refuses a day before the order’s, a driver who may not deliver, one who left and one who is no one, 400, and sends nothing', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const left = await w.t.staff(
      'LEFT',
      {
        department: { 'deliveries.canDeliver': true },
      },
      {},
    );
    const archive = await w.t.rootCall.send('POST', `/api/employees/${left.employee.id}/archive`, {
      version: (await personCalls.doc(w.t.rootCall, left.employee.id)).version,
    });
    expect(archive.statusCode).toBe(200);
    const confirm = (over: object) => w.give(draft, over, w.office.call, w.driverOne);

    const replies = await Promise.all([
      confirm({ day: '2026-10-27' }),
      confirm({ driverId: w.someone.employee.id }),
      confirm({ driverId: left.employee.id }),
      confirm({ driverId: newId() }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400]);
    expect((await w.read(DAY, draft.record.id)).record.state).toBe('confirmed');
    expect((await w.deliveriesOn(DAY)).records).toEqual([]);
  });
});

describe('Confirm with the version alone confirms an order and sends nothing', () => {
  it('confirm-first#2: leaves the order confirmed with no request and no delivery, the day it was confirmed on, and a send later gives it to a driver', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const reply = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });

    expect(reply.statusCode).toBe(200);
    const alone = reply.json<{ v: string; record: { request: unknown }; request: unknown }>();
    expect(alone.request).toBeNull();
    expect(alone.record).toMatchObject({
      state: 'confirmed',
      request: null,
      confirmedOn: '2026-10-28',
    });
    expect((await w.deliveriesOn(DAY)).records).toEqual([]);
    const sent = await w.office.call.send(
      'POST',
      orderRoutes.send(draft.record.id),
      w.sendBody({ v: alone.v, record: { day: DAY } }),
    );
    expect(sent.statusCode).toBe(200);
    const stored = await w.storedOrder(draft.record.id);
    expect(stored).toMatchObject({ state: 'confirmed', confirmedOn: '2026-10-28' });
    expect(stored.request).toMatchObject({ number: 'GH-261028-001' });
  });

  it('keeps the confirm day of Vietnam before 07:00 there, for a confirm alone and for one to a driver', async () => {
    // 06:30 in Vietnam on the day after `DAY`, 23:30 UTC on `DAY`
    const w = await ordersTenant(cs, { today: () => Date.parse(`${DAY}T23:30:00Z`) });
    const alone = await w.made();
    const driven = await w.made();

    const reply = await w.office.call.send('POST', orderRoutes.confirm(alone.record.id), {
      version: alone.v,
    });
    await w.confirmed(driven);

    expect(reply.statusCode).toBe(200);
    for (const { record } of [alone, driven]) {
      expect(await w.storedOrder(record.id)).toMatchObject({ confirmedOn: addDays(DAY, 1) });
    }
  });

  it('confirm-first#2: is refused to whoever may only see orders, over a version that moved, for an order that is not a draft, and over a customer deleted', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const confirm = (doc: { v: string; record: { id: string } }, call = w.office.call) =>
      call.send('POST', orderRoutes.confirm(doc.record.id), { version: doc.v });

    expect((await confirm(draft, w.viewer.call)).statusCode).toBe(403);
    expect((await confirm({ ...draft, v: newVersion() })).statusCode).toBe(409);
    const sent = await w.confirmed(await w.made());
    expect((await confirm(sent)).statusCode).toBe(409);
    const gone = await w.made({ customerId: w.ids.lan });
    const customer = await docIn(w.t.rootCall, 'customers', w.ids.lan);
    const removed = await w.t.rootCall.send('DELETE', `${ROUTES.customers}/${w.ids.lan}`, {
      version: customer.v,
    });
    expect(removed.statusCode).toBe(200);
    expect((await confirm(gone)).statusCode).toBe(400);
    expect((await w.read(DAY, gone.record.id)).record.state).toBe('draft');
  });
});

describe('a request carries the order’s number, customer, lines and total, and an order has one at a time', () => {
  it('makes the request with the order’s number, its customer as at the order, the lines and the total to collect', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());

    const { record: request } = await w.requestDoc(sent.record.request!.id);

    expect(request).toMatchObject({
      number: 'GH-261028-001',
      state: 'waiting',
      day: DAY,
      total: 1_590_000,
      order: { id: sent.record.id, day: DAY, number: 'DH-261028-001' },
      driver: w.asDriver(w.driverOne),
    });
    expect(request.customer.extra).toEqual({ phone: '0901 111 222', address: '12 Lê Lợi' });
    expect(request.lines.map((line) => [line.code, line.quantity])).toEqual([
      ['VT-1', 10],
      ['VT-2', 2],
    ]);
  });

  it('refuses to confirm or send an order that has a request waiting, 409, and makes no second request', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());

    const confirm = await w.give(sent);
    const send = await w.office.call.send(
      'POST',
      orderRoutes.send(sent.record.id),
      w.sendBody(sent),
    );

    expect([confirm.statusCode, send.statusCode]).toEqual([409, 409]);
    expect((await w.deliveriesOn(DAY)).records).toHaveLength(1);
  });
});

describe('a day holds the requests sent for it', () => {
  it('holds each request in the list of the day it was made, in the order it was sent, and those for a day in whichever list they sit, and no other day’s', async () => {
    const w = await ordersTenant(cs);
    await w.confirmed(await w.made(), w.driverTwo);
    await w.confirmed(await w.made(), w.driverOne);
    await w.confirmed(await w.made(), w.driverTwo);
    await w.confirmed(await w.made(), w.driverOne, { day: '2026-10-29' });
    await w.confirmed(await w.made(), w.driverOne, {
      id: newFiledId('deliveries', '2026-10-27', newId()),
    });

    const { records } = await w.deliveriesOn(DAY);
    const mine = (day: string) =>
      w.dueOn(day).then((due) => due.map(({ record }) => record.number));

    expect(records.map(({ record }) => [record.driver.code, record.number])).toEqual([
      ['DRV-2', 'GH-261028-001'],
      ['DRV-1', 'GH-261028-002'],
      ['DRV-2', 'GH-261028-003'],
      ['DRV-1', 'GH-261028-004'],
    ]);
    // a day's requests are those for it, from the two days' lists they were made in
    expect(await mine(DAY)).toEqual([
      'GH-261027-001',
      'GH-261028-001',
      'GH-261028-002',
      'GH-261028-003',
    ]);
    expect(await mine('2026-10-29')).toEqual(['GH-261028-004']);
    expect(await mine('2026-10-30')).toEqual([]);
  });
});

describe('a cancel says why, and whoever reads the order later knows', () => {
  it('keeps an order’s reason on it and on its waiting delivery, and the delivery’s on its order as dropped, cleared at the next give', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const first = await w.requestDoc(sent.record.request!.id);

    await w.office.call.send('POST', deliveryRoutes.cancel(first.record.id), {
      version: first.v,
      reason: 'Khách vắng',
    });
    const dropped = await w.read(DAY, sent.record.id);
    const again = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.send(sent.record.id), w.sendBody(dropped)),
    );
    const cancelled = await w.office.call.send('POST', orderRoutes.cancel(sent.record.id), {
      version: again.v,
      reason: 'Hết hàng',
    });

    const byOffice = (await w.requestDoc(first.record.id)).record;
    expect(byOffice.cancelReason).toBe('Khách vắng');
    // the mark is its driver's report alone
    expect(byOffice.failed).toBeUndefined();
    expect(dropped.record.dropped).toEqual({
      number: first.record.number,
      reason: 'Khách vắng',
      day: first.record.day,
    });
    expect(again.record.dropped).toBeUndefined();
    expect(cancelled.statusCode).toBe(200);
    const last = await w.read(DAY, sent.record.id);
    expect(last.record.cancelReason).toBe('Hết hàng');
    expect((await w.requestDoc(again.record.request!.id)).record.cancelReason).toBe('Hết hàng');
  });

  it('cancels with no reason as before, and refuses an empty or a too long one, 400', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const request = await w.requestDoc(sent.record.request!.id);

    const empty = await w.office.call.send('POST', orderRoutes.cancel(sent.record.id), {
      version: sent.v,
      reason: '   ',
    });
    const long = await w.office.call.send('POST', orderRoutes.cancel(sent.record.id), {
      version: sent.v,
      reason: 'x'.repeat(201),
    });
    const bare = await w.office.call.send('POST', deliveryRoutes.cancel(request.record.id), {
      version: request.v,
    });

    expect([empty.statusCode, long.statusCode, bare.statusCode]).toEqual([400, 400, 200]);
    const after = await w.read(DAY, sent.record.id);
    expect(after.record.dropped).toEqual({ number: request.record.number, day: DAY });
  });

  it('keeps the lost note’s day on the order: a moved one where the office cancels it, and at the driver’s report and the day’s close', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const lost = async (id: string) => (await w.read(DAY, id)).record.dropped?.day;
    const given = async () => {
      const sent = await w.confirmed(await w.made(), driver);
      return { id: sent.record.id, note: await w.requestDoc(sent.record.request!.id) };
    };

    const moved = await given();
    await w.office.call.send('POST', deliveryRoutes.day(moved.note.record.id), {
      version: moved.note.v,
      day: '2026-10-30',
    });
    const after = await w.requestDoc(moved.note.record.id);
    await w.office.call.send('POST', deliveryRoutes.cancel(after.record.id), { version: after.v });
    expect(await lost(moved.id)).toBe('2026-10-30');

    const failed = await given();
    const report = await driver.call.send('POST', deliveryRoutes.fail(failed.note.record.id), {
      version: failed.note.v,
      reason: 'Khách vắng',
    });
    expect(report.statusCode).toBe(200);
    expect(await lost(failed.id)).toBe(DAY);

    const closed = await given();
    const close = await w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, driver.employee.id),
      closeRequestFor(
        driverDay(
          (await w.dueOn(DAY)).map(({ record }) => record),
          driver.employee.id,
        ),
      ),
    );
    expect(close.statusCode).toBe(200);
    expect(await lost(closed.id)).toBe(DAY);
  });
});

describe('the office cancels a waiting request, and its order offers to send it again', () => {
  it('cancels the request, leaves the order confirmed with no request, and sends it again as a new request with a new number', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const first = await w.requestDoc(sent.record.request!.id);

    const cancel = await w.office.call.send('POST', deliveryRoutes.cancel(first.record.id), {
      version: first.v,
    });
    const afterCancel = await w.read(DAY, sent.record.id);
    const again = w.orderDoc(
      await w.office.call.send(
        'POST',
        orderRoutes.send(sent.record.id),
        w.sendBody(afterCancel, w.driverTwo),
      ),
    );

    expect(savedDeliverySchema.parse(cancel.json()).record.state).toBe('cancelled');
    expect(afterCancel.record).toMatchObject({ state: 'confirmed', request: null });
    expect(again.record.request).toMatchObject({
      number: 'GH-261028-002',
      driver: w.asDriver(w.driverTwo),
    });
    expect((await w.requestDoc(first.record.id)).record.state).toBe('cancelled');
    expect((await w.requestDoc(again.record.request!.id)).record.state).toBe('waiting');
  });

  it('refuses a request already cancelled, 409', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const first = await w.requestDoc(sent.record.request!.id);
    await w.office.call.send('POST', deliveryRoutes.cancel(first.record.id), {
      version: first.v,
    });

    const { v: version } = await w.requestDoc(first.record.id);
    const second = await w.office.call.send('POST', deliveryRoutes.cancel(first.record.id), {
      version,
    });

    expect(second.statusCode).toBe(409);
    expect(second.json<{ current: { record: { state: string } } }>().current.record.state).toBe(
      'cancelled',
    );
  });
});

describe('the office cancels a draft, or a confirmed order whose request waits', () => {
  it('cancels a draft, which stays in the list as cancelled under its number', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const done = await w.cancelled(draft);

    expect(done.record).toMatchObject({
      state: 'cancelled',
      number: 'DH-261028-001',
      request: null,
    });
    expect((await w.shownOn(DAY)).map((one) => one.state)).toEqual(['cancelled']);
  });

  it('cancels a confirmed order and its waiting request with it', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());

    const done = await w.cancelled(sent);

    expect(done.record).toMatchObject({ state: 'cancelled', request: null });
    expect((await w.requestDoc(sent.record.request!.id)).record.state).toBe('cancelled');
  });

  it('refuses to cancel an order already cancelled, 409', async () => {
    const w = await ordersTenant(cs);
    const done = await w.cancelled(await w.made());

    const reply = await w.office.call.send('POST', orderRoutes.cancel(done.record.id), {
      version: done.v,
    });

    expect(reply.statusCode).toBe(409);
  });
});

describe('a save or a confirm over someone else’s newer one is refused and offers theirs', () => {
  it('answers 409 with the current order to a save over a version that moved, and to a confirm over one, and changes nothing', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const theirs = await w.read(DAY, draft.record.id, w.viewer.call);
    const other = await w.t.staff('OFFICE-2', {
      own: { 'orders.canView': true, 'orders.canEdit': true },
    });
    const newer = w.orderDoc(
      await other.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ lines: [{ productId: w.ids.fee, quantity: 3 }] }),
        version: theirs.v,
      }),
    );

    const save = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody(),
      version: draft.v,
    });
    const confirm = await w.give(draft);

    expect([save.statusCode, confirm.statusCode]).toEqual([409, 409]);
    for (const reply of [save, confirm]) {
      expect(reply.json<{ current: OrderDoc }>().current.v).toBe(newer.v);
    }
    expect((await w.read(DAY, draft.record.id)).record.total).toBe(150000);
    expect((await w.read(DAY, draft.record.id)).v).toBe(newer.v);
    expect((await w.deliveriesOn(DAY)).records).toEqual([]);
  });

  it('Of two confirms of one draft at the same moment one lands with its request, and the other reads the order again and is a 409: one request is made, never two', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();

    const replies = await Promise.all([
      w.give(draft, {}, w.office.call, w.driverOne),
      w.give(draft, {}, w.office.call, w.driverTwo),
    ]);

    expect(replies.map((reply) => reply.statusCode).sort()).toEqual([200, 409]);
    const requests = (await w.deliveriesOn(DAY)).records;
    expect(requests).toHaveLength(1);
    const stored = await w.storedOrder(draft.record.id);
    expect(stored).toMatchObject({ state: 'confirmed', request: { id: requests[0]?.record.id } });
  });

  it('offers no driver when no one may deliver, and refuses a confirm, 400', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const setup = (await w.t.rootCall.get('/api/staff-setup')).json<{
      setup: { departments: object[]; positions: object[]; extra: object };
      version: string;
    }>();
    const without = {
      ...setup.setup,
      departments: setup.setup.departments.map((unit) => ({ ...unit, permissions: {} })),
    };
    const saved = await w.t.rootCall.send('PUT', '/api/staff-setup', {
      setup: without,
      version: setup.version,
    });
    expect(saved.statusCode).toBe(200);

    const confirm = await w.give(draft, {}, w.t.rootCall);

    expect(await personCalls.drivers(w.t.rootCall)).toEqual([]);
    expect(confirm.statusCode).toBe(400);
  });

  it('refuses a driver with no department where a department holds the right, 400, and takes them where none does', async () => {
    const w = await ordersTenant(cs);
    const loose = await w.t.staff(
      'LOOSE',
      { own: { 'deliveries.canDeliver': true } },
      { department: null },
    );
    const confirm = async (draft: Awaited<ReturnType<typeof w.made>>, call = w.office.call) =>
      (await w.give(draft, {}, call, loose)).statusCode;

    const first = await w.made();
    const second = await w.made();
    expect(await personCalls.drivers(w.office.call)).not.toContain('LOOSE');
    expect(await confirm(first)).toBe(400);
    expect((await w.read(DAY, first.record.id)).record.state).toBe('confirmed');

    const setup = (await w.t.rootCall.get('/api/staff-setup')).json<{
      setup: { departments: object[]; positions: object[]; extra: object };
      version: string;
    }>();
    const without = {
      ...setup.setup,
      departments: setup.setup.departments.map((unit) => ({ ...unit, permissions: {} })),
    };
    const saved = await w.t.rootCall.send('PUT', '/api/staff-setup', {
      setup: without,
      version: setup.version,
    });
    expect(saved.statusCode).toBe(200);

    expect(await personCalls.drivers(w.t.rootCall)).toContain('LOOSE');
    expect(await confirm(second, w.t.rootCall)).toBe(200);
  });
});

/** The re-save of a draft, row by row of the edit-an-order plan. */
describe('Edit row 1: a draft’s save stores the customer, the lines and the order’s own extra', () => {
  it('stores them, keeps the number, and answers the order with its new version', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made({ extra: { note: 'gate code 4' } });

    const saved = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({
          customerId: w.ids.lan,
          lines: [{ productId: w.ids.fee, quantity: 2 }],
          extra: { note: 'gate code 4', floor: 3 },
        }),
        version: draft.v,
      }),
    );

    const stored = await w.read(DAY, draft.record.id);
    expect({ v: saved.v, record: saved.record }).toEqual(stored);
    expect(saved.v).not.toBe(draft.v);
    expect(saved.record).toMatchObject({
      number: draft.record.number,
      state: 'draft',
      total: 100000,
      extra: { note: 'gate code 4', floor: 3 },
    });
    expect(saved.record.customer).toMatchObject({ code: 'KH-2' });
    expect(saved.record.lines.map((line) => [line.code, line.quantity])).toEqual([['DV-1', 2]]);
  });
});

describe('Edit row 4: only a draft is saved; a confirmed, a fulfilled and a cancelled order are refused', () => {
  it('answers 409 with the order as it is now to each, and writes nothing', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const confirmed = await w.confirmed(await w.made());
    const toDeliver = await w.confirmed(await w.made(), driver);
    const request = await w.requestDoc(toDeliver.record.request!.id, driver.call);
    const delivered = await deliverWithPhoto(driver.call, request.record.id, request.v);
    expect(delivered.statusCode).toBe(200);
    const fulfilled = await w.read(DAY, toDeliver.record.id);
    const cancelled = await w.cancelled(await w.made());
    expect([confirmed, fulfilled, cancelled].map((doc) => doc.record.state)).toEqual([
      'confirmed',
      'fulfilled',
      'cancelled',
    ]);

    for (const doc of [confirmed, fulfilled, cancelled]) {
      const before = await w.t.client.getRecord(w.t.keys.orders(DAY));
      const reply = await w.office.call.send('PUT', orderRoutes.one(doc.record.id), {
        ...w.resaveBody({ lines: [{ productId: w.ids.fee, quantity: 1 }] }),
        version: doc.v,
      });

      expect(reply.statusCode).toBe(409);
      expect(reply.json<{ current: unknown }>().current).toEqual({
        v: doc.v,
        record: await w.storedOrder(doc.record.id),
      });
      expect(await w.t.client.getRecord(w.t.keys.orders(DAY))).toEqual(before);
    }
  });
});

describe('Edit row 5: a version that is not a tag is a 400, never a conflict', () => {
  it('refuses a version that is no tag, whatever the order’s state', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const url = (doc: typeof draft) => orderRoutes.one(doc.record.id);
    const bad = ['x', 'a'.repeat(64), newVersion().slice(1), 7, null];

    const replies = await Promise.all(
      [draft, sent].flatMap((doc) =>
        bad.map((version) => w.office.call.send('PUT', url(doc), { ...w.resaveBody(), version })),
      ),
    );

    expect(replies.map((reply) => reply.statusCode)).toEqual(bad.concat(bad).map(() => 400));
    expect((await w.read(DAY, draft.record.id)).v).toBe(draft.v);
  });
});

describe('Edit row 6: a first save carrying a version is refused', () => {
  it('answers 400 and makes no order, whether the version is a tag or not', async () => {
    const w = await ordersTenant(cs);

    const replies = await Promise.all(
      [newVersion(), 'x'].map((version) =>
        w.office.call.send('POST', ROUTES.orders, { ...w.body(), version }),
      ),
    );

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400]);
    expect(await w.shownOn(DAY)).toEqual([]);
    expect((await w.ordersOn(DAY)).numbering).toBeUndefined();
  });
});

describe('Edit row 7: a save reprices every line at the products’ prices as they are now', () => {
  it('takes today’s price for a line whose product moved, and answers the repriced total', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    expect(draft.record.total).toBe(1_590_000);
    await putInList(w.t.client, w.t.id, 'products', {
      id: w.ids.cement,
      code: 'VT-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 100000,
      stocked: true,
      extra: {},
    });
    expect((await w.read(DAY, draft.record.id)).record.total).toBe(1_590_000);

    const saved = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(),
        version: draft.v,
      }),
    );

    expect(saved.record.lines.map((line) => [line.code, line.price, line.amount])).toEqual([
      ['VT-1', 100000, 1_000_000],
      ['VT-2', 320000, 640000],
    ]);
    expect(saved.record.total).toBe(1_640_000);
    expect((await w.read(DAY, draft.record.id)).record.total).toBe(1_640_000);
  });
});

describe('a save is priced from the two lists as they stand', () => {
  it('asks each list’s version and reads neither again while it stands, and refuses a customer or a product the company lacks, 400', async () => {
    const reads: string[] = [];
    const w = await ordersTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: (key) => (reads.push(`get ${key}`), client.getRecord(key)),
        tags: (names) => (reads.push(`tags ${names.join(' ')}`), client.tags(names)),
      }),
    });
    const unknown = newId();
    const { customers, products } = w.t.keys;
    const ofLists = () =>
      reads.filter((read) => read.includes(customers) || read.includes(products));
    await w.made();
    reads.length = 0;

    await w.made({
      lines: [
        { productId: w.ids.sand, quantity: 2 },
        { productId: w.ids.fee, quantity: 1 },
      ],
    });
    expect(ofLists().sort()).toEqual([`tags ${customers}`, `tags ${products}`]);

    const replies = await Promise.all(
      [{ customerId: unknown }, { lines: [{ productId: unknown, quantity: 1 }] }].map((over) =>
        w.office.call.send('POST', ROUTES.orders, w.body(over)),
      ),
    );
    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400]);
  });
});

describe('each act of an order and of a request asks its own right', () => {
  it('lets who changes orders confirm and not cancel, and who cancels orders cancel and not confirm; a request’s cancel and a day’s close each ask their own; making a draft asks its own', async () => {
    const w = await ordersTenant(cs);
    const changer = await w.t.staff('CHANGER', {
      own: { 'orders.canView': true, 'orders.canEdit': true },
    });
    const canceller = await w.t.staff('CANCELLER', {
      own: { 'orders.canView': true, 'orders.canDelete': true },
    });
    const maker = await w.t.staff('MAKER', {
      own: { 'orders.canView': true, 'orders.canCreate': true },
    });
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const request = await w.requestDoc(sent.record.request!.id);

    // a draft: made by whoever may create, not by whoever only changes or cancels
    expect((await maker.call.send('POST', ROUTES.orders, w.body())).statusCode).toBe(201);
    expect((await changer.call.send('POST', ROUTES.orders, w.body())).statusCode).toBe(403);
    expect((await canceller.call.send('POST', ROUTES.orders, w.body())).statusCode).toBe(403);
    // a confirm and a send again: whoever may change
    const confirm = orderRoutes.confirm(draft.record.id);
    expect((await canceller.call.send('POST', confirm, w.sendBody(draft))).statusCode).toBe(403);
    expect((await maker.call.send('POST', confirm, w.sendBody(draft))).statusCode).toBe(403);
    // an order's cancel: whoever may cancel, never whoever only changes
    const cancelOrder = orderRoutes.cancel(draft.record.id);
    expect((await changer.call.send('POST', cancelOrder, { version: draft.v })).statusCode).toBe(
      403,
    );
    expect((await canceller.call.send('POST', cancelOrder, { version: draft.v })).statusCode).toBe(
      200,
    );
    expect((await changer.call.send('POST', confirm, w.sendBody(draft))).statusCode).not.toBe(403);
    // a request's cancel is a delivery right, and neither order right opens it
    const cancelRequest = deliveryRoutes.cancel(request.record.id);
    for (const person of [changer, canceller]) {
      expect(
        (await person.call.send('POST', cancelRequest, { version: request.v })).statusCode,
      ).toBe(403);
    }
    const requestCanceller = await w.t.staff('REQ-CANCEL', {
      own: { 'deliveries.canView': true, 'deliveries.canDelete': true },
    });
    expect(
      (await requestCanceller.call.send('POST', cancelRequest, { version: request.v })).statusCode,
    ).toBe(200);
    // a day's close asks `deliveries.canEdit`: refused for the two who only change or cancel orders
    const close = reconciliationRoutes.close(DAY, w.driverOne.employee.id);
    expect((await changer.call.send('POST', close, {})).statusCode).toBe(403);
    expect((await requestCanceller.call.send('POST', close, {})).statusCode).toBe(403);
    const closer = await w.t.staff('CLOSER', { own: { 'deliveries.canEdit': true } });
    expect((await closer.call.send('POST', close, {})).statusCode).not.toBe(403);
  });
});

describe('A customer or a product deleted: past orders read as before, a draft that names it cannot be saved or confirmed', () => {
  const removed = async (
    w: Awaited<ReturnType<typeof ordersTenant>>,
    kind: 'customers' | 'products',
    id: string,
  ) => {
    const { v: version } = await docIn(w.t.rootCall, kind, id);
    const reply = await w.t.rootCall.send('DELETE', `${ROUTES[kind]}/${id}`, { version });
    expect(reply.statusCode).toBe(200);
  };
  const detailOf = (reply: { json: () => unknown }) =>
    (reply.json() as { details?: string }).details;

  it('keeps a confirmed order, its request and a past draft reading the customer and the lines as written', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const before = await w.read(DAY, sent.record.id);
    const request = await w.requestDoc(sent.record.request!.id);

    await removed(w, 'customers', w.ids.anh);
    await removed(w, 'products', w.ids.cement);

    expect(await w.read(DAY, sent.record.id)).toEqual(before);
    expect(await w.requestDoc(sent.record.request!.id)).toEqual(request);
    // a request cancelled is sent again all the same: the order keeps what it was made with
    const cancelled = await w.office.call.send(
      'POST',
      deliveryRoutes.cancel(sent.record.request!.id),
      { version: request.v },
    );
    expect(cancelled.statusCode).toBe(200);
    const again = await w.office.call.send(
      'POST',
      orderRoutes.send(sent.record.id),
      w.sendBody(await w.read(DAY, sent.record.id)),
    );
    expect(again.statusCode).toBe(200);
    const kept = await w.read(DAY, draft.record.id);
    expect(kept.record.customer).toMatchObject({ code: 'KH-1', name: 'Anh Hùng' });
    expect(kept.record.lines.map((line) => line.code)).toEqual(['VT-1', 'VT-2']);
  });

  it('refuses a draft’s save that names a deleted product or customer, 400, naming which and the product’s code where the order held it, and a new draft that names one with no code', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    await removed(w, 'products', w.ids.cement);
    const save = (over: object) =>
      w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(over),
        version: draft.v,
      });

    const product = await save({});
    const added = await save({
      lines: [
        { productId: w.ids.sand, quantity: 1 },
        { productId: w.ids.cement, quantity: 1 },
      ],
    });
    const fresh = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ lines: [{ productId: w.ids.cement, quantity: 1 }] }),
    );
    await removed(w, 'customers', w.ids.lan);
    const customer = await save({
      customerId: w.ids.lan,
      lines: [{ productId: w.ids.sand, quantity: 1 }],
    });

    expect([product.statusCode, detailOf(product)]).toEqual([
      400,
      goneProduct(w.ids.cement, 'VT-1'),
    ]);
    expect([added.statusCode, detailOf(added)]).toEqual([400, goneProduct(w.ids.cement, 'VT-1')]);
    expect([fresh.statusCode, detailOf(fresh)]).toEqual([400, goneProduct(w.ids.cement)]);
    expect([customer.statusCode, detailOf(customer)]).toEqual([400, GONE_CUSTOMER]);
    expect((await w.read(DAY, draft.record.id)).v).toBe(draft.v);
  });

  it('refuses a draft’s confirm that names a deleted product or customer, 400, and the order stays a draft with no request', async () => {
    const w = await ordersTenant(cs);
    const one = await w.made();
    const two = await w.made({
      customerId: w.ids.lan,
      lines: [{ productId: w.ids.sand, quantity: 1 }],
    });
    await removed(w, 'products', w.ids.cement);
    await removed(w, 'customers', w.ids.lan);
    const confirm = (doc: typeof one) => w.give(doc);

    const product = await confirm(one);
    const customer = await confirm(two);

    expect([product.statusCode, detailOf(product)]).toEqual([
      400,
      goneProduct(w.ids.cement, 'VT-1'),
    ]);
    expect([customer.statusCode, detailOf(customer)]).toEqual([400, GONE_CUSTOMER]);
    expect((await w.read(DAY, one.record.id)).record.state).toBe('draft');
    expect((await w.read(DAY, two.record.id)).record.state).toBe('draft');
    expect((await w.deliveriesOn(DAY)).records).toEqual([]);
  });
});

describe('A cancel that meets a Delivered between the two lists it reads', () => {
  it('is a 409 that carries the order as it now stands, and writes nothing', async () => {
    const reads = { orders: 0, armed: false };
    let ordersRead!: () => void;
    const bothRead = new Promise<void>((resolve) => {
      ordersRead = resolve;
    });
    let delivering: (() => Promise<unknown>) | null = null;
    let standing: unknown[] = [];
    const w = await ordersTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async getRecord(key) {
          if (!reads.armed) return await client.getRecord(key);
          if (key.endsWith(`.orders.${DAY}.list`)) {
            // The cancel's own look is the first read; the one of its write is the second.
            const found = await client.getRecord(key);
            reads.orders += 1;
            if (reads.orders === 2) ordersRead();
            return found;
          }
          if (key.endsWith(`.deliveries.${DAY}.list`) && delivering) {
            // The order is read, still confirmed; then the driver's Delivered lands; then this list is read.
            await bothRead;
            reads.armed = false;
            await delivering();
            delivering = null;
            standing = await Promise.all([
              client.getRecord(key),
              client.getRecord(key.replace('.deliveries.', '.orders.')),
            ]);
          }
          return await client.getRecord(key);
        },
      }),
    });
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const sent = await w.confirmed(await w.made(), driver);
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    delivering = async () =>
      expect((await deliverWithPhoto(driver.call, request.record.id, request.v)).statusCode).toBe(
        200,
      );
    reads.armed = true;

    const reply = await w.office.call.send('POST', orderRoutes.cancel(sent.record.id), {
      version: sent.v,
    });

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{ current: { record: { state: string; request: unknown } } }>();
    const now = await w.storedOrder(sent.record.id);
    expect(current.record).toEqual(now);
    expect(now.state).not.toBe('confirmed');
    expect(standing).toHaveLength(2);
    expect(
      await Promise.all([
        w.t.client.getRecord(w.t.keys.deliveries(DAY)),
        w.t.client.getRecord(w.t.keys.orders(DAY)),
      ]),
    ).toEqual(standing);
  });
});

describe('A delivery’s cancel that meets a Delivered between the two lists it reads', () => {
  it('is a 409 that carries the delivery as it now stands, never a refusal by a rule, and writes nothing', async () => {
    const reads = { deliveries: 0, armed: false };
    let deliveriesRead!: () => void;
    const bothRead = new Promise<void>((resolve) => {
      deliveriesRead = resolve;
    });
    let delivering: (() => Promise<unknown>) | null = null;
    const w = await ordersTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async getRecord(key) {
          if (!reads.armed) return await client.getRecord(key);
          if (key.endsWith(`.deliveries.${DAY}.list`)) {
            // The cancel's write reads this list first, then the order's.
            const found = await client.getRecord(key);
            reads.deliveries += 1;
            if (reads.deliveries === 1) deliveriesRead();
            return found;
          }
          if (key.endsWith(`.orders.${DAY}.list`) && delivering) {
            // The delivery is read, still waiting; then the driver's Delivered lands; then this list is read.
            await bothRead;
            reads.armed = false;
            await delivering();
            delivering = null;
          }
          return await client.getRecord(key);
        },
      }),
    });
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const sent = await w.confirmed(await w.made(), driver);
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    delivering = async () =>
      expect((await deliverWithPhoto(driver.call, request.record.id, request.v)).statusCode).toBe(
        200,
      );
    reads.armed = true;

    const reply = await w.office.call.send('POST', deliveryRoutes.cancel(request.record.id), {
      version: request.v,
    });

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{ current: { record: { state: string } } }>();
    expect(current.record.state).toBe('delivered');
    expect(current.record).toEqual((await w.requestDoc(request.record.id)).record);
    expect((await w.storedOrder(sent.record.id)).state).toBe('fulfilled');
  });
});

describe('The same send sent twice at once', () => {
  it('answers the second as the order the first made, never as the draft read at its start', async () => {
    let reads = 0;
    let firstRead!: () => void;
    const read = new Promise<void>((resolve) => {
      firstRead = resolve;
    });
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = false;
    const w = await ordersTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async getRecord(key) {
          if (held && key.endsWith(`.orders.${DAY}.list`)) {
            reads += 1;
            // The second press's own look is the first read: it reads the draft, and is answered once the first press landed.
            if (reads === 1) {
              const found = await client.getRecord(key);
              firstRead();
              await waiting;
              return found;
            }
          }
          return await client.getRecord(key);
        },
      }),
    });
    const draft = await w.made();
    const alone = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
    );
    const body = w.sendBody({ v: alone.v, record: draft.record });
    const press = () => w.office.call.send('POST', orderRoutes.send(draft.record.id), body);
    held = true;
    const second = press();
    await read;

    const first = await press();
    release();
    const late = await second;

    expect(first.statusCode).toBe(200);
    expect(late.statusCode).toBe(409);
    const { current } = late.json<{ current: { v: string; record: { state: string } } }>();
    expect(current.record.state).toBe('confirmed');
    expect(current.v).toBe((await w.read(DAY, draft.record.id)).v);
  });
});

describe('A stored line with a field this version does not know', () => {
  it('runs a confirm and a cancel, and opens the list-fields copy, with the line in it', async () => {
    const w = await ordersTenant(cs);
    const later = { ...DEFAULT_LINE, later: 'a field a later version adds' };
    await putPart(w.t.client, w.t.id, 'line', later);

    const sent = await w.confirmed(await w.made());
    const cancelled = await w.cancelled(sent);
    const copy = await w.t.rootCall.get(copyRoute('list-fields'));

    expect(cancelled.record.state).toBe('cancelled');
    expect(copy.statusCode).toBe(200);
    expect(copy.json<{ data: { line: unknown } }>().data.line).toEqual(later);
  });
});

describe('A send whose delivery id is another order’s delivery', () => {
  it('is a 409 that carries the order as it stands, and writes nothing', async () => {
    const w = await ordersTenant(cs);
    const taken = (await w.confirmed(await w.made())).record.request!.id;
    const draft = await w.made();

    const reply = await w.give(draft, { id: taken });

    expect(reply.statusCode).toBe(409);
    expect(reply.json<{ current: unknown }>().current).toEqual(await w.read(DAY, draft.record.id));
    expect((await w.read(DAY, draft.record.id)).record.state).toBe('confirmed');
  });
});

describe('a note for the warehouse and the driver', () => {
  it('is kept on the order, left alone by a save with none, taken off by an empty one, and copied to the delivery at the give', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made({ note: '  Gọi trước khi giao  ' });
    expect(draft.record.note).toBe('Gọi trước khi giao');

    const kept = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(),
        version: draft.v,
      }),
    );
    expect(kept.record.note).toBe('Gọi trước khi giao');

    const changed = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ note: 'Để ở cổng' }),
        version: kept.v,
      }),
    );
    expect(changed.record.note).toBe('Để ở cổng');

    const sent = await w.confirmed(changed);
    expect((await w.requestDoc(sent.record.request!.id)).record.note).toBe('Để ở cổng');

    const plain = await w.made({ note: '' });
    expect(plain.record.note).toBeUndefined();
    const other = await w.made({ note: 'Để ở cổng' });
    const removed = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(other.record.id), {
        ...w.resaveBody({ note: '' }),
        version: other.v,
      }),
    );
    expect(removed.record.note).toBeUndefined();
    const bare = await w.confirmed(plain);
    expect((await w.requestDoc(bare.record.request!.id)).record.note).toBeUndefined();
  });

  it('refuses a note over 500 characters, 400', async () => {
    const w = await ordersTenant(cs);
    const reply = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ note: 'x'.repeat(501) }),
    );
    expect(reply.statusCode).toBe(400);
  });
});

describe('an order delivered in parts', () => {
  /** A tenant, a driver who delivers and the steps of an order given in parts. */
  const parts = async (setup?: (w: Awaited<ReturnType<typeof ordersTenant>>) => Promise<void>) => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    await setup?.(w);
    const docOf = async (id: string) => ({
      v: (await w.ordersOn(DAY)).records.find(({ record }) => record.id === id)!.v,
      record: await w.storedOrder(id),
    });
    /** A draft confirmed first ('confirm'), then the order sent, with the body's extra fields. */
    const confirmAlone = async (id: string) =>
      await w.office.call.send('POST', orderRoutes.confirm(id), { version: (await docOf(id)).v });
    const give = async (id: string, route: 'confirm' | 'send', over: object = {}) => {
      if (route === 'confirm' && (await w.storedOrder(id)).state === 'draft')
        await confirmAlone(id);
      return await w.office.call.send(
        'POST',
        orderRoutes.send(id),
        w.sendBody(await docOf(id), driver, over),
      );
    };
    const deliver = async (id: string) => {
      const request = await w.requestDoc((await w.storedOrder(id)).request!.id, driver.call);
      expect((await deliverWithPhoto(driver.call, request.record.id, request.v)).statusCode).toBe(
        200,
      );
    };
    return { w, driver, docOf, give, deliver, confirmAlone };
  };

  it('part-give#2: gives 6 of the cement, delivers them, gives the rest, and the parts add to the order’s total exactly', async () => {
    const { w, give, deliver } = await parts();
    const draft = await w.made();
    const first = await give(draft.record.id, 'confirm', {
      lines: [{ productId: w.ids.cement, quantity: 6 }],
    });
    expect(first.statusCode).toBe(200);
    const sent = w.orderDoc(first).request!;
    expect(sent.record.lines).toEqual([
      expect.objectContaining({ code: 'VT-1', quantity: 6, amount: amountOf(95000, 6) }),
    ]);
    expect(sent.record.total).toBe(amountOf(95000, 6));

    await deliver(draft.record.id);
    const mid = await w.storedOrder(draft.record.id);
    expect(mid).toMatchObject({ state: 'confirmed', request: null });
    expect(mid.delivered).toEqual([
      expect.objectContaining({ id: sent.record.id, number: sent.record.number }),
    ]);
    // read as the page does: still confirmed, with no delivery to open
    expect((await w.read(DAY, draft.record.id)).record).toMatchObject({
      state: 'confirmed',
      request: null,
    });

    const rest = await give(draft.record.id, 'send');
    expect(rest.statusCode).toBe(200);
    const second = w.orderDoc(rest).request!.record;
    expect(second.lines.map((line) => [line.code, line.quantity])).toEqual([
      ['VT-1', 4],
      ['VT-2', 2],
    ]);
    await deliver(draft.record.id);
    const done = await w.storedOrder(draft.record.id);
    expect(done).toMatchObject({ state: 'fulfilled' });
    expect(done.delivered).toHaveLength(2);
    const carried = [sent.record, second].flatMap((one) => one.lines.map((line) => line.amount!));
    expect(carried.reduce((sum, amount) => sum + amount, 0)).toBe(done.total);
    expect(sent.record.total! + second.total!).toBe(done.total);
  });

  it('gives an order, to a driver or outside, from the step the company names alone, 409 with the order as it is; a part delivered sends what is left to the step it names', async () => {
    const { w, give, deliver, docOf, confirmAlone } = await parts(async (one) => {
      await putPart(one.t.client, one.t.id, 'line', {
        ...DEMO_PREPARED_LINE,
        steps: [
          { key: 'awaited', aside: true, word: { vi: 'Chờ hàng', en: 'Awaited' } },
          ...DEMO_PREPARED_LINE.steps,
        ],
        giveFrom: 'prepared',
        rest: 'awaited',
      });
    });
    const id = (await w.made()).record.id;
    await confirmAlone(id);

    const early = await give(id, 'send');
    expect(early.statusCode).toBe(409);
    expect(early.json<{ current: OrderDoc }>().current.record).toEqual(await w.storedOrder(id));
    for (const outside of [{ how: 'counter' }, { how: 'carrier', carrier: 'GHN' }]) {
      const refused = await w.office.call.send('POST', orderRoutes.outside(id), {
        version: (await docOf(id)).v,
        outside,
      });
      expect(refused.statusCode, outside.how).toBe(409);
    }
    expect(await w.storedOrder(id)).toMatchObject({ state: 'confirmed', request: null });

    const packed = await w.office.call.send('POST', orderRoutes.status(id), {
      version: (await docOf(id)).v,
      status: 'prepared',
    });
    expect(packed.statusCode).toBe(200);
    const given = await give(id, 'send', { lines: [{ productId: w.ids.cement, quantity: 6 }] });
    expect(given.statusCode).toBe(200);
    expect((await w.storedOrder(id)).request).toMatchObject({ from: 'prepared', after: 'awaited' });

    await deliver(id);
    expect(await w.storedOrder(id)).toMatchObject({
      state: 'confirmed',
      status: 'awaited',
      request: null,
    });
    // and from there, no give again before the goods are packed
    expect((await give(id, 'send')).statusCode).toBe(409);
  });

  it('part-give#2: refuses a part past a line’s rest, a product that is not the order’s, and half of one, 400, writing nothing', async () => {
    const { w, give, confirmAlone } = await parts();
    const draft = await w.made();
    expect((await confirmAlone(draft.record.id)).statusCode).toBe(200);
    const refusals = await Promise.all(
      [
        [{ productId: w.ids.cement, quantity: 10.001 }],
        [{ productId: w.ids.fee, quantity: 1 }],
        [],
        [
          { productId: w.ids.cement, quantity: 1 },
          { productId: w.ids.cement, quantity: 2 },
        ],
      ].map(async (lines) => (await give(draft.record.id, 'confirm', { lines })).statusCode),
    );
    expect(refusals).toEqual([400, 400, 400, 400]);
    expect((await w.storedOrder(draft.record.id)).state).toBe('confirmed');
  });

  it('part-give#2: refuses a part once the order has PARTS_MAX of them, 400', async () => {
    const { w, give } = await parts();
    const draft = await w.made();
    expect((await give(draft.record.id, 'confirm')).statusCode).toBe(200);
    const stored = await w.storedOrder(draft.record.id);
    const tiny = (at: number) => ({
      id: newFiledId('deliveries', DAY, newId()),
      number: `GH-${String(at + 1).padStart(5, '0')}`,
      day: DAY,
      lines: [{ ...stored.lines[0], quantity: 0.001, amount: 1 }],
    });
    await w.alterOrder(draft.record.id, {
      request: null,
      delivered: Array.from({ length: PARTS_MAX }, (_, at) => tiny(at)),
    });
    expect((await give(draft.record.id, 'send')).statusCode).toBe(400);
  });

  it('part-give#2: cancels the rest of an order with a part delivered, which keeps what was delivered and is done', async () => {
    const { w, docOf, give, deliver } = await parts();
    const draft = await w.made();
    await give(draft.record.id, 'confirm', { lines: [{ productId: w.ids.cement, quantity: 6 }] });
    await deliver(draft.record.id);
    const doc = await docOf(draft.record.id);
    const cancelled = await w.office.call.send('POST', orderRoutes.cancel(draft.record.id), {
      version: doc.v,
      reason: 'khách đổi ý',
    });
    expect(cancelled.statusCode).toBe(200);
    const done = await w.storedOrder(draft.record.id);
    expect(done).toMatchObject({
      state: 'fulfilled',
      request: null,
      cancelReason: 'khách đổi ý',
      total: amountOf(95000, 6),
    });
    expect(done.lines.map((line) => [line.code, line.quantity, line.amount])).toEqual([
      ['VT-1', 6, amountOf(95000, 6)],
    ]);
  });

  it('part-give#2: does not cancel an order with a part delivered while a delivery of it is live, 409', async () => {
    const { w, docOf, give, deliver } = await parts();
    const draft = await w.made();
    await give(draft.record.id, 'confirm', { lines: [{ productId: w.ids.cement, quantity: 6 }] });
    await deliver(draft.record.id);
    await give(draft.record.id, 'send');
    const doc = await docOf(draft.record.id);
    const refused = await w.office.call.send('POST', orderRoutes.cancel(draft.record.id), {
      version: doc.v,
    });
    expect(refused.statusCode).toBe(409);
    expect((await w.storedOrder(draft.record.id)).state).toBe('confirmed');
  });

  it('part-give#2: a part delivered puts the order back at the status it stood at when it was given', async () => {
    const own = { ...DEMO_PREPARED_LINE, stock: undefined };
    const { w, docOf, give, deliver } = await parts(async (tenant) => {
      await putPart(tenant.t.client, tenant.t.id, 'line', own);
    });
    const draft = await w.made();
    const alone = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(alone.statusCode).toBe(200);
    const moved = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
      version: (await docOf(draft.record.id)).v,
      status: 'prepared',
    });
    expect(moved.statusCode).toBe(200);
    const sent = await give(draft.record.id, 'send', {
      lines: [{ productId: w.ids.sand, quantity: 1 }],
    });
    expect(sent.statusCode).toBe(200);
    expect((await w.storedOrder(draft.record.id)).request).toMatchObject({ from: 'prepared' });
    await deliver(draft.record.id);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'confirmed',
      status: 'prepared',
      request: null,
    });
  });

  it('given-status#6: a give lands the order on the company’s given step, naming the step it was given from, and a part delivered brings it back there', async () => {
    const own = {
      ...DEMO_PREPARED_LINE,
      stock: undefined,
      given: {
        ...DEMO_PREPARED_LINE.given,
        order: { word: { vi: 'Đã giao cho tài xế', en: 'Given' } },
      },
    };
    const { w, docOf, give, deliver } = await parts(async (tenant) => {
      await putPart(tenant.t.client, tenant.t.id, 'line', own);
    });
    const draft = await w.made();
    const alone = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(alone.statusCode).toBe(200);
    const prepared = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
      version: (await docOf(draft.record.id)).v,
      status: 'prepared',
    });
    expect(prepared.statusCode).toBe(200);
    const sent = await give(draft.record.id, 'send', {
      lines: [{ productId: w.ids.sand, quantity: 1 }],
    });
    expect(sent.statusCode).toBe(200);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'confirmed',
      status: 'given',
      request: { from: 'prepared' },
    });
    await deliver(draft.record.id);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'confirmed',
      status: 'prepared',
      request: null,
    });
  });

  it('given-status#7: a company with a given step has its order back at the step it was given from when the note is cancelled; one with no given step writes no mark', async () => {
    const own = {
      ...DEFAULT_LINE,
      given: { ...DEFAULT_LINE.given, order: { word: { vi: 'Đã giao cho tài xế', en: 'Given' } } },
    };
    const { w, docOf, give } = await parts(async (tenant) => {
      await putPart(tenant.t.client, tenant.t.id, 'line', own);
    });
    const draft = await w.made();
    const alone = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(alone.statusCode).toBe(200);
    for (const status of ['accepted', 'ready']) {
      const moved = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
        version: (await docOf(draft.record.id)).v,
        status,
      });
      expect(moved.statusCode).toBe(200);
    }
    const sent = await give(draft.record.id, 'send');
    expect(sent.statusCode).toBe(200);
    const stored = await w.storedOrder(draft.record.id);
    expect(stored).toMatchObject({ status: 'given', request: { from: 'ready', landed: true } });
    const note = await w.requestDoc(stored.request!.id);
    const cancelled = await w.office.call.send('POST', deliveryRoutes.cancel(note.record.id), {
      version: note.v,
    });
    expect(cancelled.statusCode).toBe(200);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'confirmed',
      status: 'ready',
      request: null,
    });

    // no given step: no mark, and the order is as it was
    await putPart(w.t.client, w.t.id, 'line', DEFAULT_LINE);
    const other = await w.made();
    const plain = await give(other.record.id, 'confirm');
    expect(plain.statusCode).toBe(200);
    expect((await w.storedOrder(other.record.id)).request).not.toHaveProperty('landed');
  });

  it('part-goods#1: a company that keeps stock is given a part as any other, its link naming the part, and a whole give names none', async () => {
    const { w, give } = await parts(async (tenant) => {
      await putPart(tenant.t.client, tenant.t.id, 'line', DEMO_PREPARED_LINE);
    });
    const draft = await w.made();
    const part = await give(draft.record.id, 'confirm', {
      lines: [{ productId: w.ids.cement, quantity: 6 }],
    });
    expect(part.statusCode, part.body).toBe(200);
    expect((await w.storedOrder(draft.record.id)).request).toMatchObject({
      part: [{ productId: w.ids.cement, quantity: 6 }],
    });
    const other = await w.made();
    const whole = await give(other.record.id, 'confirm', {
      lines: [
        { productId: w.ids.cement, quantity: 10 },
        { productId: w.ids.sand, quantity: 2 },
      ],
    });
    expect(whole.statusCode).toBe(200);
    expect((await w.storedOrder(other.record.id)).request).not.toHaveProperty('part');
  });
});

describe('a walk-in buyer, the order’s own dates, a copy and the customer’s book', () => {
  const detailOf = (reply: { json: () => unknown }) =>
    (reply.json() as { details?: string }).details;
  const MAP = 'https://maps.app.goo.gl/abc123';

  it('saves a walk-in buyer with no customer behind them, keeps them across a save and a confirm, and gives them to the delivery with the place sent', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made({
      customerId: undefined,
      walkIn: { name: 'Khách lẻ', phone: '0901222333', address: '5 Hai Bà Trưng', mapUrl: MAP },
    });
    expect(draft.record.customer).toEqual({
      walkIn: true,
      // the copy says the customers' form as one of a customer's does; nothing of a customer's migrations reaches it
      schemaVersion: newestOf(CUSTOMER_KIND),
      name: 'Khách lẻ',
      extra: { phone: '0901222333', address: '5 Hai Bà Trưng', mapUrl: MAP },
    });
    expect(customerIdOf(draft.record.customer)).toBeNull();

    // the link is kept only beside an address; a name alone leaves the extra empty
    const bare = await w.made({
      customerId: undefined,
      walkIn: { name: 'Khách lẻ', mapUrl: MAP },
    });
    expect(bare.record.customer).toEqual({
      walkIn: true,
      schemaVersion: newestOf(CUSTOMER_KIND),
      name: 'Khách lẻ',
      extra: {},
    });

    const saved = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ customerId: undefined, walkIn: { name: 'Khách lẻ 2' } }),
        version: draft.v,
      }),
    );
    expect(saved.record.customer).toEqual({
      walkIn: true,
      schemaVersion: newestOf(CUSTOMER_KIND),
      name: 'Khách lẻ 2',
      extra: {},
    });

    const sent = await w.confirmed(saved, w.driverOne, {
      place: { address: '9 Pasteur', mapUrl: MAP },
    });
    expect(sent.record.state).toBe('confirmed');
    const delivery = await w.requestDoc(sent.record.request!.id);
    expect(delivery.record.customer).toEqual({
      walkIn: true,
      schemaVersion: newestOf(CUSTOMER_KIND),
      name: 'Khách lẻ 2',
      extra: { address: '9 Pasteur', mapUrl: MAP },
    });
    expect((await w.storedOrder(draft.record.id)).customer).toMatchObject({ extra: {} });
  });

  it('refuses a body that names both buyers or neither, a walk-in phone that is none and a map link that is not Google’s, 400, and writes nothing', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const both = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ walkIn: { name: 'Khách lẻ' } }),
    );
    const neither = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ customerId: undefined }),
    );
    const resaveBoth = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody({ walkIn: { name: 'Khách lẻ' } }),
      version: draft.v,
    });
    const resaveNeither = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody({ customerId: undefined }),
      version: draft.v,
    });
    const badPhone = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ customerId: undefined, walkIn: { name: 'Khách lẻ', phone: 'abc' } }),
    );
    const badLink = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({
        customerId: undefined,
        walkIn: { name: 'Khách lẻ', address: 'x', mapUrl: 'https://example.com/x' },
      }),
    );

    expect(
      [both, neither, resaveBoth, resaveNeither, badPhone, badLink].map((r) => r.statusCode),
    ).toEqual([400, 400, 400, 400, 400, 400]);
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
  });

  it('copies an order of the company with its number as a memo, and refuses a copy of one that is not', async () => {
    const w = await ordersTenant(cs);
    const original = await w.made();

    const copy = await w.made({ copiedFrom: original.record.id });
    expect(copy.record.copiedFrom).toEqual({
      id: original.record.id,
      number: original.record.number,
    });
    expect(original.record.copiedFrom).toBeUndefined();

    const missing = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ copiedFrom: newFiledId('orders', DAY, newId()) }),
    );
    expect(missing.statusCode).toBe(400);
    expect(detailOf(missing)).toBe('an order of the company to copy');
    expect((await w.ordersOn(DAY)).records).toHaveLength(2);
  });

  it('keeps the order’s own date and the planned day a save sends, clears them as the day typed in and the empty day, and keeps them over a save that sends none', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made({ orderedOn: '2026-10-25', deliverOn: '2026-10-29' });
    expect(draft.record).toMatchObject({ orderedOn: '2026-10-25', deliverOn: '2026-10-29' });
    expect(orderDayOf(draft.record)).toBe('2026-10-25');

    const kept = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ note: 'x' }),
        version: draft.v,
      }),
    );
    expect(kept.record).toMatchObject({ orderedOn: '2026-10-25', deliverOn: '2026-10-29' });

    const cleared = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody({ orderedOn: DAY, deliverOn: '' }),
        version: kept.v,
      }),
    );
    expect(cleared.record.orderedOn).toBeUndefined();
    expect(cleared.record.deliverOn).toBeUndefined();
    expect(orderDayOf(cleared.record)).toBe(DAY);

    // the send window opens on the order's own date: a delivery for a day before it is refused, the date itself is not
    const dated = await w.made({ orderedOn: '2026-10-26' });
    const early = await w.give(dated, { day: '2026-10-25' }, w.office.call, w.driverOne);
    expect(early.statusCode).toBe(400);
    const sent = await w.confirmed(dated, w.driverOne, { day: '2026-10-26' });
    const delivery = await w.requestDoc(sent.record.request!.id);
    expect(delivery.record.order).toMatchObject({ orderedOn: '2026-10-26' });
    const plain = await w.confirmed(await w.made(), w.driverOne);
    expect((await w.requestDoc(plain.record.request!.id)).record.order).not.toHaveProperty(
      'orderedOn',
    );
  });

  it('refuses an order’s own date a week and a day or more away and a planned day before it or past the send window, 400, with the reason, on the add and on the save', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made({ deliverOn: '2026-10-29' });
    const asAdd = async (over: object) => w.office.call.send('POST', ROUTES.orders, w.body(over));
    const asSave = async (over: object) =>
      w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(over),
        version: draft.v,
      });

    const tooOld = await asAdd({ orderedOn: '2026-10-20' });
    const tooNew = await asAdd({ orderedOn: '2026-10-30' });
    const notADay = await asAdd({ orderedOn: '2026-13-40' });
    const beforeOwn = await asAdd({ orderedOn: '2026-10-27', deliverOn: '2026-10-26' });
    const tooFar = await asAdd({ deliverOn: '2027-03-01' });
    const savedOld = await asSave({ orderedOn: '2026-10-20' });
    // a new own date after the kept plan: the plan is judged against the date the save leaves
    const savedAfterPlan = await asSave({ orderedOn: '2026-10-29' });
    const savedLater = await asSave({ orderedOn: '2026-10-30' });
    const savedPlanBefore = await asSave({ deliverOn: '2026-10-20' });

    expect([tooOld, tooNew, notADay, savedOld, savedLater].map((r) => r.statusCode)).toEqual([
      400, 400, 400, 400, 400,
    ]);
    expect([tooOld, tooNew, savedOld, savedLater].map(detailOf)).toEqual(
      Array(4).fill(ORDER_DATE_REFUSED),
    );
    expect([beforeOwn, tooFar, savedPlanBefore].map((r) => r.statusCode)).toEqual([400, 400, 400]);
    expect([beforeOwn, tooFar, savedPlanBefore].map(detailOf)).toEqual(
      Array(3).fill(DELIVER_DATE_REFUSED),
    );
    // the plan kept (the 29th) stands on the date it moves to (the 29th): not refused
    expect(savedAfterPlan.statusCode).toBe(200);
  });

  it('leaves the customer’s book of addresses out of the order’s copy and of its delivery’s, and keeps the main address and the phone', async () => {
    const w = await ordersTenant(cs);
    const place = newId();
    const { v } = await docIn(w.t.rootCall, 'customers', w.ids.anh);
    const saved = await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.anh), {
      name: 'Anh Hùng',
      extra: {
        phone: '0901 111 222',
        address: '12 Lê Lợi',
        addresses: [{ id: place, address: '77 Nguyễn Huệ' }],
        usualPlace: place,
      },
      version: v,
    });
    expect(saved.statusCode).toBe(200);

    const draft = await w.made();
    expect(draft.record.customer).toMatchObject({
      extra: { phone: '0901 111 222', address: '12 Lê Lợi' },
    });
    expect(draft.record.customer.extra).not.toHaveProperty('addresses');
    expect(draft.record.customer.extra).not.toHaveProperty('usualPlace');
    const resaved = w.orderDoc(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(),
        version: draft.v,
      }),
    );
    expect(resaved.record.customer.extra).not.toHaveProperty('addresses');
    expect(resaved.record.customer.extra).not.toHaveProperty('usualPlace');
    const sent = await w.confirmed(resaved);
    const { extra } = (await w.requestDoc(sent.record.request!.id)).record.customer;
    expect(extra).not.toHaveProperty('addresses');
    expect(extra).not.toHaveProperty('usualPlace');
  });
});

describe('an order with no products, by what the customer sent (`orderByMessage`)', () => {
  const words = { text: '10 áo đen\n5 quần' };
  const none = { lines: [], noLines: true, message: words };
  /** A tenant whose company takes such orders, or not. */
  async function taking(orderByMessage = true) {
    const w = await ordersTenant(cs);
    const tick = (on: boolean) =>
      putPart(w.t.client, w.t.id, 'config', {
        name: 'Shop',
        colour: '#2f7d6d',
        languages: ['vi'],
        defaultLanguage: 'vi',
        orderByMessage: on,
      });
    await tick(orderByMessage);
    return { w, tick };
  }
  const refusedFor = (reply: { statusCode: number; json: () => unknown }) => {
    expect(reply.statusCode).toBe(400);
    expect((reply.json() as { details: string }).details).toBe(NO_LINES_REFUSED);
  };

  it('is stored with no line, no total and the words, and answered again to the same press', async () => {
    const { w } = await taking();
    const sent = w.body(none);
    const first = await w.office.call.send('POST', ROUTES.orders, sent);
    expect(first.statusCode).toBe(201);
    const stored = await w.storedOrder(sent.id);
    expect(stored).toMatchObject({ lines: [], message: words, state: 'draft' });
    expect(stored).not.toHaveProperty('total');
    expect((await w.office.call.send('POST', ROUTES.orders, sent)).statusCode).toBe(201);
    const other = await w.office.call.send('POST', ROUTES.orders, {
      ...sent,
      message: { text: 'khác' },
    });
    expect(other.statusCode).toBe(409);
  });

  it('off, `noLines` and `message` are refused, and an order that holds one is still saved', async () => {
    const { w, tick } = await taking(false);
    refusedFor(await w.office.call.send('POST', ROUTES.orders, w.body(none)));
    refusedFor(await w.office.call.send('POST', ROUTES.orders, w.body({ message: words })));
    // a company with no record of settings has not turned it on either
    const bare = await ordersTenant(cs);
    refusedFor(await bare.office.call.send('POST', ROUTES.orders, bare.body(none)));

    await tick(true);
    const draft = await w.made(none);
    const plain = await w.made();
    await tick(false);
    const save = (id: string, version: string, over: object) =>
      w.office.call.send('PUT', orderRoutes.one(id), { ...w.resaveBody(over), version });
    refusedFor(await save(plain.record.id, plain.v, { lines: [], noLines: true }));
    refusedFor(await save(plain.record.id, plain.v, { message: words }));
    refusedFor(await save(draft.record.id, draft.v, { ...none, message: { text: 'khác' } }));
    const kept = await save(draft.record.id, draft.v, none);
    expect(kept.statusCode).toBe(200);
    const taken = await save(draft.record.id, savedOrderSchema.parse(kept.json()).v, {
      lines: [],
      noLines: true,
      message: null,
    });
    expect(taken.statusCode).toBe(200);
    expect(await w.storedOrder(draft.record.id)).not.toHaveProperty('message');
  });

  it('the give copies the message only with no lines', async () => {
    const { w } = await taking();
    const bare = await w.confirmed(await w.made(none));
    const note = (await w.requestDoc(bare.record.request!.id)).record;
    expect(note).toMatchObject({ lines: [], message: words });
    expect(note).not.toHaveProperty('total');
    const typed = await w.confirmed(await w.made({ message: words }));
    expect((await w.requestDoc(typed.record.request!.id)).record).not.toHaveProperty('message');
    expect((await w.storedOrder(typed.record.id)).message).toEqual(words);
  });

  it('a confirmed order never loses its products, and typed lines reach the waiting note and take its message off', async () => {
    const { w } = await taking();
    const bare = await w.confirmed(await w.made(none));
    const id = bare.record.id;
    const correct = async (body: object) =>
      w.office.call.send('PUT', orderRoutes.correct(id), {
        version: (await w.read(DAY, id)).v,
        ...body,
      });
    const noted = await correct({ lines: [], noLines: true, note: 'gọi trước' });
    expect(noted.statusCode).toBe(200);
    expect((await w.requestDoc(bare.record.request!.id)).record).toMatchObject({
      lines: [],
      message: words,
      note: 'gọi trước',
    });
    const typed = await correct({ lines: [{ productId: w.ids.cement, quantity: 2 }] });
    expect(typed.statusCode).toBe(200);
    const note = (await w.requestDoc(bare.record.request!.id)).record;
    expect(note.lines).toHaveLength(1);
    expect(note).not.toHaveProperty('message');
    expect(await w.storedOrder(id)).toMatchObject({ message: words, total: 190000 });
    refusedFor(await correct({ lines: [], noLines: true }));
  });

  /** An order given to a driver and pressed two steps on, in a company that repacks, with its correction. */
  async function packed(over: object) {
    const { w } = await taking();
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
      orderByMessage: true,
      repackOnCorrect: true,
    });
    const sent = await w.confirmed(await w.made(over));
    const id = sent.record.id;
    for (const status of ['accepted', 'ready']) {
      const pressed = await w.office.call.send('POST', orderRoutes.status(id), {
        version: (await w.read(DAY, id)).v,
        status,
      });
      expect(pressed.statusCode).toBe(200);
    }
    const note = async () => (await w.requestDoc(sent.record.request!.id)).record;
    const correct = async (body: object, version?: string) =>
      w.office.call.send('PUT', orderRoutes.correct(id), {
        version: version ?? (await w.read(DAY, id)).v,
        ...body,
      });
    return { w, id, note, correct };
  }

  it('a changed message on an order with no lines reaches the waiting note and takes a packed order back, once', async () => {
    const { w, id, note, correct } = await packed(none);
    const version = (await w.read(DAY, id)).v;
    const changed = { lines: [], noLines: true, message: { text: '12 áo đen' } };
    const saved = await correct(changed, version);
    expect(saved.statusCode).toBe(200);
    expect(await w.storedOrder(id)).toMatchObject({ message: changed.message });
    expect(await w.storedOrder(id)).not.toHaveProperty('status');
    const delivery = await note();
    expect(delivery).toMatchObject({ lines: [], message: changed.message });
    expect(delivery.corrected?.what).toEqual({ goods: expect.any(Number) as number });
    expect((await correct(changed, version)).statusCode).toBe(200);
    expect(await note()).toEqual(delivery);
    expect((await correct({ ...changed, message: words }, version)).statusCode).toBe(409);
    expect((await correct({ ...changed, message: null })).statusCode).toBe(200);
    expect(await note()).not.toHaveProperty('message');
    expect(await w.storedOrder(id)).not.toHaveProperty('message');
  });

  it('with lines, a changed message alone takes no step back and never reaches the note', async () => {
    const { w, id, note, correct } = await packed({ message: words });
    const lines = (await w.storedOrder(id)).lines.map(({ productId, quantity }) => ({
      productId,
      quantity,
    }));
    const saved = await correct({ lines, message: { text: 'khác' } });
    expect(saved.statusCode).toBe(200);
    expect(await w.storedOrder(id)).toMatchObject({ message: { text: 'khác' }, status: 'ready' });
    expect(await note()).not.toHaveProperty('message');
    expect(await note()).not.toHaveProperty('corrected');
  });

  it('off, an order that holds one is still corrected, and takes no new words', async () => {
    const { w, tick } = await taking();
    const bare = await w.confirmed(await w.made(none));
    const id = bare.record.id;
    await tick(false);
    const correct = async (body: object) =>
      w.office.call.send('PUT', orderRoutes.correct(id), {
        version: (await w.read(DAY, id)).v,
        lines: [],
        noLines: true,
        ...body,
      });
    refusedFor(await correct({ message: { text: 'khác' } }));
    expect((await correct({ note: 'gọi trước', message: words })).statusCode).toBe(200);
    expect((await correct({ message: null })).statusCode).toBe(200);
    expect(await w.storedOrder(id)).not.toHaveProperty('message');
  });
});

describe('a walk-in buyer with no name (`walkInNoName`)', () => {
  const walkIn = { name: 'Khách lẻ · 0903 111 001', unnamed: true, phone: '0903111001' };
  const unnamed = { customerId: undefined, walkIn };
  async function taking(walkInNoName: boolean) {
    const w = await ordersTenant(cs);
    const tick = (on: boolean) =>
      putPart(w.t.client, w.t.id, 'config', {
        name: 'Shop',
        colour: '#2f7d6d',
        languages: ['vi'],
        defaultLanguage: 'vi',
        walkInNoName: on,
      });
    await tick(walkInNoName);
    return { w, tick };
  }
  const refused = (reply: { statusCode: number; json: () => unknown }) => {
    expect(reply.statusCode).toBe(400);
    expect((reply.json() as { details: string }).details).toBe(UNNAMED_REFUSED);
  };

  it('is refused while the company has not turned it on, and writes nothing', async () => {
    const { w } = await taking(false);
    refused(await w.office.call.send('POST', ROUTES.orders, w.body(unnamed)));
    const draft = await w.made({ customerId: undefined, walkIn: { name: 'An' } });
    refused(
      await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
        ...w.resaveBody(unnamed),
        version: draft.v,
      }),
    );
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
  });

  it('is refused with no phone, whatever the company says', async () => {
    const { w } = await taking(true);
    const reply = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ customerId: undefined, walkIn: { name: 'Khách lẻ', unnamed: true } }),
    );
    expect(reply.statusCode).toBe(400);
    expect((await w.ordersOn(DAY)).records).toEqual([]);
  });

  it('is kept marked, makes no customer, is one order when sent again, and is saved again once turned off', async () => {
    const { w, tick } = await taking(true);
    const before = await w.office.call.get(copyRoute('customers'));
    const sent = w.body(unnamed);
    const first = await w.office.call.send('POST', ROUTES.orders, sent);
    expect(first.statusCode).toBe(201);
    expect((await w.office.call.send('POST', ROUTES.orders, sent)).statusCode).toBe(201);
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
    const draft = w.orderDoc(first, 201);
    expect(draft.record.customer).toMatchObject({
      walkIn: true,
      unnamed: true,
      name: walkIn.name,
      extra: { phone: '0903111001' },
    });
    expect((await w.office.call.get(copyRoute('customers'))).json()).toEqual(before.json());

    await tick(false);
    const saved = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody(unnamed),
      version: draft.v,
    });
    expect(saved.statusCode).toBe(200);
  });

  it('saves and confirms an order that names no delivery day', async () => {
    const { w } = await taking(true);
    const sent = await w.confirmed(await w.made(unnamed));
    expect(sent.record.state).toBe('confirmed');
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('deliverOn');
  });
});
