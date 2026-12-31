import {
  type CustomField,
  listFieldsDataSchema,
  listSetupDocSchema,
  orderRoutes,
  ROUTES,
  copyRoute,
  savedOrderSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';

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
const FIELDS = [field('channel', true), field('memo', false), field('window', true)];
const VALUES = { channel: 'Zalo', memo: 'nội bộ', window: 'sáng' };

/** A tenant whose orders have `fields`, and the calls of the values. */
async function fieldsTenant(fields: CustomField[] = FIELDS) {
  const w = await ordersTenant(cs);
  if (fields.length > 0) {
    const saved = await w.t.rootCall.send('PUT', ROUTES.orderFields, {
      setup: { customFields: fields },
      version: '',
    });
    expect(saved.statusCode).toBe(200);
  }
  const change = (
    id: string,
    version: string,
    extra: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', orderRoutes.fields(id), { version, extra });
  return { w, change };
}

describe('An order’s own fields, set by the company', () => {
  it('are saved by the root over their version and sent in the list-fields copy with their tick', async () => {
    const d = await fieldsTenant();
    const doc = listSetupDocSchema.parse(
      (await d.w.t.rootCall.get(ROUTES.orderFields)).json<object>(),
    );
    expect(doc.setup.customFields).toEqual(FIELDS);
    expect((await d.w.office.call.get(ROUTES.orderFields)).statusCode).toBe(403);
    const stale = await d.w.t.rootCall.send('PUT', ROUTES.orderFields, {
      setup: { customFields: [] },
      version: '',
    });
    expect(stale.statusCode).toBe(409);
    const copy = (await d.w.office.call.get(copyRoute('list-fields'))).json<{ data: unknown }>();
    expect(listFieldsDataSchema.parse(copy.data).orders).toEqual(FIELDS);
  });

  it('gives the delivery note the ticked values alone, a part given its own, and no key with no such value', async () => {
    const d = await fieldsTenant();
    const todo = await d.w.confirmed(await d.w.made({ extra: VALUES }));
    const note = await d.w.requestDoc(todo.record.request!.id);
    expect(note.record.order.extra).toEqual({ channel: 'Zalo', window: 'sáng' });

    const part = await d.w.confirmed(await d.w.made({ extra: VALUES }), d.w.driverOne, {
      lines: [{ productId: d.w.ids.cement, quantity: 1 }],
    });
    expect((await d.w.requestDoc(part.record.request!.id)).record.order.extra).toEqual({
      channel: 'Zalo',
      window: 'sáng',
    });

    const unticked = await d.w.confirmed(await d.w.made({ extra: { memo: 'x' } }));
    expect((await d.w.requestDoc(unticked.record.request!.id)).record.order).not.toHaveProperty(
      'extra',
    );
  });

  it('for a company with no field, the list-fields copy, the order and the note are byte for byte as before', async () => {
    const d = await fieldsTenant([]);
    const copy = (await d.w.office.call.get(copyRoute('list-fields'))).json<{ data: object }>();
    expect(JSON.stringify(copy.data)).toBe('{"customers":[],"products":[]}');
    const todo = await d.w.confirmed(await d.w.made());
    const stored = await d.w.storedOrder(todo.record.id);
    expect(JSON.stringify(stored.extra)).toBe('{}');
    const note = await d.w.requestDoc(todo.record.request!.id);
    expect(Object.keys(note.record.order).sort()).toEqual(['day', 'id', 'number']);
    expect(JSON.stringify(note.record.extra)).toBe('{}');
  });
});

describe('An order’s own values changed on its page', () => {
  it('writes them on a draft alone, and nothing for the values it holds', async () => {
    const d = await fieldsTenant();
    const draft = await d.w.made();
    const set = savedOrderSchema.parse(
      (await d.change(draft.record.id, draft.v, VALUES)).json<object>(),
    );
    expect(set.record).toEqual({ ...draft.record, extra: VALUES });
    expect(set.request).toBeNull();
    // the same values, over a version since moved: answered as it stands
    const again = savedOrderSchema.parse(
      (await d.change(draft.record.id, draft.v, VALUES)).json<object>(),
    );
    expect(again.v).toBe(set.v);
    expect((await d.change(draft.record.id, draft.v, {})).statusCode).toBe(409);
  });

  it('writes nothing, the waiting note included, for the values the order holds already', async () => {
    const d = await fieldsTenant();
    const todo = await d.w.confirmed(await d.w.made({ extra: VALUES }));

    const again = savedOrderSchema.parse(
      (await d.change(todo.record.id, todo.v, VALUES)).json<object>(),
    );

    expect(again.v).toBe(todo.v);
    expect(again.request).toBeNull();
  });

  it('writes the ticked ones again on a waiting note, drops the key when none is left, and moves nothing else', async () => {
    const d = await fieldsTenant();
    const todo = await d.w.confirmed(await d.w.made());
    const before = await d.w.requestDoc(todo.record.request!.id);
    expect(before.record.order).not.toHaveProperty('extra');

    const set = savedOrderSchema.parse(
      (await d.change(todo.record.id, todo.v, VALUES)).json<object>(),
    );
    expect(set.record).toEqual({ ...todo.record, extra: VALUES });
    expect(set.request?.record).toEqual({
      ...before.record,
      order: { ...before.record.order, extra: { channel: 'Zalo', window: 'sáng' } },
    });

    const unticked = savedOrderSchema.parse(
      (await d.change(todo.record.id, set.v, { ...VALUES, memo: 'other' })).json<object>(),
    );
    expect(unticked.request).toBeNull();
    expect((await d.w.requestDoc(before.record.id)).v).toBe(set.request!.v);

    const none = savedOrderSchema.parse(
      (await d.change(todo.record.id, unticked.v, {})).json<object>(),
    );
    expect(none.request?.record).toEqual(before.record);
  });

  it('leaves a delivered note with what it holds, and refuses a cancelled order', async () => {
    const d = await fieldsTenant();
    const todo = await d.w.confirmed(await d.w.made({ extra: VALUES }));
    const note = await d.w.requestDoc(todo.record.request!.id);
    const driver = await d.w.t.staff('DRV-F', { department: { 'deliveries.canDeliver': true } });
    const given = await d.w.confirmed(await d.w.made({ extra: VALUES }), driver);
    const delivered = await d.w.requestDoc(given.record.request!.id);
    expect((await deliverWithPhoto(driver.call, delivered.record.id, delivered.v)).statusCode).toBe(
      200,
    );
    const stored = await d.w.read(DAY, given.record.id);
    const changed = savedOrderSchema.parse(
      (await d.change(given.record.id, stored.v, { channel: 'Phone' })).json<object>(),
    );
    expect(changed.request).toBeNull();
    expect((await d.w.requestDoc(delivered.record.id)).record.order.extra).toEqual(
      note.record.order.extra,
    );

    const gone = await d.w.cancelled(todo);
    expect((await d.change(todo.record.id, gone.v, {})).statusCode).toBe(409);
  });

  it('refuses who may not edit orders, and values too long', async () => {
    const d = await fieldsTenant();
    const draft = await d.w.made();
    expect((await d.change(draft.record.id, draft.v, VALUES, d.w.viewer.call)).statusCode).toBe(
      403,
    );
    expect((await d.change(draft.record.id, draft.v, { memo: 'a'.repeat(9000) })).statusCode).toBe(
      400,
    );
  });
});
