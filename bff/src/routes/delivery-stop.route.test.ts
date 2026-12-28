import {
  deliveryDocSchema,
  deliveryRoutes,
  orderHistoryReplySchema,
  orderRoutes,
  savedDeliverySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { ordersTenant } from '../../tests/orders';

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
  const order = await w.confirmed(await w.made(), tung);
  const request = await w.requestDoc(order.record.request!.id);
  const pin = (
    version: string,
    point: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.point(request.record.id), { version, point });
  return { w, tung, order, request, pin };
}

describe('A waiting delivery’s address pinned', () => {
  it('writes the point on the delivery’s copy alone, the same point again nothing', async () => {
    const d = await stopTenant();

    const pinned = savedDeliverySchema.parse((await d.pin(d.request.v, POINT)).json());

    expect(pinned.record.customer.extra).toEqual({ ...d.request.record.customer.extra, ...POINT });
    expect((await d.pin(d.request.v, POINT)).json()).toMatchObject({ v: pinned.v });
    expect((await d.pin(pinned.v, { lat: 91, lng: 0 })).statusCode).toBe(400);
    expect((await d.pin(d.request.v, { ...POINT, lat: 11 })).statusCode).toBe(409);
  });

  it('is one line of the order’s history', async () => {
    let time = Date.UTC(2026, 9, 28, 9, 0, 0);
    const d = await stopTenant({ activity: clientOf(audit), now: () => (time += 1000) });
    await d.pin(d.request.v, POINT);

    const reply = await d.w.office.call.get(orderRoutes.history(d.order.record.id));

    const [pinned] = orderHistoryReplySchema.parse(reply.json()).lines;
    expect(pinned).toMatchObject({ action: 'delivery.point', by: d.w.office.employee.name });
  });

  it('is refused to the driver, the delivery’s own too', async () => {
    const d = await stopTenant();

    expect((await d.pin(d.request.v, POINT, d.tung.call)).statusCode).toBe(403);

    expect(await d.w.requestDoc(d.request.record.id)).toEqual(d.request);
  });

  it('refuses a delivery that no longer waits with it as it is now', async () => {
    const d = await stopTenant();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(d.request.record.id), {
      version: d.request.v,
    });
    const now = await d.w.requestDoc(d.request.record.id);

    const reply = await d.pin(now.v, POINT);

    expect(reply.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current)).toEqual(now);
  });
});
