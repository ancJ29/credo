import {
  type ActivityClient,
  ActivityError,
  deliveryRoutes,
  orderHistoryReplySchema,
  orderRoutes,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';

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
  call.get(orderRoutes.history(order.day, order.id));

/** An order made, given to the first driver, cancelled with its delivery, given again to the second, delivered. */
async function story(w: World) {
  const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const draft = await w.made();
  const given = await w.confirmed(draft);
  const request = await w.requestDoc(DAY, given.order.request!.id);
  const cancelled = await w.office.call.send(
    'POST',
    deliveryRoutes.cancel(DAY, request.request.id),
    {
      version: request.version,
    },
  );
  expect(cancelled.statusCode).toBe(200);
  const freed = await w.read(DAY, draft.order.id);
  const again = await w.office.call.send(
    'POST',
    orderRoutes.send(DAY, draft.order.id),
    w.sendBody(freed, driver),
  );
  expect(again.statusCode).toBe(200);
  const sent = w.orderDoc(again);
  const second = await w.requestDoc(DAY, sent.order.request!.id);
  expect((await deliverWithPhoto(driver.call, second.request.id, second.version)).statusCode).toBe(
    200,
  );
  return { order: draft.order, driver };
}

describe('An order’s history is who acted on it and on each delivery it ever had, newest first', () => {
  it('reads an order made, given, its delivery cancelled, given again and delivered, whole and in order', async () => {
    const w = await setup();
    const { order, driver } = await story(w);

    const reply = await history(w.office.call, order);

    expect(reply.statusCode).toBe(200);
    const { lines } = orderHistoryReplySchema.parse(reply.json());
    expect(lines.map((line) => line.action)).toEqual([
      'delivery.deliver',
      'order.send',
      'delivery.cancel',
      'order.confirm',
      'order.create',
    ]);
    expect(lines.map((line) => line.to)).toEqual([
      undefined,
      driver.employee.name,
      undefined,
      w.driverOne.employee.name,
      undefined,
    ]);
    expect(lines[0]?.by).toBe(driver.employee.name);
    expect(lines[4]?.by).toBe(w.office.employee.name);
  });

  it('reads the owner’s own acts as no name, and never a value, a customer or a phone', async () => {
    const w = await setup();
    const made = await w.made({}, w.t.rootCall);
    const changed = await w.t.rootCall.send('PUT', orderRoutes.one(DAY, made.order.id), {
      ...w.body({ lines: [{ productId: w.ids.cement, quantity: 7 }] }),
      version: made.version,
    });
    expect(changed.statusCode).toBe(200);

    const reply = await history(w.t.rootCall, made.order);
    const { lines } = orderHistoryReplySchema.parse(reply.json());

    expect(lines.map((line) => [line.action, line.by])).toEqual([
      ['order.save', null],
      ['order.create', null],
    ]);
    const text = reply.body;
    for (const value of ['Anh Hùng', '0901', '95000', '12 Lê Lợi', 'Xi măng']) {
      expect(text).not.toContain(value);
    }
  });

  it('leaves out a refused attempt and the asking for the photo’s address', async () => {
    const w = await setup();
    const draft = await w.made();
    const given = await w.confirmed(draft);
    const stale = await w.office.call.send('POST', orderRoutes.cancel(DAY, draft.order.id), {
      version: draft.version,
    });
    expect(stale.statusCode).toBe(409);
    const request = await w.requestDoc(DAY, given.order.request!.id);
    await w.driverOne.call.send('POST', deliveryRoutes.photoAddress(DAY, request.request.id), {
      type: 'image/jpeg',
      bytes: 10,
    });

    const { lines } = orderHistoryReplySchema.parse(
      (await history(w.office.call, draft.order)).json(),
    );

    expect(lines.map((line) => line.action)).toEqual(['order.confirm', 'order.create']);
  });

  it('is a 403 without the right to see orders, a 401 unsigned and a 404 for no order', async () => {
    const w = await setup();
    const draft = await w.made();

    expect((await history(w.someone.call, draft.order)).statusCode).toBe(403);
    expect((await history(w.t.as(''), draft.order)).statusCode).toBe(401);
    expect(
      (await history(w.office.call, { day: DAY, id: '9b1f6b0e-7c1d-4f4e-9a7f-2f6f0f3a1b11' }))
        .statusCode,
    ).toBe(404);
    expect((await history(w.office.call, { day: DAY, id: 'nobody' })).statusCode).toBe(404);
    expect((await history(w.office.call, { day: 'today', id: draft.order.id })).statusCode).toBe(
      404,
    );
    expect((await history(w.viewer.call, draft.order)).statusCode).toBe(200);
  });

  it('is a 404 for another company’s order', async () => {
    const mine = await setup();
    const theirs = await setup();
    const draft = await theirs.made();

    expect((await history(mine.office.call, draft.order)).statusCode).toBe(404);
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
      const reply = await history(w.office.call, draft.order);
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
    expect((await history(w.office.call, given.order)).statusCode).toBe(200);
    failOn = given.order.request!.id;

    expect((await history(w.office.call, given.order)).statusCode).toBe(503);
  });

  it('is a 503 when the order’s entries run past the pages read, never a part as if whole', async () => {
    const real = clientOf(audit);
    const w = await setup({
      ...real,
      readTarget: () => Promise.resolve({ entries: [], next: 'more' }),
    });
    const draft = await w.made();

    expect((await history(w.office.call, draft.order)).statusCode).toBe(503);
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

    const reply = await history(w.office.call, draft.order);

    expect(reply.statusCode).toBe(200);
    expect(asked).toEqual([undefined, 'second']);
    expect(orderHistoryReplySchema.parse(reply.json()).lines).toEqual([]);
  });
});
