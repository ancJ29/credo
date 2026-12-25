import {
  type ActivityEntry,
  deliveryRoutes,
  newFiledId,
  orderRoutes,
  savedOrderSchema,
  storedStockSchema,
  type OrderDoc,
} from '@credo/shared';
import { OWN_STOCK_QUANTITY, OWN_STOCK_START } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { tenantStorage } from '../records/records';
import { STOCK_LIST } from '../records/stock';
import { change } from '../records/whole';
import { DEMO_OWN_LINE } from '@credo/shared/demo';
import { flowOfLine } from '@credo/shared';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof ordersTenant>>;

/** A confirmed order with its waiting delivery, and the press that takes it back to draft. */
async function confirmedTenant(logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  const sent = await w.confirmed(await w.made());
  const reopen = (doc: { v: string; record: { id: string } }, call = w.office.call) =>
    call.send('POST', orderRoutes.reopen(doc.record.id), { version: doc.v });
  return { w, sent, reopen };
}

/** The order as the day's list holds it, with its version. */
const heldOf = (w: Tenant, id: string) => w.read(DAY, id);

describe('An order taken back to draft', () => {
  it('goes back to a draft with the delivery that waited for it cancelled, nothing of the confirm kept, and one audit entry naming the order', async () => {
    const logged: ActivityEntry[] = [];
    const { w, sent, reopen } = await confirmedTenant(logged);
    const requestId = sent.record.request!.id;

    const reply = await reopen(sent);

    expect(reply.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(reply.json());
    expect(doc.record).toMatchObject({ id: sent.record.id, state: 'draft', request: null });
    for (const kept of ['status', 'confirmedOn', 'dropped', 'corrected']) {
      expect(doc.record, kept).not.toHaveProperty(kept);
    }
    expect(doc.record.lines).toEqual(sent.record.lines);
    expect(doc.v).not.toBe(sent.v);
    expect(await w.storedOrder(sent.record.id)).toEqual(doc.record);
    // the withdrawn delivery comes back with the answer, and is cancelled in its own list
    expect(
      reply.json<{ request: { record: { id: string; state: string } } }>().request,
    ).toMatchObject({ record: { id: requestId, state: 'cancelled' } });
    expect((await w.requestDoc(requestId)).record).toMatchObject({ state: 'cancelled' });
    const entries = logged.filter(({ action }) => action === 'order.reopen');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ targetId: sent.record.id, memo: { outcome: 'saved' } });
  });

  it('goes back too when it was confirmed alone, with no delivery waiting: the answer names none', async () => {
    const { w, reopen } = await confirmedTenant();
    const draft = await w.made();
    const confirmed = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(confirmed.statusCode).toBe(200);
    const held = await heldOf(w, draft.record.id);
    expect(held.record.request ?? null).toBeNull();

    const reply = await reopen(held);

    expect(reply.statusCode).toBe(200);
    const body = reply.json<{ record: { state: string }; request?: unknown }>();
    expect(body.record.state).toBe('draft');
    expect(body.request ?? null).toBeNull();
  });

  it('answers a press again over the version it read as the order stands, a draft, with no second entry and no delivery touched', async () => {
    const logged: ActivityEntry[] = [];
    const { w, sent, reopen } = await confirmedTenant(logged);
    const first = await reopen(sent);
    expect(first.statusCode).toBe(200);
    const stored = await w.storedOrder(sent.record.id);
    const entered = logged.filter(({ action }) => action === 'order.reopen').length;

    const again = await reopen(sent);

    expect(again.statusCode).toBe(200);
    expect(savedOrderSchema.parse(again.json()).record).toEqual(stored);
    expect(await w.storedOrder(sent.record.id)).toEqual(stored);
    expect(logged.filter(({ action }) => action === 'order.reopen')).toHaveLength(entered);
  });

  it('answers 409 with the order as it is now to a version that moved while it stands confirmed, and moves nothing', async () => {
    const { w, sent, reopen } = await confirmedTenant();

    const stale = await reopen({ ...sent, v: newVersion() });

    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: OrderDoc }>().current.record).toEqual(
      await w.storedOrder(sent.record.id),
    );
    expect(await w.storedOrder(sent.record.id)).toMatchObject({ state: 'confirmed' });
    expect((await w.requestDoc(sent.record.request!.id)).record.state).toBe('waiting');
  });

  it('answers 409 and moves nothing once goods are out, a part is delivered or goods are asked back', async () => {
    const cases: [string, (lines: OrderDoc['record']['lines']) => object][] = [
      ['goods out', () => ({ goods: 'out' })],
      ['returning', () => ({ returning: true })],
      [
        'a part delivered',
        (lines) => ({
          delivered: [
            {
              id: newFiledId('deliveries', DAY, newId()),
              number: 'GH-261028-009',
              day: DAY,
              lines: lines.slice(0, 1),
            },
          ],
        }),
      ],
    ];
    for (const [name, patch] of cases) {
      const { w, sent, reopen } = await confirmedTenant();
      await w.alterOrder(sent.record.id, patch(sent.record.lines));

      const reply = await reopen(await heldOf(w, sent.record.id));

      expect(reply.statusCode, name).toBe(409);
      expect(await w.storedOrder(sent.record.id), name).toMatchObject({ state: 'confirmed' });
      expect((await w.requestDoc(sent.record.request!.id)).record.state, name).toBe('waiting');
    }
  });

  it('answers 409 to an order that is fulfilled or cancelled, at its own version or an old one, and moves nothing', async () => {
    const { w, sent, reopen } = await confirmedTenant();
    await w.alterOrder(sent.record.id, { state: 'fulfilled' });
    const cancelled = await w.cancelled(await w.made());

    const replies = await Promise.all([
      heldOf(w, sent.record.id).then(reopen),
      reopen({ ...sent, v: newVersion() }),
      heldOf(w, cancelled.record.id).then(reopen),
      reopen({ ...cancelled, v: newVersion() }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([409, 409, 409, 409]);
    expect(await w.storedOrder(sent.record.id)).toMatchObject({ state: 'fulfilled' });
    expect(await w.storedOrder(cancelled.record.id)).toMatchObject({ state: 'cancelled' });
  });

  it('is for whoever may edit orders: 401 unsigned, 403 to a person who may only see them and to one with no right, 404 to an order that is not there, 400 to a body with no version', async () => {
    const { w, sent } = await confirmedTenant();
    const url = orderRoutes.reopen(sent.record.id);
    const body = { version: sent.v };

    const unsigned = await w.t.app.inject({ method: 'POST', url, payload: body });
    const refused = await Promise.all(
      [w.viewer, w.someone].map((one) => one.call.send('POST', url, body)),
    );
    const unknown = await w.office.call.send(
      'POST',
      orderRoutes.reopen(newFiledId('orders', DAY, newId())),
      body,
    );
    const bad = await Promise.all([
      w.office.call.send('POST', url, {}),
      w.office.call.send('POST', url, { ...body, extra: true }),
    ]);

    expect(unsigned.statusCode).toBe(401);
    expect(refused.map((reply) => reply.statusCode)).toEqual([403, 403]);
    expect(unknown.statusCode).toBe(404);
    expect(bad.map((reply) => reply.statusCode)).toEqual([400, 400]);
    expect(await w.storedOrder(sent.record.id)).toMatchObject({ state: 'confirmed' });
  });

  it('frees the goods a company set aside at the confirm: the figures go back to what they were, and the cancelled delivery is no longer asked for', async () => {
    const w = await ordersTenant(cs);
    await putPart(w.t.client, w.t.id, 'flow', flowOfLine(DEMO_OWN_LINE));
    const asking = { storage: tenantStorage(w.t.client, w.t.id), log: { info: () => undefined } };
    await change(asking, STOCK_LIST, () => ({
      put: [
        { id: w.ids.cement, hand: OWN_STOCK_START.hand * 1000, held: OWN_STOCK_START.held * 1000 },
      ],
      answer: null,
    }));
    const figures = async () => {
      const held = await w.t.client.getRecord(w.t.keys.stock);
      const record = storedStockSchema
        .parse(held!.data)
        .records.find(({ record }) => record.id === w.ids.cement)!.record;
      return [record.hand / 1000, record.held / 1000];
    };
    const sent = await w.confirmed(
      await w.made({ lines: [{ productId: w.ids.cement, quantity: OWN_STOCK_QUANTITY }] }),
    );
    expect(await figures()).toEqual([OWN_STOCK_START.hand, OWN_STOCK_QUANTITY]);

    const reply = await w.office.call.send('POST', orderRoutes.reopen(sent.record.id), {
      version: (await heldOf(w, sent.record.id)).v,
    });

    expect(reply.statusCode).toBe(200);
    expect(await figures()).toEqual([OWN_STOCK_START.hand, 0]);
    expect(await w.storedOrder(sent.record.id)).toMatchObject({ state: 'draft' });
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('goods');
    // the delivery that waited cannot be given a day any more
    const day = await w.office.call.send('POST', deliveryRoutes.cancel(sent.record.request!.id), {
      version: (await w.requestDoc(sent.record.request!.id)).v,
    });
    expect(day.statusCode).toBe(409);
  });
});
