import {
  type ActivityEntry,
  deliveryDocSchema,
  deliveryRoutes,
  orderHistoryReplySchema,
  orderRoutes,
  savedDeliverySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { logTo, ordersTenant } from '../../tests/orders';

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

const POINT = { lat: 10.8657, lng: 106.6372 };

/** A tenant whose office gives an order to a driver, beside another driver. */
async function stopTenant(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-N', { department: { 'deliveries.canDeliver': true } });
  const other = await w.t.staff('DRV-M', { department: { 'deliveries.canDeliver': true } });
  const order = await w.confirmed(await w.made(), tung);
  const request = await w.requestDoc(order.record.request!.id);
  const first = (
    version: string,
    value: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.first(request.record.id), { version, first: value });
  const pin = (
    version: string,
    point: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.point(request.record.id), { version, point });
  return { w, tung, other, order, request, first, pin };
}

describe('A waiting delivery marked "Giao trước"', () => {
  it('is marked and unmarked by its own driver and by the office, the delivery alone written', async () => {
    const d = await stopTenant();
    const orderBefore = await d.w.storedOrder(d.order.record.id);

    const marked = savedDeliverySchema.parse(
      (await d.first(d.request.v, true, d.tung.call)).json(),
    );

    // the driver is sent the delivery without its prices; the office reads it whole
    expect(marked.record.first).toBe(true);
    expect((await d.w.requestDoc(d.request.record.id)).record).toEqual({
      ...d.request.record,
      first: true,
    });
    expect(marked.order).toBeNull();
    expect(await d.w.storedOrder(d.order.record.id)).toEqual(orderBefore);
    const off = savedDeliverySchema.parse((await d.first(marked.v, false)).json());
    expect(off.record).toEqual(d.request.record);
  });

  it('refuses another driver, and a person with neither right, writing nothing', async () => {
    const d = await stopTenant();

    for (const call of [d.other.call, d.w.viewer.call]) {
      expect((await d.first(d.request.v, true, call)).statusCode).toBe(403);
    }

    expect(await d.w.requestDoc(d.request.record.id)).toEqual(d.request);
  });

  it('answers the same mark as it stands, writing and entering nothing more, and a change over an old version is a conflict', async () => {
    const logged: ActivityEntry[] = [];
    const d = await stopTenant({ activity: logTo(logged) });
    const marked = savedDeliverySchema.parse((await d.first(d.request.v, true)).json());

    for (const version of [d.request.v, marked.v]) {
      expect((await d.first(version, true)).json()).toMatchObject({ v: marked.v });
    }
    expect((await d.first(d.request.v, false)).statusCode).toBe(409);
    expect((await d.first(marked.v, 'yes')).statusCode).toBe(400);

    expect(
      logged.filter((one) => one.action === 'delivery.first' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
  });

  it('is one line of the order’s history, and so is its pin', async () => {
    let time = Date.UTC(2026, 9, 28, 9, 0, 0);
    const d = await stopTenant({ activity: clientOf(audit), now: () => (time += 1000) });
    const marked = savedDeliverySchema.parse(
      (await d.first(d.request.v, true, d.tung.call)).json(),
    );
    await d.pin(marked.v, POINT);

    const reply = await d.w.office.call.get(orderRoutes.history(d.order.record.id));

    const [pinned, first] = orderHistoryReplySchema.parse(reply.json()).lines;
    expect(pinned).toMatchObject({ action: 'delivery.point', by: d.w.office.employee.name });
    expect(first).toMatchObject({ action: 'delivery.first' });
  });
});

describe('A waiting delivery’s address pinned', () => {
  it('writes the point on the delivery’s copy alone, the same point again nothing', async () => {
    const d = await stopTenant();

    const pinned = savedDeliverySchema.parse((await d.pin(d.request.v, POINT)).json());

    expect(pinned.record.customer.extra).toEqual({ ...d.request.record.customer.extra, ...POINT });
    expect((await d.pin(d.request.v, POINT)).json()).toMatchObject({ v: pinned.v });
    expect((await d.pin(pinned.v, { lat: 91, lng: 0 })).statusCode).toBe(400);
    expect((await d.pin(d.request.v, { ...POINT, lat: 11 })).statusCode).toBe(409);
  });

  it('is refused to the driver, the delivery’s own too', async () => {
    const d = await stopTenant();

    expect((await d.pin(d.request.v, POINT, d.tung.call)).statusCode).toBe(403);

    expect(await d.w.requestDoc(d.request.record.id)).toEqual(d.request);
  });

  it('refuses, as the mark does, a delivery that no longer waits with it as it is now', async () => {
    const d = await stopTenant();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(d.request.record.id), {
      version: d.request.v,
    });
    const now = await d.w.requestDoc(d.request.record.id);

    for (const reply of [await d.pin(now.v, POINT), await d.first(now.v, true)]) {
      expect(reply.statusCode).toBe(409);
      expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current)).toEqual(now);
    }
  });
});
