import {
  addDays,
  DAY_MS,
  deliveryRoutes,
  newFiledId,
  orderRoutes,
  savedOrderSchema,
  WRONG_DATE,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The server’s own date, which a delivery’s id is held against, moved by the test where it needs. */
async function started() {
  const date = { now: Date.UTC(2026, 9, 28, 9, 0, 0) };
  const w = await ordersTenant(cs, { today: () => date.now });
  const idOn = (day: string) => newFiledId('deliveries', day, newId());
  const confirm = async (draft: Awaited<ReturnType<typeof w.made>>, over: object = {}) =>
    await w.give(draft, over, w.office.call, w.driverOne);
  /** The requests numbered, as the days' lists keep the count: each day's own, summed. */
  const requests = async () => {
    let sum = 0;
    for (const day of ['2026-10-26', '2026-10-27', DAY, '2026-10-29', '2026-10-30']) {
      sum += (await w.deliveriesOn(day)).numbering?.deliveries ?? 0;
    }
    return sum;
  };
  return { w, date, idOn, confirm, requests };
}

describe('A delivery’s id says the day it was made, the page makes it at the press, and the server holds it against its own date', () => {
  it('takes a day one off the server’s own either way, and refuses two with the words for it, writing nothing and drawing no number', async () => {
    const { w, idOn, confirm, requests } = await started();

    for (const [day, status] of [
      ['2026-10-27', 200],
      [DAY, 200],
      ['2026-10-29', 200],
      ['2026-10-26', 400],
      ['2026-10-30', 400],
      ['2025-10-28', 400],
    ] as const) {
      const reply = await confirm(await w.made(), { id: idOn(day) });
      expect([day, reply.statusCode]).toEqual([day, status]);
      if (status === 400) expect(reply.json()).toMatchObject({ details: WRONG_DATE });
    }

    expect(await requests()).toBe(3);
    for (const [day, held] of [
      ['2026-10-27', 1],
      [DAY, 1],
      ['2026-10-29', 1],
      ['2026-10-26', 0],
      ['2026-10-30', 0],
    ] as const) {
      expect((await w.deliveriesOn(day)).records, day).toHaveLength(held);
    }
    // the refused orders stay drafts, none confirmed to a delivery that was never made
    expect(
      (await w.ordersOn(DAY)).records.filter(({ record }) => record.request === null),
    ).toHaveLength(3);
  });

  it('finds the delivery of its first day when the same press is made again after midnight, even days after, and writes and draws nothing more', async () => {
    const { w, date, idOn, requests } = await started();
    const draft = await w.made();
    const id = idOn(DAY);
    const confirmed = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
    );
    const body = w.sendBody({ v: confirmed.v, record: draft.record }, w.driverOne, { id });
    const press = () => w.office.call.send('POST', orderRoutes.send(draft.record.id), body);

    const first = await press();
    date.now += DAY_MS;
    const second = await press();
    date.now += 5 * DAY_MS;
    const third = await press();

    expect([first, second, third].map((reply) => reply.statusCode)).toEqual([200, 200, 200]);
    const kept = savedOrderSchema.parse(third.json());
    expect(kept.request?.record.id).toBe(id);
    expect((await w.deliveriesOn(DAY)).records).toHaveLength(1);
    expect(await requests()).toBe(1);
  });

  it('judges the date after that search: an id refused while the date is wrong is taken once the server’s date is its own day', async () => {
    const { w, date, idOn, confirm } = await started();
    const draft = await w.made();
    const late = idOn('2026-10-20');

    expect((await confirm(draft, { id: late })).statusCode).toBe(400);
    date.now = Date.parse('2026-10-20T09:00:00Z');
    expect((await confirm(draft, { id: late })).statusCode).toBe(200);
  });

  it('refuses a send with no id, an order’s id, a ulid alone and a malformed one, writing nothing', async () => {
    const { w } = await started();
    const draft = await w.made();
    const confirmed = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
    );
    const { id: _own, ...none } = w.sendBody({ v: confirmed.v, record: draft.record });
    const sent = (id: unknown) =>
      w.office.call.send('POST', orderRoutes.send(draft.record.id), { ...none, id });

    const replies = await Promise.all([
      w.office.call.send('POST', orderRoutes.send(draft.record.id), none),
      sent(newFiledId('orders', DAY, newId())),
      sent(newId()),
      sent('not-an-id'),
      sent(null),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400, 400]);
    expect((await w.deliveriesOn(DAY)).records).toEqual([]);
    const taken = w.sendBody({ v: confirmed.v, record: draft.record });
    expect(
      (await w.office.call.send('POST', orderRoutes.send(draft.record.id), taken)).statusCode,
    ).toBe(200);
  });

  it('refuses an id its list already holds for another delivery: a 409 carrying the order as it stands, which the page reads, and the order is left as it was, confirmed', async () => {
    const { w, idOn, confirm } = await started();
    const first = await w.made();
    const id = idOn(DAY);
    const kept = await confirm(first, { id });
    expect(kept.statusCode).toBe(200);
    const second = await w.made();

    const taken = await confirm(second, { id });

    expect(taken.statusCode).toBe(409);
    expect(
      taken.json<{ current: { record: { id: string; state: string }; v: string } }>().current,
    ).toMatchObject({ record: { id: second.record.id, state: 'confirmed' } });
    expect((await w.read(DAY, second.record.id)).record.state).toBe('confirmed');
    expect((await w.deliveriesOn(DAY)).records).toHaveLength(1);
  });

  it('files the delivery under the day its id says, not the day it is for, and finds it by its id alone', async () => {
    const { w, idOn, confirm } = await started();
    const id = idOn('2026-10-29');
    const sent = await confirm(await w.made(), { id, day: '2026-11-15' });

    expect(sent.statusCode).toBe(200);
    expect((await w.deliveriesOn('2026-10-29')).records.map(({ record }) => record.day)).toEqual([
      '2026-11-15',
    ]);
    expect((await w.deliveriesOn('2026-11-15')).records).toEqual([]);
    expect((await w.requestDoc(id)).record.day).toBe('2026-11-15');
    const cancelled = await w.office.call.send('POST', deliveryRoutes.cancel(id), {
      version: (await w.requestDoc(id)).v,
    });
    expect(cancelled.statusCode).toBe(200);
  });
});

describe('How far a delivery day may be', () => {
  it('is never before the order’s day, at most 60 days after the day the delivery is made and 29 before, the edges in', async () => {
    const { w, date, idOn } = await started();
    /** An order made on a day (the server’s date moved to it), confirmed today for a delivery day. */
    const confirmedFor = async (orderDay: string, day: string) => {
      date.now = Date.parse(`${orderDay}T09:00:00Z`);
      const draft = await w.made({ day: orderDay });
      date.now = Date.parse(`${DAY}T09:00:00Z`);
      const reply = await w.give(draft, { id: idOn(DAY), day }, w.office.call, w.driverOne);
      return [day, reply.statusCode];
    };
    const old = addDays(DAY, -40);

    expect(await confirmedFor(old, addDays(DAY, -30))).toEqual([addDays(DAY, -30), 400]);
    expect(await confirmedFor(old, addDays(DAY, -29))).toEqual([addDays(DAY, -29), 200]);
    expect(await confirmedFor(DAY, addDays(DAY, 61))).toEqual([addDays(DAY, 61), 400]);
    expect(await confirmedFor(DAY, addDays(DAY, 60))).toEqual([addDays(DAY, 60), 200]);
    // never before the order’s own day, though the 29 days would allow it
    expect(await confirmedFor(addDays(DAY, 1), DAY)).toEqual([DAY, 400]);
    expect(await confirmedFor(addDays(DAY, 1), addDays(DAY, 1))).toEqual([addDays(DAY, 1), 200]);
  });
});
