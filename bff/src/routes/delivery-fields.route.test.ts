import {
  type CustomField,
  deliveryRoutes,
  listFieldsDataSchema,
  orderHistoryReplySchema,
  orderRoutes,
  copyRoute,
  ROUTES,
  savedDeliverySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { deliverWithPhoto, ordersTenant } from '../../tests/orders';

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

const CRATES: CustomField = {
  key: 'crates',
  label: { vi: 'Số thùng', en: 'Crates' },
  kind: 'number',
  options: [],
  inList: false,
};

async function tenant() {
  const w = await ordersTenant(cs, { activity: clientOf(audit) });
  const saved = await w.t.rootCall.send('PUT', ROUTES.deliveryFields, {
    setup: { customFields: [CRATES] },
    version: '',
  });
  expect(saved.statusCode).toBe(200);
  const driver = await w.t.staff('DRV-D', { department: { 'deliveries.canDeliver': true } });
  const given = async (over: object = {}) => {
    const order = await w.confirmed(await w.made(), driver, over);
    return { order, note: await w.requestDoc(order.record.request!.id) };
  };
  const change = (
    id: string,
    version: string,
    extra: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.fields(id), { version, extra });
  return { w, driver, given, change };
}

describe('A delivery note’s own values', () => {
  it('are in the list-fields copy, written at the give, and none without them', async () => {
    const d = await tenant();
    const copy = (await d.driver.call.get(copyRoute('list-fields'))).json<{ data: unknown }>();
    expect(listFieldsDataSchema.parse(copy.data).deliveries).toEqual([CRATES]);
    expect((await d.given({ extra: { crates: 4 } })).note.record.extra).toEqual({ crates: 4 });
    expect((await d.given()).note.record.extra).toEqual({});
  });

  it('are changed by the office over the version read, enter the histories, and are no write when held', async () => {
    const d = await tenant();
    const { order, note } = await d.given();
    const set = savedDeliverySchema.parse(
      (await d.change(note.record.id, note.v, { crates: 4 })).json<object>(),
    );
    expect(set.record).toEqual({ ...note.record, extra: { crates: 4 } });
    expect(set.order).toBeNull();
    const again = savedDeliverySchema.parse(
      (await d.change(note.record.id, note.v, { crates: 4 })).json<object>(),
    );
    expect(again.v).toBe(set.v);
    expect((await d.change(note.record.id, note.v, {})).statusCode).toBe(409);

    const history = orderHistoryReplySchema.parse(
      (await d.w.office.call.get(orderRoutes.history(order.record.id))).json<object>(),
    );
    expect(history.lines.map((line) => line.action)).toContain('delivery.fields');
  });

  it('are changed on a delivered note, not on a cancelled one, and by nobody without the right', async () => {
    const d = await tenant();
    const one = await d.given();
    expect((await d.change(one.note.record.id, one.note.v, {}, d.driver.call)).statusCode).toBe(
      403,
    );
    expect((await deliverWithPhoto(d.driver.call, one.note.record.id, one.note.v)).statusCode).toBe(
      200,
    );
    const delivered = await d.w.requestDoc(one.note.record.id);
    expect((await d.change(delivered.record.id, delivered.v, { crates: 2 })).statusCode).toBe(200);

    const two = await d.given();
    const gone = await d.w.office.call.send('POST', deliveryRoutes.cancel(two.note.record.id), {
      version: two.note.v,
    });
    const cancelled = savedDeliverySchema.parse(gone.json<object>());
    expect((await d.change(two.note.record.id, cancelled.v, { crates: 1 })).statusCode).toBe(409);
  });
});
