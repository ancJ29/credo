import {
  type CustomField,
  copyRoute,
  dayCopy,
  deliveryRoutes,
  ROUTES,
  savedDeliverySchema,
} from '@credo/shared';
import { DEMO_OWN_LINE } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const field = (key: string, onNote: boolean): CustomField => ({
  key,
  label: { vi: key, en: key },
  kind: 'text',
  options: [],
  inList: false,
  ...(onNote ? { onNote: true as const } : {}),
});
const SECRET = 'gia-rieng-991';
const VALUES = { channel: 'Zalo', memo: SECRET };

async function tenant() {
  const w = await ordersTenant(cs);
  await w.t.rootCall.send('PUT', ROUTES.orderFields, {
    setup: { customFields: [field('channel', true), field('memo', false)] },
    version: '',
  });
  const driver = await w.t.staff('DRV-W', { department: { 'deliveries.canDeliver': true } });
  const given = async () => {
    const order = await w.confirmed(await w.made({ extra: VALUES }), driver);
    return { order, note: await w.requestDoc(order.record.request!.id, driver.call) };
  };
  return { w, driver, given };
}

/** The day's orders as one person is sent them, whole. */
const copyFor = async (
  call: { get: (url: string) => Promise<{ json: <T>() => T }> },
  held?: string,
) =>
  (
    await call.get(
      `${copyRoute(dayCopy('orders', DAY))}${held === undefined ? '' : `?version=${held}`}`,
    )
  ).json<{ changed: boolean; version: string; data?: { records: { record: object }[] } }>();

describe('An order’s own values, for somebody with no right to orders', () => {
  it('are left out of the day’s copy and the copies call, told by a version of its own', async () => {
    const d = await tenant();
    await d.given();
    const mine = await copyFor(d.driver.call);
    const full = await copyFor(d.w.office.call);
    expect(JSON.stringify(mine)).not.toContain(SECRET);
    expect(JSON.stringify(mine)).not.toContain('"channel":"Zalo"');
    // the list itself is kept from a person with no right to orders
    expect(mine.data).toEqual({ records: [] });
    expect(JSON.stringify(full)).toContain(SECRET);
    expect(mine.version).toMatch(/\.f\.w$/);
    expect(full.version).not.toMatch(/\.f/);
    // held as its own it reads "no change", and the full version held brings it whole
    expect((await copyFor(d.driver.call, mine.version)).changed).toBe(false);
    expect((await copyFor(d.driver.call, full.version)).changed).toBe(true);

    const moved = await d.driver.call.send('POST', '/api/copies', {
      held: { [dayCopy('orders', DAY)]: '' },
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.body).not.toContain(SECRET);
  });

  it('are left out of the replies of deliver, status and fail, whose note holds the ticked value alone', async () => {
    const d = await tenant();
    await putPart(d.w.t.client, d.w.t.id, 'line', DEMO_OWN_LINE);
    const first = await d.given();
    expect(first.note.record.order.extra).toEqual({ channel: 'Zalo' });
    const status = await d.driver.call.send('POST', deliveryRoutes.status(first.note.record.id), {
      version: first.note.v,
      status: 'left',
    });
    expect(status.statusCode).toBe(200);
    expect(savedDeliverySchema.parse(status.json()).order).toBeNull();
    expect(status.body).not.toContain(SECRET);

    const second = await d.given();
    const delivered = await deliverWithPhoto(d.driver.call, second.note.record.id, second.note.v);
    expect(delivered.statusCode).toBe(200);
    const report = (delivered as unknown as { json: () => unknown }).json();
    expect(report).toHaveProperty('order', null);
    expect(JSON.stringify(report)).not.toContain(SECRET);

    const third = await d.given();
    const failed = await d.driver.call.send('POST', deliveryRoutes.fail(third.note.record.id), {
      version: third.note.v,
      reason: 'closed',
    });
    expect(failed.statusCode).toBe(200);
    expect(savedDeliverySchema.parse(failed.json()).order).toBeNull();
    expect(failed.body).not.toContain(SECRET);
  });

  it('are not in the answer to a cancel of its note, which holds no order for who may not see orders', async () => {
    const d = await tenant();
    const canceller = await d.w.t.staff('DRV-X', {
      department: { 'deliveries.canView': true, 'deliveries.canDelete': true },
    });
    const one = await d.given();
    const gone = await canceller.call.send('POST', deliveryRoutes.cancel(one.note.record.id), {
      version: one.note.v,
    });
    expect(gone.statusCode).toBe(200);
    expect(savedDeliverySchema.parse(gone.json()).order).toBeNull();
    expect(gone.body).not.toContain(SECRET);
  });
});

describe('A delivery act by somebody who may see orders', () => {
  it('answers the order it wrote', async () => {
    const d = await tenant();
    const { note } = await d.given();
    const gone = await d.w.office.call.send('POST', deliveryRoutes.cancel(note.record.id), {
      version: note.v,
    });
    expect(savedDeliverySchema.parse(gone.json()).order).not.toBeNull();
  });
});
