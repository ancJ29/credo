import {
  type ActivityEntry,
  deliveryDocSchema,
  deliveryRoutes,
  NOTE_MAX,
  orderHistoryReplySchema,
  orderRoutes,
  savedDeliverySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';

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

const MEMO = 'Đi cổng sau, gọi bà chủ';

/** A tenant whose office gives an order with a note of its own to a driver, and the calls of the memo. */
async function memoTenant(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
  const sent = async (over: object = {}) => {
    const order = await w.confirmed(await w.made({ note: 'Đơn gấp' }), tung, over);
    return { order, request: await w.requestDoc(order.record.request!.id) };
  };
  const change = (
    id: string,
    version: string,
    driverNote: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.driverNote(id), { version, driverNote });
  return { w, tung, sent, change };
}

describe('A delivery’s memo for its driver, written at the give', () => {
  it('is on the delivery beside the order’s note, its driver reads it, and a give without one writes none', async () => {
    const d = await memoTenant();
    const bare = await d.sent();
    expect(bare.request.record.note).toBe('Đơn gấp');
    expect(bare.request.record).not.toHaveProperty('driverNote');

    const todo = await d.sent({ driverNote: `  ${MEMO}  ` });

    expect(todo.request.record).toMatchObject({ note: 'Đơn gấp', driverNote: MEMO });
    expect((await d.w.requestDoc(todo.request.record.id, d.tung.call)).record.driverNote).toBe(
      MEMO,
    );
    // somebody who sees no price is sent it too
    expect((await d.w.requestDoc(todo.request.record.id, d.w.viewer.call)).record.driverNote).toBe(
      MEMO,
    );
    expect(todo.order.record.note).toBe('Đơn gấp');
  });

  it('refuses spaces alone and one too long, giving nothing', async () => {
    const d = await memoTenant();
    for (const driverNote of ['', '   ', 'a'.repeat(NOTE_MAX + 1)]) {
      const draft = await d.w.made();
      const reply = await d.w.give(draft, { driverNote }, d.w.office.call, d.tung);
      expect(reply.statusCode).toBe(400);
    }
    expect(await d.w.dueOn(DAY)).toEqual([]);
  });

  it('is the same send when the same press comes again', async () => {
    const d = await memoTenant();
    const draft = await d.w.made();
    const confirm = d.w.orderDoc(
      await d.w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
        version: draft.v,
      }),
    );
    const body = d.w.sendBody({ v: confirm.v, record: draft.record }, d.tung, { driverNote: MEMO });
    const first = d.w.orderDoc(
      await d.w.office.call.send('POST', orderRoutes.send(draft.record.id), body),
    );
    const again = d.w.orderDoc(
      await d.w.office.call.send('POST', orderRoutes.send(draft.record.id), body),
    );
    expect(again.v).toBe(first.v);
    expect((await d.w.dueOn(DAY)).map(({ record }) => record.driverNote)).toEqual([MEMO]);
  });
});

describe('A waiting delivery’s memo for its driver changed', () => {
  it('writes the memo alone, trimmed, and takes it off for an empty one, never the order’s note or the “corrected” mark', async () => {
    const d = await memoTenant();
    const todo = await d.sent();
    const { id } = todo.request.record;
    const orderBefore = await d.w.storedOrder(todo.order.record.id);

    const set = savedDeliverySchema.parse((await d.change(id, todo.request.v, ` ${MEMO} `)).json());

    expect(set.record).toEqual({ ...todo.request.record, driverNote: MEMO });
    expect(set.order).toBeNull();
    expect(set.v).not.toBe(todo.request.v);
    expect(await d.w.storedOrder(todo.order.record.id)).toEqual(orderBefore);

    const off = savedDeliverySchema.parse((await d.change(id, set.v, '   ')).json());
    expect(off.record).toEqual(todo.request.record);
    expect(await d.w.requestDoc(id)).toEqual({ v: off.v, record: off.record });
  });

  it('answers the same memo as it stands, over the version read or the one before, writing and entering nothing more; another memo over an old version is a conflict', async () => {
    const logged: ActivityEntry[] = [];
    const d = await memoTenant({ activity: logTo(logged) });
    const todo = await d.sent();
    const { id } = todo.request.record;
    const first = savedDeliverySchema.parse((await d.change(id, todo.request.v, MEMO)).json());

    for (const version of [todo.request.v, first.v]) {
      const again = await d.change(id, version, MEMO);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ v: first.v });
    }
    const other = await d.change(id, todo.request.v, 'Khác');
    expect(other.statusCode).toBe(409);
    expect(
      deliveryDocSchema.parse(other.json<{ current: unknown }>().current).record.driverNote,
    ).toBe(MEMO);
    expect(
      logged.filter((one) => one.action === 'delivery.driverNote' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
  });

  it('keeps its words out of the log, whichever act on the delivery enters its record', async () => {
    const logged: ActivityEntry[] = [];
    const d = await memoTenant({ activity: logTo(logged) });
    const todo = await d.sent({ driverNote: MEMO });
    const { id } = todo.request.record;
    const set = savedDeliverySchema.parse(
      (await d.change(id, todo.request.v, 'Lời nhắn thứ hai')).json(),
    );
    // another act on the delivery, whose entry holds the whole record
    expect(
      (await d.w.office.call.send('POST', deliveryRoutes.cancel(id), { version: set.v }))
        .statusCode,
    ).toBe(200);

    const mine = logged.filter((one) => one.targetId === id);
    expect(mine.map((one) => one.action)).toEqual(['delivery.driverNote', 'delivery.cancel']);
    expect(mine[0].memo).toMatchObject({
      outcome: 'saved',
      before: { number: todo.request.record.number },
      after: { number: todo.request.record.number },
    });
    const text = JSON.stringify(logged);
    expect(text).not.toContain(MEMO);
    expect(text).not.toContain('Lời nhắn');
  });

  it('is a line of the order’s history, with who made it and nothing of its words', async () => {
    let time = Date.UTC(2026, 9, 28, 9, 0, 0);
    const d = await memoTenant({ activity: clientOf(audit), now: () => (time += 1000) });
    const todo = await d.sent();
    await d.change(todo.request.record.id, todo.request.v, MEMO);

    const reply = await d.w.office.call.get(orderRoutes.history(todo.order.record.id));

    const [line] = orderHistoryReplySchema.parse(reply.json()).lines;
    expect(line).toMatchObject({ action: 'delivery.driverNote', by: d.w.office.employee.name });
    expect(reply.body).not.toContain('cổng');
  });

  it('refuses a delivery that no longer waits with it as it is now, even for the memo it holds', async () => {
    const d = await memoTenant();
    const todo = await d.sent({ driverNote: MEMO });
    const { id } = todo.request.record;
    await d.w.office.call.send('POST', deliveryRoutes.cancel(id), { version: todo.request.v });
    const now = await d.w.requestDoc(id);
    for (const [version, memo] of [
      [todo.request.v, 'Khác'],
      [now.v, 'Khác'],
      [now.v, MEMO],
    ] as const) {
      const reply = await d.change(id, version, memo);
      expect(reply.statusCode).toBe(409);
      expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current)).toEqual(now);
    }
  });

  it('is for whoever may send an order, of that company alone, and takes a version and a memo no longer than a note', async () => {
    const d = await memoTenant();
    const todo = await d.sent();
    const { id } = todo.request.record;

    expect((await d.change(id, todo.request.v, MEMO, d.w.viewer.call)).statusCode).toBe(403);
    expect((await d.change(id, todo.request.v, MEMO, d.tung.call)).statusCode).toBe(403);
    expect((await d.change(id, todo.request.v, 'a'.repeat(NOTE_MAX + 1))).statusCode).toBe(400);
    expect((await d.change(id, todo.request.v, undefined)).statusCode).toBe(400);
    const other = await memoTenant();
    expect((await other.change(id, todo.request.v, MEMO)).statusCode).toBe(404);
    expect((await d.w.requestDoc(id)).record).not.toHaveProperty('driverNote');
  });

  it('stays through a correction of the order, which puts its note right', async () => {
    const d = await memoTenant();
    const todo = await d.sent({ driverNote: MEMO });
    const { id } = todo.order.record;
    const { v } = await d.w.read(DAY, id);
    const corrected = await d.w.office.call.send('PUT', orderRoutes.correct(id), {
      version: v,
      lines: [{ productId: d.w.ids.cement, quantity: 2 }],
      note: 'Đơn đã đổi',
    });
    expect(corrected.statusCode).toBe(200);
    expect((await d.w.requestDoc(todo.request.record.id)).record).toMatchObject({
      note: 'Đơn đã đổi',
      driverNote: MEMO,
    });
  });
});
