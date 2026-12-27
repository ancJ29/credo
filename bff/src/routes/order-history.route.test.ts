import {
  newFiledId,
  type ActivityClient,
  ActivityError,
  closeRequestFor,
  deliveryRoutes,
  driverDay,
  employeeRoutes,
  orderHistoryReplySchema,
  orderRoutes,
  reconciliationRoutes,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { DEMO_PREPARED_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
let audit: RunningAudit;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
  audit = await startAudit(inject('auditBinary'));
});
afterAll(async () => {
  await cs.stop();
  await audit.stop();
});

/** A clock that moves a second at each look, so the log's entries come in a known order. */
function ticking() {
  let time = Date.UTC(2026, 9, 28, 9, 0, 0);
  return () => (time += 1000);
}

async function setup(activity: ActivityClient | null = clientOf(audit)) {
  const w = await ordersTenant(cs, {
    now: ticking(),
    ...(activity === null ? {} : { activity }),
  });
  return w;
}

type World = Awaited<ReturnType<typeof setup>>;

const history = (call: World['office']['call'], order: { day: string; id: string }) =>
  call.get(orderRoutes.history(order.id));

/** An order made, given to the first driver, cancelled with its delivery, given again to the second, delivered. */
async function story(w: World) {
  const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const draft = await w.made();
  const given = await w.confirmed(draft);
  const request = await w.requestDoc(given.record.request!.id);
  const cancelled = await w.office.call.send('POST', deliveryRoutes.cancel(request.record.id), {
    version: request.v,
    reason: 'Sai địa chỉ',
  });
  expect(cancelled.statusCode).toBe(200);
  const freed = await w.read(DAY, draft.record.id);
  const again = await w.office.call.send(
    'POST',
    orderRoutes.send(draft.record.id),
    w.sendBody(freed, driver),
  );
  expect(again.statusCode).toBe(200);
  const sent = w.orderDoc(again);
  const second = await w.requestDoc(sent.record.request!.id);
  expect((await deliverWithPhoto(driver.call, second.record.id, second.v)).statusCode).toBe(200);
  return { order: draft.record, driver };
}

describe('An order’s history is who acted on it and on each delivery it ever had, newest first', () => {
  it('reads an order made, given, its delivery cancelled, given again and delivered, whole and in order', async () => {
    const w = await setup();
    const { order, driver } = await story(w);

    const reply = await history(w.office.call, order);

    expect(reply.statusCode).toBe(200);
    const { lines } = orderHistoryReplySchema.parse(reply.json());
    // the rule's line comes first, in every company: the order the delivery fulfilled, and after whose press
    expect(lines.map((line) => line.action)).toEqual([
      'delivery.deliver',
      'delivery.deliver',
      'order.send',
      'delivery.cancel',
      'order.send',
      'order.confirm',
      'order.create',
    ]);
    expect(lines.map((line) => line.reason)).toEqual([
      undefined,
      undefined,
      undefined,
      'Sai địa chỉ',
      undefined,
      undefined,
      undefined,
    ]);
    expect(lines[0]?.ruled).toEqual({
      status: 'fulfilled',
      rule: 'delivered-fulfils',
      kind: 'order',
    });
    expect(lines[1]?.ruled).toBeUndefined();
    expect(lines.map((line) => line.to)).toEqual([
      undefined,
      undefined,
      driver.employee.name,
      undefined,
      w.driverOne.employee.name,
      undefined,
      undefined,
    ]);
    expect(lines.slice(0, 2).map((line) => line.by)).toEqual([
      driver.employee.name,
      driver.employee.name,
    ]);
    expect(lines[6]?.by).toBe(w.office.employee.name);
    // each delivery's line names its own delivery, and says where its driver did it
    expect(lines.map((line) => line.byDriver)).toEqual([
      undefined,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(lines[0]?.delivery).toBeUndefined();
    expect(lines[1]?.delivery).toEqual(expect.any(String));
    expect(lines[3]?.delivery).toEqual(expect.any(String));
    expect(lines[3]?.delivery).not.toBe(lines[1]?.delivery);
  });

  it('words-details#23: a driver’s day closed over two waiting deliveries of two orders says, in each order’s history, its own cancel by the closer, and the closer’s own page holds the close’s one line; pressed again nothing shows twice', async () => {
    const w = await setup();
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const orders = [
      await w.confirmed(await w.made(), driver),
      await w.confirmed(await w.made(), driver),
    ];
    const requests = (await w.dueOn(DAY)).map(({ record }) => record);
    const body = closeRequestFor(driverDay(requests, driver.employee.id));
    const close = () =>
      w.office.call.send('POST', reconciliationRoutes.close(DAY, driver.employee.id), body);
    expect((await close()).statusCode).toBe(200);
    expect((await close()).statusCode).toBe(200);

    for (const order of orders) {
      const { lines } = orderHistoryReplySchema.parse(
        (await history(w.office.call, order.record)).json(),
      );
      const cancels = lines.filter((line) => line.action === 'delivery.cancel');
      expect(cancels).toHaveLength(1);
      expect(cancels[0]).toMatchObject({ byClose: true, by: w.office.employee.name });
      expect(requests.map(({ id }) => id)).toContain(cancels[0]?.delivery);
      expect(cancels[0]).not.toHaveProperty('byDriver');
      expect(lines.map((line) => line.action)).toEqual(
        expect.arrayContaining(['order.create', 'order.confirm']),
      );
    }
    const by = await w.t.rootCall.get(employeeRoutes.historyBy(w.office.employee.id));
    expect(by.statusCode).toBe(200);
    const mine = by.json<{ lines: { action: string }[] }>().lines.map((line) => line.action);
    expect(mine.filter((action) => action === 'reconciliation.close')).toHaveLength(1);
    expect(mine).not.toContain('delivery.cancel');
  });

  it('own-statuses#15: reads a delivery’s move to another status, and the rule that moved the order after it, as two lines of the order', async () => {
    const w = await setup();
    await putPart(w.t.client, w.t.id, 'line', DEMO_PREPARED_LINE);
    const draft = await w.made();
    const given = await w.confirmed(draft);
    const prepared = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
      version: (await w.read(DAY, draft.record.id)).v,
      status: 'prepared',
    });
    expect(prepared.statusCode).toBe(200);

    const request = await w.requestDoc(given.record.request!.id);
    const moved = await w.office.call.send('POST', deliveryRoutes.status(request.record.id), {
      version: request.v,
      status: 'left',
    });
    expect(moved.statusCode).toBe(200);
    const { lines } = orderHistoryReplySchema.parse(
      (await history(w.office.call, draft.record)).json(),
    );

    expect(lines.map((line) => [line.action, line.status, line.ruled?.status])).toEqual([
      ['delivery.status', undefined, 'left'],
      ['delivery.status', 'left', undefined],
      ['order.status', 'prepared', undefined],
      ['order.send', undefined, undefined],
      ['order.confirm', undefined, undefined],
      ['order.create', undefined, undefined],
    ]);
    expect(lines[0]?.ruled?.rule).toBe('on-its-way');
  });

  it('repack: reads a change of goods that took the order back as the rule’s line over the correction’s, once', async () => {
    const w = await setup();
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
      repackOnCorrect: true,
    });
    const draft = await w.made();
    await w.confirmed(draft);
    const pressed = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
      version: (await w.read(DAY, draft.record.id)).v,
      status: 'accepted',
    });
    expect(pressed.statusCode).toBe(200);
    const current = await w.read(DAY, draft.record.id);
    const corrected = await w.office.call.send('PUT', orderRoutes.correct(draft.record.id), {
      version: current.v,
      lines: [{ productId: w.ids.cement, quantity: 1 }],
    });
    expect(corrected.statusCode).toBe(200);

    const { lines } = orderHistoryReplySchema.parse(
      (await history(w.office.call, draft.record)).json(),
    );

    expect(lines.slice(0, 2).map((line) => [line.action, line.ruled?.status])).toEqual([
      ['order.correct', 'confirmed'],
      ['order.correct', undefined],
    ]);
    expect(lines.filter((line) => line.ruled?.rule === 'repack-on-correct')).toHaveLength(1);
  });

  it('reads a delivery’s move as a line of the order, with the day it was moved to, and never the day before or any other value', async () => {
    const w = await setup();
    const draft = await w.made();
    const given = await w.confirmed(draft);
    const request = await w.requestDoc(given.record.request!.id);
    const moved = await w.office.call.send('POST', deliveryRoutes.day(request.record.id), {
      version: request.v,
      day: '2026-10-30',
    });
    expect(moved.statusCode).toBe(200);

    const reply = await history(w.office.call, draft.record);

    const { lines } = orderHistoryReplySchema.parse(reply.json());
    expect(lines.map((line) => [line.action, line.day, line.by])).toEqual([
      ['delivery.day', '2026-10-30', w.office.employee.name],
      ['order.send', undefined, w.office.employee.name],
      ['order.confirm', undefined, w.office.employee.name],
      ['order.create', undefined, w.office.employee.name],
    ]);
    expect(reply.body).not.toContain('before');
  });

  it('gives each line the id of who did it, and the line that gave the order the driver’s', async () => {
    const w = await setup();
    const given = await w.confirmed(await w.made());

    const reply = await history(w.office.call, given.record);

    const { lines } = orderHistoryReplySchema.parse(reply.json());
    expect(lines.map((line) => [line.action, line.byId, line.toId])).toEqual([
      ['order.send', w.office.employee.id, w.driverOne.employee.id],
      ['order.confirm', w.office.employee.id, undefined],
      ['order.create', w.office.employee.id, undefined],
    ]);
  });

  it('reads the owner’s own acts as no name, and never a value, a customer or a phone', async () => {
    const w = await setup();
    const made = await w.made({}, w.t.rootCall);
    const changed = await w.t.rootCall.send('PUT', orderRoutes.one(made.record.id), {
      ...w.resaveBody({ lines: [{ productId: w.ids.cement, quantity: 7 }] }),
      version: made.v,
    });
    expect(changed.statusCode).toBe(200);

    const reply = await history(w.t.rootCall, made.record);
    const { lines } = orderHistoryReplySchema.parse(reply.json());

    expect(lines.map((line) => [line.action, line.by])).toEqual([
      ['order.save', null],
      ['order.create', null],
    ]);
    expect(lines.filter((line) => line.byId !== undefined)).toEqual([]);
    // the ids and times are the system's own and may hold any digits: only the rest is read
    const text = JSON.stringify(lines.map(({ id: _id, at: _at, ...rest }) => rest));
    for (const value of ['Anh Hùng', '0901', '95000', '12 Lê Lợi', 'Xi măng']) {
      expect(text).not.toContain(value);
    }
  });

  it('leaves out a refused attempt and the asking for the photo’s address', async () => {
    const w = await setup();
    const draft = await w.made();
    const given = await w.confirmed(draft);
    const stale = await w.office.call.send('POST', orderRoutes.cancel(draft.record.id), {
      version: draft.v,
    });
    expect(stale.statusCode).toBe(409);
    const request = await w.requestDoc(given.record.request!.id);
    await w.driverOne.call.send('POST', deliveryRoutes.photoAddress(request.record.id), {
      type: 'image/jpeg',
      bytes: 10,
    });

    const { lines } = orderHistoryReplySchema.parse(
      (await history(w.office.call, draft.record)).json(),
    );

    expect(lines.map((line) => line.action)).toEqual([
      'order.send',
      'order.confirm',
      'order.create',
    ]);
  });

  it('is a 403 without the right to see orders, a 401 unsigned and a 404 for no order', async () => {
    const w = await setup();
    const draft = await w.made();

    expect((await history(w.someone.call, draft.record)).statusCode).toBe(403);
    expect((await history(w.t.as(''), draft.record)).statusCode).toBe(401);
    const unmade = newFiledId('orders', DAY, newId());
    expect((await history(w.office.call, { day: DAY, id: unmade })).statusCode).toBe(404);
    expect((await history(w.office.call, { day: DAY, id: newId() })).statusCode).toBe(404);
    expect((await history(w.office.call, { day: DAY, id: 'nobody' })).statusCode).toBe(404);
    // an old address with the day in it names no order
    expect(
      (await w.office.call.get(`/api/orders/${DAY}/${draft.record.id}/history`)).statusCode,
    ).toBe(404);
    expect((await history(w.viewer.call, draft.record)).statusCode).toBe(200);
  });

  it('is a 404 for another company’s order', async () => {
    const mine = await setup();
    const theirs = await setup();
    const draft = await theirs.made();

    expect((await history(mine.office.call, draft.record)).statusCode).toBe(404);
  });

  it('is a 503 with no log configured, one that does not answer, or one that refuses', async () => {
    const real = clientOf(audit);
    const failing = (error: Error): ActivityClient => ({
      ...real,
      readTarget: () => Promise.reject(error),
    });
    for (const activity of [
      null,
      failing(new ActivityError(null, 'did not answer')),
      failing(new ActivityError(500, 'broke')),
      failing(new Error('odd')),
    ]) {
      const w = await setup(activity);
      const draft = await w.made();
      const reply = await history(w.office.call, draft.record);
      expect(reply.statusCode).toBe(503);
      expect(reply.body).not.toContain(audit.key);
    }
  });

  it('is a 503 when the read of a delivery fails, never the order’s lines alone', async () => {
    const real = clientOf(audit);
    let failOn = '';
    const w = await setup({
      ...real,
      readTarget: (client, target, page) =>
        target === failOn
          ? Promise.reject(new Error('odd'))
          : real.readTarget(client, target, page),
    });
    const given = await w.confirmed(await w.made());
    expect((await history(w.office.call, given.record)).statusCode).toBe(200);
    failOn = given.record.request!.id;

    expect((await history(w.office.call, given.record)).statusCode).toBe(503);
  });

  it('is a 503 when the order’s entries run past the pages read, never a part as if whole', async () => {
    const real = clientOf(audit);
    const w = await setup({
      ...real,
      readTarget: () => Promise.resolve({ entries: [], next: 'more' }),
    });
    const draft = await w.made();

    expect((await history(w.office.call, draft.record)).statusCode).toBe(503);
  });

  it('reads on from page to page until the last', async () => {
    const real = clientOf(audit);
    const asked: (string | undefined)[] = [];
    const w = await setup({
      ...real,
      readTarget: (client, target, page) => {
        asked.push(page?.after);
        return Promise.resolve({ entries: [], next: page?.after === undefined ? 'second' : null });
      },
    });
    const draft = await w.made();

    const reply = await history(w.office.call, draft.record);

    expect(reply.statusCode).toBe(200);
    expect(asked).toEqual([undefined, 'second']);
    expect(orderHistoryReplySchema.parse(reply.json()).lines).toEqual([]);
  });
});
