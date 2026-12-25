import {
  addDays,
  closeRequestFor,
  DAY_CLOSED,
  deliveryRoutes,
  driverDay,
  gapOf,
  MADE_DAYS,
  madeOn,
  newFiledId,
  orderRoutes,
  RECONCILE_OFF,
  reconciliationRoutes,
  reconciliationSchema,
  ROUTES,
  savedProductSchema,
  startingConfig,
  type StoredDeliveries,
  TOTAL_MAX,
  WRITES_PER_CALL,
  withheldFrom,
} from '@credo/shared';
import { CStorageError, type CStorageClient } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { newId, newVersion } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { putPart } from '../../tests/settings';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { DEMO_PREPARED_LINE } from '@credo/shared/demo';
import { flowOfLine } from '@credo/shared';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A client that fails or moves the write of a chosen key, while its plan names it. */
function flaky() {
  const plan: {
    on?: (key: string) => 'throw' | 'moved' | 'lost' | null;
    /** Runs before a list's version is asked, once the plan sets it, e.g. to take the record away. */
    beforeTags?: (names: string[]) => Promise<void>;
    /** Runs before a write of the key. */
    beforePut?: (key: string) => Promise<void>;
    /** Runs after a write of the key has landed, before its answer is given. */
    afterPut?: (key: string) => Promise<void>;
  } = {};
  /** Another act lands, once, at the exact moment of the first write of a key: before it (the write then
   * meets a list that moved) or right after it. */
  const at = (when: 'before' | 'after', key: string, act: () => Promise<unknown>) => {
    let done = false;
    const run = async (written: string) => {
      if (done || written !== key) return;
      done = true;
      await act();
    };
    if (when === 'before') plan.beforePut = run;
    else plan.afterPut = run;
  };
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async tags(names) {
      await plan.beforeTags?.(names);
      return await client.tags(names);
    },
    async putRecord(key, data, ifTag) {
      await plan.beforePut?.(key);
      const what = plan.on?.(key) ?? null;
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      const saved = await client.putRecord(key, data, ifTag);
      if (saved !== 'moved') await plan.afterPut?.(key);
      // the write landed and its answer was lost
      if (what === 'lost') throw new CStorageError(503, 'answer lost');
      return saved;
    },
    async putRecords(writes) {
      for (const { key } of writes) await plan.beforePut?.(key);
      const what = writes.map(({ key }) => plan.on?.(key) ?? null).find(Boolean) ?? null;
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      const saved = await client.putRecords(writes);
      if (saved !== 'moved') for (const { key } of writes) await plan.afterPut?.(key);
      // the write landed and its answer was lost
      if (what === 'lost') throw new CStorageError(503, 'answer lost');
      return saved;
    },
  });
  return { plan, wrap, at };
}

/** A tenant with its office, a viewer, two drivers who sign in, and the calls a day's end makes. */
async function dayEnd(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const nam = await w.t.staff('DRV-T', { department: { 'deliveries.canDeliver': true } });
  const sentTo = async (driver = tung, over: object = {}, send: object = {}) => {
    const sent = await w.confirmed(await w.made(over), driver, send);
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    return { order: sent, request };
  };
  const deliver = async (driver = tung, over: object = {}) => {
    const todo = await sentTo(driver, over);
    const reply = await deliverWithPhoto(driver.call, todo.request.record.id, todo.request.v);
    expect(reply.statusCode).toBe(200);
    return todo;
  };
  /** The requests for the day as the office reads them, from whichever list each was made in. */
  const requests = async () => (await w.dueOn(DAY)).map(({ record }) => record);
  /** The close a page makes of a driver's day as it now is. */
  const asked = async (driver: typeof tung, handedIn = 0) => {
    const day = driverDay(await requests(), driver.employee.id);
    // the page draws a cash box only for a day with money to collect
    return closeRequestFor(day, day.collects ? handedIn : undefined);
  };
  const close = (
    driver: typeof tung,
    body: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
    day = DAY,
  ) => call.send('POST', reconciliationRoutes.close(day, driver.employee.id), body);
  const closed = async (driver = tung, handedIn = 0) => {
    const reply = await close(driver, await asked(driver, handedIn));
    expect(reply.statusCode).toBe(200);
    return reconciliationSchema.parse(reply.json());
  };
  const listed = async (call: { get: typeof w.office.call.get } = w.office.call) =>
    (await w.closedOn(DAY, call)).records.map(({ record }) => record);
  /** The keys the close writes. */
  const keys = { deliveries: w.t.keys.deliveries(DAY), closedDays: w.t.keys.closedDays(DAY) };
  /** An order made and sent to a driver by the office, at whatever moment this runs. */
  const sendNow = async (driver = tung, send: object = {}) => {
    const draft = await w.made();
    const reply = await w.office.call.send(
      'POST',
      orderRoutes.confirm(draft.record.id),
      w.sendBody(draft, driver, send),
    );
    return { reply, draft };
  };
  return { w, tung, nam, sentTo, deliver, requests, asked, close, closed, listed, keys, sendNow };
}

describe('the closed days', () => {
  it('A delivery day’s closed days are their own copy, each as it was closed, the same for everybody of the company whatever they may do, and the day’s deliveries hold none', async () => {
    const d = await dayEnd();
    await d.deliver(d.nam);
    const first = await d.closed(d.nam, 1);
    await d.deliver(d.tung);
    const closed = [first, await d.closed(d.tung, 2)];

    // who delivers closes a day and is sent its sums; who may neither is sent none of them
    for (const reader of [d.w.office, d.tung, d.nam, { call: d.w.t.rootCall }]) {
      expect(await d.listed(reader.call)).toEqual(closed);
    }
    expect(await d.listed(d.w.someone.call)).toEqual(withheldFrom(closed, 'none'));
    expect(await d.requests()).toHaveLength(2);
    expect(Object.keys(await d.w.deliveriesOn(DAY))).toEqual(['numbering', 'records']);
    expect(closed.map(({ id }) => id)).toEqual([d.nam.employee.id, d.tung.employee.id]);
    expect((await d.w.closedOn('2026-01-01')).records).toEqual([]);
  });
});

describe('Rows 4, 11 and 12: the close', () => {
  it('Close the day writes one closed day: the delivered requests it covers, their sum made from the records, the cash as typed, the difference, who closed it and the BFF’s clock; the requests still waiting are cancelled and their orders freed to send again', async () => {
    const d = await dayEnd();
    const first = await d.deliver();
    const second = await d.deliver();
    const waiting = await d.sentTo();
    await d.deliver(d.nam);
    const total = first.request.record.total! + second.request.record.total!;

    const reply = await d.close(d.tung, await d.asked(d.tung, total - 5000));

    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record).toMatchObject({
      day: DAY,
      driver: d.w.asDriver(d.tung),
      toCollect: total,
      handedIn: total - 5000,
      difference: -5000,
      closedBy: { id: d.w.office.employee.id, code: 'OFFICE', name: d.w.office.employee.name },
    });
    expect(record.requests.map((one) => one.number)).toEqual(
      [first, second].map((one) => one.request.record.number),
    );
    expect(Number.isInteger(record.toCollect) && Number.isInteger(record.difference)).toBe(true);
    expect(record.closedAt).toBeGreaterThan(0);
    expect(record.cancelled).toEqual([waiting.request.record.id]);
    expect(await d.listed()).toEqual([record]);
    // the waiting request is cancelled, its order is confirmed with none and offers to send again
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('cancelled');
    const freed = await d.w.read(DAY, waiting.order.record.id);
    expect(freed.record).toMatchObject({ state: 'confirmed', request: null });
    // another driver's day is untouched
    expect((await d.requests()).filter((one) => one.state === 'delivered')).toHaveLength(3);
  });

  it('Close the day enters the requests it cancelled, each with its state before and after, beside the closed day', async () => {
    const recorded = recordingActivity();
    const { entries } = recorded;
    const d = await dayEnd({
      activity: recorded.client,
    });
    await d.deliver();
    const first = await d.sentTo();
    const second = await d.sentTo();
    entries.length = 0;

    const reply = await d.close(d.tung, await d.asked(d.tung, 0));

    expect(reply.statusCode).toBe(200);
    // the close's own entry, one beside it for each request it cancelled and one for the payment of the delivered note
    expect(entries.map(({ action }) => action)).toEqual([
      'reconciliation.close',
      'delivery.cancel',
      'delivery.cancel',
      'order.payment',
    ]);
    const memo = entries[0]?.memo as {
      before: { cancelled: { id: string; state: string }[] };
      after: { cancelled: { id: string; state: string }[] };
    };
    const [a, b] = [first, second].map((one) => one.request.record.id) as [string, string];
    expect(memo.before.cancelled).toHaveLength(2);
    expect(Object.fromEntries(memo.before.cancelled.map((one) => [one.id, one.state]))).toEqual({
      [a]: 'waiting',
      [b]: 'waiting',
    });
    expect(Object.fromEntries(memo.after.cancelled.map((one) => [one.id, one.state]))).toEqual({
      [a]: 'cancelled',
      [b]: 'cancelled',
    });
  });

  it('words-details#11: Close the day enters, for each request it cancelled, the cancel as a cancel by hand is entered, by the closer and marked as the close’s, with the order it freed by a rule and none other', async () => {
    const recorded = recordingActivity();
    const { entries } = recorded;
    const d = await dayEnd({ activity: recorded.client });
    await d.deliver();
    const first = await d.sentTo();
    const second = await d.sentTo();
    entries.length = 0;

    const reply = await d.close(d.tung, await d.asked(d.tung, 0));

    expect(reply.statusCode).toBe(200);
    const [close, ...rest] = entries;
    const beside = rest.filter(({ action }) => action === 'delivery.cancel');
    expect(close?.targetId).toBe(d.tung.employee.id);
    expect(beside.map(({ targetId }) => targetId).sort()).toEqual(
      [first, second].map((one) => one.request.record.id).sort(),
    );
    for (const one of beside) {
      const own = [first, second].find((todo) => todo.request.record.id === one.targetId)!;
      expect(one).toMatchObject({
        actorId: close?.actorId,
        action: 'delivery.cancel',
        clientId: close?.clientId,
        memo: {
          by: close?.memo.by,
          outcome: 'saved',
          byClose: true,
          before: { id: own.request.record.id, state: 'waiting' },
          after: { id: own.request.record.id, state: 'cancelled' },
        },
      });
      // the order it freed, and no other order, as the entry of a cancel by hand holds it
      // nothing moved the order: it stood where a freed order stands
      expect(one.memo).not.toHaveProperty('moved');
    }
    // a close with nothing to cancel enters its own alone
    entries.length = 0;
    const clear = await d.deliver(d.nam);
    expect(clear.request.record.id).toBeTruthy();
    entries.length = 0;
    const alone = await d.close(d.nam, await d.asked(d.nam, 0));
    expect(alone.statusCode).toBe(200);
    // the close's own, and the payment of the one note it counted
    expect(entries.map(({ action }) => action)).toEqual(['reconciliation.close', 'order.payment']);
  });

  it('words-details#11: the cancel entered for a request holds the order its rule moved, that order alone', async () => {
    const recorded = recordingActivity();
    const d = await dayEnd({ activity: recorded.client });
    await putPart(d.w.t.client, d.w.t.id, 'flow', flowOfLine(DEMO_PREPARED_LINE));
    const prepared = await d.sentTo();
    const other = await d.sentTo();
    const moved = await d.w.office.call.send(
      'POST',
      deliveryRoutes.status(prepared.request.record.id),
      { version: prepared.request.v, status: 'left' },
    );
    expect(moved.statusCode).toBe(200);
    recorded.entries.length = 0;

    expect((await d.close(d.tung, await d.asked(d.tung))).statusCode).toBe(200);

    const cancel = (todo: typeof prepared) =>
      recorded.entries.find(
        ({ action, targetId }) =>
          action === 'delivery.cancel' && targetId === todo.request.record.id,
      )?.memo;
    expect(cancel(prepared)).toMatchObject({
      byClose: true,
      moved: [
        {
          kind: 'order',
          id: prepared.order.record.id,
          from: 'left',
          to: 'confirmed',
          rule: 'cancelled-frees',
        },
      ],
    });
    // the other order stood where a freed one stands: no move is its
    expect(cancel(other)).not.toHaveProperty('moved');
  });

  it('The root closes without a person: its sign-in name stands in, with no id and no code', async () => {
    const d = await dayEnd();
    await d.deliver();

    const reply = await d.close(d.tung, await d.asked(d.tung, 0), d.w.t.rootCall);

    expect(reconciliationSchema.parse(reply.json()).closedBy).toEqual({
      id: null,
      code: null,
      name: d.w.t.ROOT.name,
    });
  });

  it('The sum the page builds for a driver’s day from the list the office reads is the sum the stored close holds, and the gap the page shows for the cash typed is the stored difference', async () => {
    const d = await dayEnd();
    const small = { lines: [{ productId: d.w.ids.sand, quantity: 1 }] };
    await d.deliver(d.tung);
    await d.deliver(d.tung, small);
    await d.sentTo();
    await d.deliver(d.nam);
    // what the page shows before the close: its own sum over the day's list, and the gap for the typed cash
    const page = driverDay(await d.requests(), d.tung.employee.id);
    const typed = page.toCollect + 700;
    const shown = { toCollect: page.toCollect, difference: gapOf(page.toCollect, typed) };
    expect(page.delivered).toHaveLength(2);
    expect(new Set(page.delivered.map((one) => one.total)).size).toBe(2);

    const reply = await d.close(d.tung, closeRequestFor(page, typed));

    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect({ toCollect: record.toCollect, difference: record.difference }).toEqual(shown);
    // and the stored record, read again, still equals what the page now builds
    const [again] = await d.listed();
    const after = driverDay(await d.requests(), d.tung.employee.id);
    expect(again?.toCollect).toBe(after.toCollect);
    expect(again?.requests.reduce((sum, one) => sum + one.total!, 0)).toBe(after.toCollect);
  });

  it('A person whose staff record goes between their sign-in and the close closes nothing: a 401, the day’s waiting request is left as it was and no closed day is written', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    const waiting = await d.sentTo();
    const body = await d.asked(d.tung, 0);
    // the office person holds the right to close; their record goes once the call's sign-in is checked
    let reads = 0;
    f.plan.beforeTags = async (names) => {
      if (!names.includes(d.w.t.keys.employees) || ++reads < 2) return;
      f.plan.beforeTags = undefined;
      await d.w.t.client.removeRecord(d.w.t.keys.employees);
    };

    const reply = await d.close(d.tung, body);
    f.plan.beforeTags = undefined;

    expect(reply.statusCode).toBe(401);
    // read by the root: the office person is gone
    const left = await d.w.requestDoc(waiting.request.record.id, d.w.t.rootCall);
    expect(left.record.state).toBe('waiting');
    expect(await d.listed(d.w.t.rootCall)).toEqual([]);
  });

  it('A driver whose only request was cancelled closes with nothing to collect, no cash asked and none kept', async () => {
    const d = await dayEnd();
    const todo = await d.sentTo();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(todo.request.record.id), {
      version: todo.request.v,
    });

    const reply = await d.close(d.tung, await d.asked(d.tung));

    const day = reconciliationSchema.parse(reply.json());
    expect(day.requests).toEqual([]);
    // cancelled by hand before the close, so the close cancelled none
    expect(day.cancelled).toEqual([]);
    expect(day).not.toHaveProperty('toCollect');
    expect(day).not.toHaveProperty('handedIn');
    expect(day).not.toHaveProperty('difference');
  });

  it('A day of notes holding no total is closed with no cash and writes no money or payment; cash sent with it is a 400, and a day with a total asks the cash', async () => {
    const d = await dayEnd();
    await putPart(d.w.t.client, d.w.t.id, 'config', { ...startingConfig('Acme'), prices: false });
    const reply = await d.w.t.rootCall.send('POST', ROUTES.products, {
      code: 'SP-NONE',
      name: 'Công lắp',
      unit: 'lần',
      stocked: false,
      extra: {},
    });
    const bare = savedProductSchema.parse(reply.json()).record;
    const bareDay = { lines: [{ productId: bare.id, quantity: 2 }] };
    const free = await d.deliver(d.tung, bareDay);

    const withCash = { ...(await d.asked(d.tung)), handedIn: 0 };
    expect((await d.close(d.tung, withCash)).statusCode).toBe(400);
    expect((await d.listed()).length).toBe(0);
    const day = await d.closed(d.tung);
    expect(day.requests.map(({ id }) => id)).toEqual([free.request.record.id]);
    expect(day).not.toHaveProperty('toCollect');
    expect(day).not.toHaveProperty('handedIn');
    expect(day).not.toHaveProperty('difference');
    expect((await d.w.storedOrder(free.order.record.id)).payments).toBeUndefined();
    // pressed again, it is the close as it stands
    const again = await d.close(d.tung, await d.asked(d.tung));
    expect(again.statusCode).toBe(200);

    // the other driver delivers one note with a total and one without: the cash is asked, of the first alone
    const priced = await d.deliver(d.nam);
    const unpriced = await d.deliver(d.nam, bareDay);
    const { handedIn: _cash, ...noCash } = await d.asked(d.nam);
    expect((await d.close(d.nam, noCash)).statusCode).toBe(400);
    const total = priced.request.record.total!;
    const mixed = await d.closed(d.nam, total);
    expect(mixed).toMatchObject({ toCollect: total, handedIn: total, difference: 0 });
    expect(mixed.requests.map(({ id }) => id).sort()).toEqual(
      [priced.request.record.id, unpriced.request.record.id].sort(),
    );
    expect((await d.w.storedOrder(priced.order.record.id)).payments).toHaveLength(1);
    expect((await d.w.storedOrder(unpriced.order.record.id)).payments).toBeUndefined();
  });

  it('Cash that is no whole đồng from 0 to the most is a 400, and so is a day whose sum passes the most; nothing is cancelled', async () => {
    const d = await dayEnd();
    const todo = await d.deliver();
    const waiting = await d.sentTo();
    const body = await d.asked(d.tung, 0);

    for (const handedIn of [-1, 0.5, TOTAL_MAX + 1, '5', null]) {
      expect((await d.close(d.tung, { ...body, handedIn })).statusCode, String(handedIn)).toBe(400);
    }
    // a delivered request of the most, written as a second one of the day
    const key = d.keys.deliveries;
    const stored = (await d.w.t.client.getRecord(key))!;
    const { records } = stored.data as StoredDeliveries;
    const of = (id: string) => records.find(({ record }) => record.id === id)!;
    const big = { ...of(todo.request.record.id).record, total: TOTAL_MAX };
    const heavier = [
      { v: newVersion(), record: big },
      {
        v: newVersion(),
        record: { ...big, id: newFiledId('deliveries', DAY, newId()), number: 'GH-90999' },
      },
      of(waiting.request.record.id),
    ];
    await d.w.t.client.putRecord(key, { records: heavier }, stored.tag);
    const heavy = await d.asked(d.tung, 0);
    const refused = await d.close(d.tung, heavy);
    expect(refused.statusCode).toBe(400);
    // the route's own refusal, not the body's: the sum the page drew is let through to be compared
    expect(refused.json<{ details: string }>().details).toBe(
      'a day that adds up to the most or less',
    );
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('waiting');
    expect(await d.listed()).toEqual([]);
  });
});

describe('Rows 5 and 17: a closed day is final', () => {
  it('A closed day keeps its cash and gap as typed and is not closed twice: the second close is a 409 carrying the day as it is, and a confirm or a send to that driver for that day is a 400', async () => {
    const d = await dayEnd();
    await d.deliver();
    const draft = await d.w.made();
    const record = await d.closed(d.tung, 7);

    const again = await d.close(d.tung, await d.asked(d.tung, 99_999));

    expect(again.statusCode).toBe(409);
    expect(again.json<{ current: { reconciliation: unknown } }>().current.reconciliation).toEqual(
      record,
    );
    expect(await d.listed()).toEqual([record]);
    const refused = await d.w.office.call.send(
      'POST',
      orderRoutes.confirm(draft.record.id),
      d.w.sendBody(draft, d.tung),
    );
    expect(refused.statusCode).toBe(400);
    expect(JSON.stringify(refused.json())).toContain(DAY_CLOSED);
    // the other driver, and the same driver on another day, are sent as before
    expect(
      (
        await d.w.office.call.send(
          'POST',
          orderRoutes.confirm(draft.record.id),
          d.w.sendBody(draft, d.nam),
        )
      ).statusCode,
    ).toBe(200);
    const later = await d.w.made();
    expect(
      (
        await d.w.office.call.send(
          'POST',
          orderRoutes.confirm(later.record.id),
          d.w.sendBody(later, d.tung, { day: '2026-10-29' }),
        )
      ).statusCode,
    ).toBe(200);
    // sending again a cancelled request's order is refused the same way
    const cancelled = await d.sentTo(d.nam);
    await d.w.office.call.send('POST', deliveryRoutes.cancel(cancelled.request.record.id), {
      version: cancelled.request.v,
    });
    const order = await d.w.read(DAY, cancelled.order.record.id);
    const sendAgain = await d.w.office.call.send(
      'POST',
      orderRoutes.send(order.record.id),
      d.w.sendBody(order, d.tung),
    );
    expect(sendAgain.statusCode).toBe(400);
  });
});

describe('who may close', () => {
  it('Those who may make and send orders close a driver’s day; those who may only see orders, the driver and anyone else are refused, and an unsigned call is a 401', async () => {
    const d = await dayEnd();
    await d.deliver();
    const body = await d.asked(d.tung, 0);

    expect((await d.close(d.tung, body, d.w.viewer.call)).statusCode).toBe(403);
    expect((await d.close(d.tung, body, d.tung.call)).statusCode).toBe(403);
    expect((await d.close(d.tung, body, d.w.someone.call)).statusCode).toBe(403);
    const unsigned = await d.w.t.app.inject({
      method: 'POST',
      url: reconciliationRoutes.close(DAY, d.tung.employee.id),
      payload: body,
    });
    expect(unsigned.statusCode).toBe(401);
    expect(await d.listed()).toEqual([]);
    expect((await d.close(d.tung, body)).statusCode).toBe(200);
  });
});

describe('Rows 7, 14 and 15: the figures are the app’s', () => {
  it('A delivery made between opening the day and closing it closes nothing: the close is a 409 carrying the day as it now is, and a close over the new figures goes through', async () => {
    const d = await dayEnd();
    await d.deliver();
    const waiting = await d.sentTo();
    const stale = await d.asked(d.tung, 0);
    const request = await d.w.requestDoc(waiting.request.record.id, d.tung.call);
    expect(
      (await deliverWithPhoto(d.tung.call, waiting.request.record.id, request.v)).statusCode,
    ).toBe(200);

    const reply = await d.close(d.tung, stale);

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{
      current: { delivered: string[]; waiting: string[]; reconciliation: unknown };
    }>();
    expect(current.delivered).toHaveLength(2);
    expect(current.waiting).toEqual([]);
    expect(current.reconciliation).toBeNull();
    expect(await d.listed()).toEqual([]);
    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
  });

  it('A close that names another set of requests than the day holds closes nothing, and a sum typed beside them is refused', async () => {
    const d = await dayEnd();
    const first = await d.deliver();
    const waiting = await d.sentTo();
    const body = await d.asked(d.tung, 0);

    for (const wrong of [
      { ...body, delivered: [] },
      { ...body, waiting: [] },
      { ...body, delivered: [...body.delivered, waiting.request.record.id] },
    ]) {
      expect((await d.close(d.tung, wrong)).statusCode).toBe(409);
    }
    expect(
      (await d.close(d.tung, { ...body, toCollect: first.request.record.total })).statusCode,
    ).toBe(400);
    expect((await d.close(d.tung, { ...body, extra: 1 })).statusCode).toBe(400);
    expect((await d.close(d.tung, { delivered: ['x'], waiting: [], handedIn: 0 })).statusCode).toBe(
      400,
    );
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('waiting');
    expect(await d.listed()).toEqual([]);
  });

  it('A driver with no request that day, a day or a driver that is no id, are a 404', async () => {
    const d = await dayEnd();
    await d.deliver();
    const body = await d.asked(d.tung, 0);

    expect((await d.close(d.nam, body)).statusCode).toBe(404);
    expect((await d.close(d.tung, body, d.w.office.call, '2026-11-30')).statusCode).toBe(404);
    expect((await d.close(d.tung, body, d.w.office.call, 'nope')).statusCode).toBe(404);
    const badId = await d.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, 'not-an-id'),
      body,
    );
    expect(badId.statusCode).toBe(404);
  });
});

describe('the close’s writes', () => {
  it('is three writes: the waiting requests cancelled with their orders freed in one call, then the cash recorded on the orders, then the closed day in its own list', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    await d.sentTo();
    await d.sentTo();
    const body = await d.asked(d.tung, 0);
    const writes: string[] = [];
    f.plan.on = (key) => {
      writes.push(key);
      return null;
    };

    const reply = await d.close(d.tung, body);
    f.plan.on = undefined;

    expect(reply.statusCode).toBe(200);
    expect(writes).toEqual([
      d.keys.deliveries,
      d.w.t.keys.orders(DAY),
      d.w.t.keys.orders(DAY),
      d.keys.closedDays,
    ]);
    expect((await d.requests()).map((one) => one.state)).toEqual([
      'delivered',
      'cancelled',
      'cancelled',
    ]);
    expect(await d.listed()).toHaveLength(1);
  });

  it('A closed day that moves at every try is not written, and a close whose answer was lost is the close', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    const body = await d.asked(d.tung, 3);
    f.plan.on = (key) => (key.includes('.closed-days.') ? 'moved' : null);
    expect((await d.close(d.tung, body)).statusCode).toBe(503);
    f.plan.on = undefined;
    expect(await d.listed()).toEqual([]);

    f.plan.on = (key) => (key.includes('.closed-days.') ? 'lost' : null);
    const reply = await d.close(d.tung, body);
    f.plan.on = undefined;
    expect(reply.statusCode).toBe(200);
    expect((await d.listed()).map((one) => one.handedIn)).toEqual([3]);
  });

  it('A close pressed again after its answer was lost is the day as it was closed: nothing is written and nothing more entered; with other cash or over other requests it is a 409', async () => {
    const { client, entries } = recordingActivity();
    const d = await dayEnd({ activity: client });
    await d.deliver();
    await d.sentTo();
    const body = await d.asked(d.tung, 3);
    const first = await d.close(d.tung, body);
    entries.length = 0;
    const days = [await d.w.ordersOn(DAY), await d.w.deliveriesOn(DAY), await d.w.closedOn(DAY)];

    const again = await d.close(d.tung, body);

    expect([first.statusCode, again.statusCode]).toEqual([200, 200]);
    expect(again.json()).toEqual(first.json());
    for (const other of [
      { ...body, handedIn: 4 },
      { ...body, delivered: [] },
    ]) {
      expect((await d.close(d.tung, other)).statusCode).toBe(409);
    }
    expect([await d.w.ordersOn(DAY), await d.w.deliveriesOn(DAY), await d.w.closedOn(DAY)]).toEqual(
      days,
    );
    // the two refused are entered as such, the close pressed again is not
    expect(entries.map(({ memo }) => memo.outcome)).toEqual(['refused', 'refused']);
  });

  it('Of two closes of one driver’s day at the same moment one closes it and the other is a 409; two drivers’ days closed at the same moment both stand', async () => {
    const d = await dayEnd();
    await d.deliver();
    await d.deliver(d.nam);
    const mine = await d.asked(d.tung, 1);
    const theirs = { ...mine, handedIn: 2 };
    const other = await d.asked(d.nam, 3);

    const replies = await Promise.all([
      d.close(d.tung, mine),
      d.close(d.tung, theirs),
      d.close(d.nam, other),
    ]);

    const [first, second, third] = replies.map((reply) => reply.statusCode);
    expect([first, second].sort()).toEqual([200, 409]);
    expect(third).toBe(200);
    const kept = first === 200 ? 1 : 2;
    expect((await d.listed()).map((one) => one.handedIn).sort()).toEqual([kept, 3]);
  });

  it('A request sent as its driver’s day is closed lands waiting on the closed day, never in it: the confirm goes through, its request can be cancelled and is never delivered', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    const body = await d.asked(d.tung, 0);
    const draft = await d.w.made();
    // the day is closed between the confirm's check and its request's write
    f.at('before', d.w.t.keys.orders(DAY), async () => {
      expect((await d.close(d.tung, body)).statusCode).toBe(200);
    });

    const confirm = orderRoutes.confirm(draft.record.id);
    const reply = await d.w.office.call.send('POST', confirm, d.w.sendBody(draft, d.tung));
    f.plan.beforePut = undefined;

    expect(reply.statusCode).toBe(200);
    const [closed] = await d.listed();
    expect(closed?.requests).toHaveLength(1);
    const late = (await d.requests()).find(({ state }) => state === 'waiting')!;
    expect(closed?.requests.map(({ id }) => id)).not.toContain(late.id);
    await d.w.office.call.send('POST', deliveryRoutes.photoAddress(late.id), PHOTO_ASK);
    const doc = await d.w.requestDoc(late.id);
    const refused = await d.tung.call.send('POST', deliveryRoutes.deliver(late.id), {
      version: doc.v,
    });
    expect(refused.statusCode).toBe(400);
    expect(JSON.stringify(refused.json())).toContain(DAY_CLOSED);
    const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(late.id), {
      version: doc.v,
    });
    expect(cancelled.statusCode).toBe(200);
    expect(await d.listed()).toEqual([closed]);
  });

  it('The orders of the requests a close cancels are freed in one write an order day', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    const waiting = [await d.sentTo(), await d.sentTo(), await d.sentTo()];
    let writes = 0;
    f.plan.on = (key) => {
      if (key.includes('.orders.')) writes += 1;
      return null;
    };

    expect((await d.close(d.tung, await d.asked(d.tung))).statusCode).toBe(200);
    f.plan.on = undefined;

    expect(writes).toBe(1);
    const stored = (await d.w.ordersOn(DAY)).records;
    expect(stored.map(({ record }) => [record.state, record.request])).toEqual(
      waiting.map(() => ['confirmed', null]),
    );
  });

  it('A stop of the orders’ write cancels nothing and closes nothing: the request waits and its order names it, a 503 is answered, and pressing again closes the day', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    const waiting = await d.sentTo();
    const body = await d.asked(d.tung);
    f.plan.on = (key) => (key.includes('.orders.') ? 'throw' : null);

    const stopped = await d.close(d.tung, body);
    f.plan.on = undefined;

    expect(stopped.statusCode).toBe(503);
    expect(await d.listed()).toHaveLength(0);
    expect((await d.w.storedOrder(waiting.order.record.id)).request).not.toBeNull();
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('waiting');

    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('cancelled');
    expect((await d.w.storedOrder(waiting.order.record.id)).request).toBeNull();
  });

  it('An order that no longer names the request is left as it is when the request is cancelled', async () => {
    const recorded = recordingActivity();
    const d = await dayEnd({ activity: recorded.client });
    const waiting = await d.sentTo();
    await d.w.alterOrder(waiting.order.record.id, { request: null });
    const elsewhere = await d.w.ordersOn(DAY);
    recorded.entries.length = 0;

    expect((await d.close(d.tung, await d.asked(d.tung))).statusCode).toBe(200);

    // the cancel is entered all the same, with no order moved by it
    const cancel = recorded.entries.find(({ action }) => action === 'delivery.cancel');
    expect(cancel?.memo).toMatchObject({ byClose: true });
    expect(cancel?.memo).not.toHaveProperty('moved');

    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('cancelled');
    expect(await d.w.ordersOn(DAY)).toEqual(elsewhere);
  });
});

describe('The race table: what lands while a driver’s day is closing', () => {
  /** A driver’s day with one delivered request and two waiting, and the close a page makes of it. */
  async function waitingDay(options: Parameters<typeof dayEnd>[0] = {}) {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap, ...options });
    const first = await d.deliver();
    const late = await d.sentTo();
    const other = await d.sentTo();
    return { f, d, first, late, other, body: await d.asked(d.tung) };
  }
  /** A request delivered by its driver, photo first, as the phone does. */
  const deliverNow = async (
    d: Awaited<ReturnType<typeof dayEnd>>,
    todo: { request: { record: { id: string }; v: string } },
  ) => await deliverWithPhoto(d.tung.call, todo.request.record.id, todo.request.v);
  const stateOf = async (
    d: Awaited<ReturnType<typeof dayEnd>>,
    todo: { request: { record: { id: string } } },
  ) => (await d.w.requestDoc(todo.request.record.id)).record.state;

  it('Race, every waiting request delivered before the cancels land: nothing is cancelled, nothing of it is entered, and the close is a 409 with the new figures', async () => {
    const recorded = recordingActivity();
    const { f, d, late, other, body } = await waitingDay({ activity: recorded.client });
    recorded.entries.length = 0;
    f.at('before', d.keys.deliveries, async () => {
      expect((await deliverNow(d, late)).statusCode).toBe(200);
      expect((await deliverNow(d, other)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    expect(await d.listed()).toEqual([]);
    expect(recorded.entries.map(({ action }) => action)).not.toContain('delivery.cancel');
  });

  it('Race, delivered before its cancel lands: step 2 sees it and the close is a 409 with the new figures, the other waiting request is cancelled by then, the log says what was cancelled, and the next press closes the day counting it', async () => {
    const recorded = recordingActivity();
    const { f, d, first, late, other, body } = await waitingDay({ activity: recorded.client });
    recorded.entries.length = 0;
    f.at('before', d.keys.deliveries, async () => {
      expect((await deliverNow(d, late)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{
      current: { delivered: string[]; waiting: string[]; reconciliation: unknown };
    }>();
    expect(current.delivered).toHaveLength(2);
    expect(current.waiting).toEqual([]);
    expect(current.reconciliation).toBeNull();
    expect(await d.listed()).toEqual([]);
    expect(await stateOf(d, other)).toBe('cancelled');
    expect(await stateOf(d, late)).toBe('delivered');
    // the entry says what was cancelled, though the close stopped
    const closes = recorded.entries.filter(({ action }) => action === 'reconciliation.close');
    expect(closes).toHaveLength(1);
    expect(closes[0]?.memo).toMatchObject({
      outcome: 'saved',
      after: { cancelled: [{ id: other.request.record.id, state: 'cancelled' }] },
    });
    // and the cancel the close made is entered for the request itself, though the close stopped
    const cancelsOf = () =>
      recorded.entries.filter(
        ({ action, targetId }) =>
          action === 'delivery.cancel' && targetId === other.request.record.id,
      );
    expect(cancelsOf()).toHaveLength(1);

    const again = await d.close(d.tung, await d.asked(d.tung, 0));
    expect(again.statusCode).toBe(200);
    // pressed again it cancels nothing more: that request's cancel stands entered once
    expect(cancelsOf()).toHaveLength(1);
    const record = reconciliationSchema.parse(again.json());
    expect(record.requests.map(({ id }) => id)).toEqual(
      [first, late].map((one) => one.request.record.id),
    );
    expect(record.toCollect).toBe(first.request.record.total! + late.request.record.total!);
  });

  it('Race, delivered after its cancel: the driver reads "cancelled" and the cash leaves it out', async () => {
    const { f, d, first, late, body } = await waitingDay();
    // the photo was asked for before; the delivered press lands right after the close’s cancel
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(late.request.record.id), PHOTO_ASK);
    let pressed: { statusCode: number; json: <T>() => T } | null = null;
    f.at('after', d.keys.deliveries, async () => {
      pressed = await d.tung.call.send('POST', deliveryRoutes.deliver(late.request.record.id), {
        version: late.request.v,
      });
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    const sent = pressed as unknown as { statusCode: number; json: <T>() => T };
    expect(sent.statusCode).toBe(409);
    expect(sent.json<{ current: { record: { state: string } } }>().current.record.state).toBe(
      'cancelled',
    );
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect(record.toCollect).toBe(first.request.record.total);
  });

  it('Race, cancelled by the office meanwhile: the first write wins and the close goes on with the same cash', async () => {
    const { f, d, first, late, other, body } = await waitingDay();
    f.at('before', d.keys.deliveries, async () => {
      const cancelled = await d.w.office.call.send(
        'POST',
        deliveryRoutes.cancel(late.request.record.id),
        { version: late.request.v },
      );
      expect(cancelled.statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(reconciliationSchema.parse(reply.json()).toCollect).toBe(first.request.record.total);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
    expect((await d.w.read(DAY, late.order.record.id)).record).toMatchObject({
      state: 'confirmed',
      request: null,
    });
  });

  it('Race, sent before step 2: the close is a 409 and nothing is closed; pressed again with the new figures it cancels that one too and closes', async () => {
    const { f, d, body } = await waitingDay();
    let sent: Awaited<ReturnType<typeof d.sendNow>> | null = null;
    f.at('after', d.keys.deliveries, async () => {
      sent = await d.sendNow();
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    expect((sent as unknown as { reply: { statusCode: number } }).reply.statusCode).toBe(200);
    const added = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(added).toHaveLength(1);
    expect(reply.json<{ current: { waiting: string[] } }>().current.waiting).toEqual([
      added[0]?.id,
    ]);
    expect(await d.listed()).toEqual([]);

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    expect((await d.requests()).map(({ state }) => state)).toEqual([
      'delivered',
      'cancelled',
      'cancelled',
      'cancelled',
    ]);
  });

  it('Race, sent before the cancel’s write: the close cancels only what the page showed, so the new request still waits, the close is a 409, the log says only what was cancelled, and the next press closes the day with it cancelled', async () => {
    const recorded = recordingActivity();
    const { f, d, late, other, body } = await waitingDay({ activity: recorded.client });
    recorded.entries.length = 0;
    let sent: Awaited<ReturnType<typeof d.sendNow>> | null = null;
    f.at('before', d.keys.deliveries, async () => {
      sent = await d.sendNow();
    });

    const reply = await d.close(d.tung, body);

    expect((sent as unknown as { reply: { statusCode: number } }).reply.statusCode).toBe(200);
    expect(reply.statusCode).toBe(409);
    const added = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(added).toHaveLength(1);
    expect(reply.json<{ current: { waiting: string[] } }>().current.waiting).toEqual([
      added[0]?.id,
    ]);
    expect(await d.listed()).toEqual([]);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
    const closes = recorded.entries.filter(({ action }) => action === 'reconciliation.close');
    expect(
      (closes[0]?.memo as { after: { cancelled: { id: string }[] } }).after.cancelled.map(
        ({ id }) => id,
      ),
    ).toEqual([late, other].map((one) => one.request.record.id));

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    expect((await d.requests()).map(({ state }) => state)).toEqual([
      'delivered',
      'cancelled',
      'cancelled',
      'cancelled',
    ]);
  });

  it('Race, sent after step 2: the request stays waiting on the closed day, out of the closed day’s sum; the office can cancel it and the driver can never deliver it', async () => {
    const { f, d, first, body } = await waitingDay();
    let sent: Awaited<ReturnType<typeof d.sendNow>> | null = null;
    f.at('before', d.keys.closedDays, async () => {
      sent = await d.sendNow();
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect((sent as unknown as { reply: { statusCode: number } }).reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    const stays = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(stays).toHaveLength(1);
    const doc = await d.w.requestDoc(stays[0].id);
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(doc.record.id), PHOTO_ASK);
    const delivered = await d.tung.call.send('POST', deliveryRoutes.deliver(doc.record.id), {
      version: doc.v,
    });
    expect(delivered.statusCode).toBe(400);
    expect(JSON.stringify(delivered.json())).toContain(DAY_CLOSED);
    const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(doc.record.id), {
      version: doc.v,
    });
    expect(cancelled.statusCode).toBe(200);
  });

  it('Race, sent and delivered between steps 2 and 3: the closed day names what it counted and the delivery stands beside it, delivered and in no closed day, for the page to say', async () => {
    const { f, d, first, body } = await waitingDay();
    let delivered = '';
    f.at('before', d.keys.closedDays, async () => {
      const { draft } = await d.sendNow();
      const sent = await d.w.read(DAY, draft.record.id);
      const todo = await d.w.requestDoc(sent.record.request!.id);
      expect((await deliverWithPhoto(d.tung.call, todo.record.id, todo.v)).statusCode).toBe(200);
      delivered = todo.record.id;
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect(record.toCollect).toBe(first.request.record.total);
    const beside = (await d.requests()).find(({ id }) => id === delivered);
    expect(beside?.state).toBe('delivered');
    expect((await d.listed())[0]?.requests.map(({ id }) => id)).not.toContain(delivered);
  });

  it('Race, closed twice at once with the same cash: one closed day written once, the other press is answered with it as it stands', async () => {
    const { f, d, body } = await waitingDay();
    let inner: { statusCode: number; json: <T>() => T } | null = null;
    let written = '';
    f.at('before', d.keys.closedDays, async () => {
      inner = await d.close(d.tung, body);
      written = (await d.w.closedOn(DAY)).records[0].v;
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect((inner as unknown as { statusCode: number }).statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    expect(reply.json()).toEqual((inner as unknown as { json: () => unknown }).json());
    // the closed day is the version the first press wrote: the other made none
    expect((await d.w.closedOn(DAY)).records.map(({ v }) => v)).toEqual([written]);
  });

  it('Race, closed twice at once with nothing to cancel: the press that lost the write cancelled nothing and wrote only the cash', async () => {
    const recorded = recordingActivity();
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap, activity: recorded.client });
    await d.deliver();
    const body = await d.asked(d.tung, 4);
    f.at('before', d.keys.closedDays, async () => {
      expect((await d.close(d.tung, body)).statusCode).toBe(200);
      recorded.entries.length = 0;
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    // the press that lost the write did record the cash (the other, over it, found it held): its own entries say so, and no cancel
    expect(recorded.entries.map(({ action }) => action)).toEqual([
      'reconciliation.close',
      'order.payment',
    ]);
  });

  it('Race, closed twice at once with other cash: one closed day, and the other press is a 409 carrying it', async () => {
    const { f, d, body } = await waitingDay();
    let inner: { statusCode: number } | null = null;
    f.at('before', d.keys.closedDays, async () => {
      inner = await d.close(d.tung, { ...body, handedIn: 9 });
    });

    const reply = await d.close(d.tung, body);

    expect((inner as unknown as { statusCode: number }).statusCode).toBe(200);
    expect(reply.statusCode).toBe(409);
    const [kept] = await d.listed();
    expect(kept?.handedIn).toBe(9);
    expect(reply.json<{ current: { reconciliation: unknown } }>().current.reconciliation).toEqual(
      kept,
    );
    expect(await d.listed()).toHaveLength(1);
  });

  it('Race, a stop after step 1: the day stays open, the waiting requests are cancelled and their orders can be sent again, the log says what was cancelled, and pressed again the day closes', async () => {
    const recorded = recordingActivity();
    const { f, d, late, other, body } = await waitingDay({ activity: recorded.client });
    recorded.entries.length = 0;
    f.plan.on = (key) => (key === d.keys.closedDays ? 'throw' : null);

    const stopped = await d.close(d.tung, body);
    f.plan.on = undefined;

    expect(stopped.statusCode).toBe(503);
    expect(await d.listed()).toEqual([]);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
    // the orders' side: freed with their requests in the same write, and sent again
    expect((await d.w.storedOrder(late.order.record.id)).request).toBeNull();
    const freed = await d.w.read(DAY, late.order.record.id);
    expect(freed.record).toMatchObject({ state: 'confirmed', request: null });
    const again = await d.w.office.call.send(
      'POST',
      orderRoutes.send(late.order.record.id),
      d.w.sendBody(freed, d.nam),
    );
    expect(again.statusCode).toBe(200);
    const closes = recorded.entries.filter(({ action }) => action === 'reconciliation.close');
    expect(closes).toHaveLength(1);
    expect(closes[0]?.memo).toMatchObject({ outcome: 'saved' });
    expect((closes[0]?.memo as { after: { cancelled: unknown[] } }).after.cancelled).toHaveLength(
      2,
    );

    const pressed = await d.close(d.tung, await d.asked(d.tung, 0));
    expect(pressed.statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
  });

  it('Race, a closed day written once: the sum is made from the read after the cancels, so a day closed twice in turn is one closed day whose requests never change', async () => {
    const d = await dayEnd();
    const first = await d.deliver();
    const record = await d.closed(d.tung, 5);

    const again = await d.close(d.tung, await d.asked(d.tung, 5));

    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(record);
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect(await d.listed()).toEqual([record]);
  });
});

describe('The race table over several made-days: one driver’s day sits in more than one list', () => {
  /** The made-days of the day's deliveries: the furthest back one may be (60 days), the day before, the day
   * itself and the day after, which is a list no write has made until the first delivery is sent into it. */
  const FAR = addDays(DAY, -60);
  const BEFORE = addDays(DAY, -1);
  const AFTER = addDays(DAY, 1);
  /** A driver’s day whose delivered request was made 60 days before, and whose two waiting ones were made the
   * day before and the day itself: three lists. The page’s close names all three. */
  async function spreadDay(options: Parameters<typeof dayEnd>[0] = {}) {
    const f = flaky();
    // The server’s own date, which a delivery’s id is held against; the test moves it to the day a delivery is made.
    const date = { now: Date.UTC(2026, 9, 28, 9, 0, 0) };
    const moveTo = (day: string) => {
      date.now = Date.parse(`${day}T09:00:00Z`);
    };
    const d = await dayEnd({ wrap: f.wrap, today: () => date.now, ...options });
    /** A request made on a day: its id is the page’s own, made that day (its order was made the day itself). */
    const sentOn = async (madeDay: string, driver = d.tung) => {
      const draft = await d.w.made();
      moveTo(madeDay);
      const order = await d.w.confirmed(draft, driver, {
        id: newFiledId('deliveries', madeDay, newId()),
      });
      moveTo(DAY);
      return { order, request: await d.w.requestDoc(order.record.request!.id, driver.call) };
    };
    const sendNowOn = async (madeDay: string) => {
      const draft = await d.w.made();
      moveTo(madeDay);
      const reply = await d.w.office.call.send(
        'POST',
        orderRoutes.confirm(draft.record.id),
        d.w.sendBody(draft, d.tung, { id: newFiledId('deliveries', madeDay, newId()) }),
      );
      moveTo(DAY);
      return { reply, draft };
    };
    /** A request made on a day for the day itself, of an order made that day too: each made-day brings a list of orders. */
    const sentOwnDay = async (madeDay: string) => {
      moveTo(madeDay);
      const draft = await d.w.made({ day: madeDay });
      const order = await d.w.confirmed(draft, d.tung, {
        id: newFiledId('deliveries', madeDay, newId()),
        day: DAY,
      });
      moveTo(DAY);
      return { order, request: await d.w.requestDoc(order.record.request!.id, d.tung.call) };
    };
    const far = await sentOn(FAR);
    const asked = await deliverWithPhoto(d.tung.call, far.request.record.id, far.request.v);
    expect(asked.statusCode).toBe(200);
    const late = await sentOn(BEFORE);
    const other = await sentOn(DAY);
    const keyOf = (madeDay: string) => d.w.t.keys.deliveries(madeDay);
    /** A request made on a day for another day than its order's: its own list is the made-day's, its day the one asked. */
    const sentFor = async (madeDay: string, day: string) => {
      const draft = await d.w.made();
      moveTo(madeDay);
      const order = await d.w.confirmed(draft, d.tung, {
        id: newFiledId('deliveries', madeDay, newId()),
        day,
      });
      moveTo(DAY);
      return { order, request: await d.w.requestDoc(order.record.request!.id, d.tung.call) };
    };
    /** The office changes a request's day in place, over the version given. */
    const moveDay = (id: string, version: string, day: string) =>
      d.w.office.call.send('POST', deliveryRoutes.day(id), { version, day });
    return {
      f,
      d,
      first: far,
      late,
      other,
      sentOn,
      sentOwnDay,
      sendNowOn,
      sentFor,
      moveDay,
      keyOf,
      body: await d.asked(d.tung, 0),
    };
  }
  const deliverNow = async (
    d: Awaited<ReturnType<typeof dayEnd>>,
    todo: { request: { record: { id: string }; v: string } },
  ) => await deliverWithPhoto(d.tung.call, todo.request.record.id, todo.request.v);
  const stateOf = async (
    d: Awaited<ReturnType<typeof dayEnd>>,
    todo: { request: { record: { id: string } } },
  ) => (await d.w.requestDoc(todo.request.record.id)).record.state;

  it('The day’s requests are found in every list they were made in, from the day the furthest back to the day after, and the close names them all', async () => {
    const { d, first, late, other, body } = await spreadDay();

    expect((await d.requests()).map(({ id }) => id)).toEqual(
      [first, late, other].map((one) => one.request.record.id),
    );
    expect(body.delivered).toEqual([first.request.record.id]);
    expect(body.waiting).toEqual([late, other].map((one) => one.request.record.id));
    const reply = await d.close(d.tung, body);
    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect(record.toCollect).toBe(first.request.record.total);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
  });

  it('Race, delivered before its cancel lands, over several made-days: step 2 sees it and the close is a 409 with the new figures, the other made-day’s waiting request is cancelled by then, and the next press closes the day counting it', async () => {
    const { f, d, first, late, other, keyOf, body } = await spreadDay();
    f.at('before', keyOf(BEFORE), async () => {
      expect((await deliverNow(d, late)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{ current: { delivered: string[]; waiting: string[] } }>();
    expect(current.delivered).toHaveLength(2);
    expect(current.waiting).toEqual([]);
    expect(await d.listed()).toEqual([]);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['delivered', 'cancelled']);

    const again = await d.close(d.tung, await d.asked(d.tung, 0));
    expect(again.statusCode).toBe(200);
    const record = reconciliationSchema.parse(again.json());
    expect(record.requests.map(({ id }) => id)).toEqual(
      [first, late].map((one) => one.request.record.id),
    );
    expect(record.toCollect).toBe(first.request.record.total! + late.request.record.total!);
  });

  it('Race, delivered after its cancel, over several made-days: the driver reads "cancelled" and the cash leaves it out', async () => {
    const { f, d, first, late, keyOf, body } = await spreadDay();
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(late.request.record.id), PHOTO_ASK);
    let pressed: { statusCode: number } | null = null;
    f.at('after', keyOf(BEFORE), async () => {
      pressed = await d.tung.call.send('POST', deliveryRoutes.deliver(late.request.record.id), {
        version: late.request.v,
      });
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect((pressed as unknown as { statusCode: number }).statusCode).toBe(409);
    expect(reconciliationSchema.parse(reply.json()).requests.map(({ id }) => id)).toEqual([
      first.request.record.id,
    ]);
  });

  it('Race, cancelled by the office meanwhile, over several made-days: the first write wins and the close goes on with the same cash', async () => {
    const { f, d, first, late, other, keyOf, body } = await spreadDay();
    f.at('before', keyOf(BEFORE), async () => {
      const cancelled = await d.w.office.call.send(
        'POST',
        deliveryRoutes.cancel(late.request.record.id),
        { version: late.request.v },
      );
      expect(cancelled.statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(reconciliationSchema.parse(reply.json()).toCollect).toBe(first.request.record.total);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
  });

  it('Race, sent before step 2, into a list no write has made: the close is a 409 and nothing is closed; pressed again it cancels that one too and closes', async () => {
    const { f, d, sendNowOn, keyOf, body } = await spreadDay();
    let sent: Awaited<ReturnType<typeof d.sendNow>> | null = null;
    f.at('after', keyOf(DAY), async () => {
      sent = await sendNowOn(AFTER);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    expect((sent as unknown as { reply: { statusCode: number } }).reply.statusCode).toBe(200);
    const added = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(added).toHaveLength(1);
    expect(reply.json<{ current: { waiting: string[] } }>().current.waiting).toEqual([
      added[0]?.id,
    ]);
    expect(await d.listed()).toEqual([]);

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    expect((await d.requests()).map(({ state }) => state)).toEqual([
      'delivered',
      'cancelled',
      'cancelled',
      'cancelled',
    ]);
  });

  it('Race, sent before the cancel’s write, into a made-day of the window: only what the page named is cancelled, the new request still waits, the close is a 409, and the next press closes the day with it cancelled', async () => {
    const { f, d, late, other, sendNowOn, keyOf, body } = await spreadDay();
    let sent: Awaited<ReturnType<typeof d.sendNow>> | null = null;
    f.at('before', keyOf(BEFORE), async () => {
      sent = await sendNowOn(BEFORE);
    });

    const reply = await d.close(d.tung, body);

    expect((sent as unknown as { reply: { statusCode: number } }).reply.statusCode).toBe(200);
    expect(reply.statusCode).toBe(409);
    const added = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(added).toHaveLength(1);
    expect(reply.json<{ current: { waiting: string[] } }>().current.waiting).toEqual([
      added[0]?.id,
    ]);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
    expect(await d.listed()).toEqual([]);

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    expect((await d.requests()).every(({ state }) => state !== 'waiting')).toBe(true);
  });

  it('Race, sent after step 2: the request stays waiting on the closed day, out of the closed day’s sum; the office can cancel it and the driver can never deliver it', async () => {
    const { f, d, first, sendNowOn, keyOf, body } = await spreadDay();
    f.at('before', d.keys.closedDays, async () => {
      await sendNowOn(AFTER);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(reconciliationSchema.parse(reply.json()).requests.map(({ id }) => id)).toEqual([
      first.request.record.id,
    ]);
    const stays = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(stays).toHaveLength(1);
    expect(madeOn(stays[0].id)).toBe(AFTER);
    const doc = await d.w.requestDoc(stays[0].id);
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(doc.record.id), PHOTO_ASK);
    const delivered = await d.tung.call.send('POST', deliveryRoutes.deliver(doc.record.id), {
      version: doc.v,
    });
    expect(delivered.statusCode).toBe(400);
    expect(JSON.stringify(delivered.json())).toContain(DAY_CLOSED);
    expect(keyOf(AFTER)).toContain(AFTER);
    expect(
      (
        await d.w.office.call.send('POST', deliveryRoutes.cancel(doc.record.id), {
          version: doc.v,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('Race, sent and delivered between steps 2 and 3: the closed day names what it counted and the delivery stands beside it, in another list, delivered and in no closed day', async () => {
    const { f, d, first, sendNowOn, body } = await spreadDay();
    let delivered = '';
    f.at('before', d.keys.closedDays, async () => {
      const { draft } = await sendNowOn(AFTER);
      const sent = await d.w.read(DAY, draft.record.id);
      const todo = await d.w.requestDoc(sent.record.request!.id);
      expect((await deliverWithPhoto(d.tung.call, todo.record.id, todo.v)).statusCode).toBe(200);
      delivered = todo.record.id;
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect((await d.requests()).find(({ id }) => id === delivered)?.state).toBe('delivered');
    expect((await d.listed())[0]?.requests.map(({ id }) => id)).not.toContain(delivered);
  });

  it('Race, moved away before its cancel lands, over several made-days: the first write wins, the close goes on with the same cash and leaves it waiting on its new day', async () => {
    const { f, d, first, late, other, moveDay, keyOf, body } = await spreadDay();
    f.at('before', keyOf(BEFORE), async () => {
      expect((await moveDay(late.request.record.id, late.request.v, AFTER)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    const record = reconciliationSchema.parse(reply.json());
    expect(record.requests.map(({ id }) => id)).toEqual([first.request.record.id]);
    expect(record.toCollect).toBe(first.request.record.total);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['waiting', 'cancelled']);
    expect((await d.w.requestDoc(late.request.record.id)).record.day).toBe(AFTER);
    expect((await d.w.dueOn(AFTER)).map(({ record: one }) => one.id)).toEqual([
      late.request.record.id,
    ]);
    expect(await d.w.closedOn(AFTER)).toEqual({ records: [] });
  });

  it('Race, moved in before step 2: the close is a 409 and nothing is closed; pressed again with the new figures it cancels that one too and closes', async () => {
    const { f, d, sentFor, moveDay, keyOf, body } = await spreadDay();
    const mover = await sentFor(DAY, AFTER);
    f.at('after', keyOf(DAY), async () => {
      expect((await moveDay(mover.request.record.id, mover.request.v, DAY)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(409);
    expect(reply.json<{ current: { waiting: string[] } }>().current.waiting).toEqual([
      mover.request.record.id,
    ]);
    expect(await d.listed()).toEqual([]);
    expect(await stateOf(d, mover)).toBe('waiting');

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    expect(await stateOf(d, mover)).toBe('cancelled');
  });

  it('Race, moved in after step 2: it stays waiting on the closed day, out of the closed day’s sum, seen on the day’s page; it can be moved away or cancelled and is never delivered', async () => {
    const { f, d, first, sentFor, moveDay, body } = await spreadDay();
    const stays = await sentFor(DAY, AFTER);
    const goes = await sentFor(DAY, AFTER);
    f.at('before', d.keys.closedDays, async () => {
      for (const one of [stays, goes]) {
        expect((await moveDay(one.request.record.id, one.request.v, DAY)).statusCode).toBe(200);
      }
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(reconciliationSchema.parse(reply.json()).requests.map(({ id }) => id)).toEqual([
      first.request.record.id,
    ]);
    const onTheDay = (await d.requests()).filter(({ state }) => state === 'waiting');
    expect(onTheDay.map(({ id }) => id)).toEqual([stays, goes].map((one) => one.request.record.id));
    const doc = await d.w.requestDoc(stays.request.record.id);
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(doc.record.id), PHOTO_ASK);
    const delivered = await d.tung.call.send('POST', deliveryRoutes.deliver(doc.record.id), {
      version: doc.v,
    });
    expect(delivered.statusCode).toBe(400);
    expect(JSON.stringify(delivered.json())).toContain(DAY_CLOSED);
    // a closed day does not take another in; a move out of it, to an open day, is allowed, and so is the cancel
    expect((await moveDay(doc.record.id, doc.v, DAY)).statusCode).toBe(400);
    expect((await moveDay(doc.record.id, doc.v, AFTER)).statusCode).toBe(200);
    expect((await d.w.requestDoc(doc.record.id)).record).toMatchObject({
      day: AFTER,
      state: 'waiting',
    });
    const other = await d.w.requestDoc(goes.request.record.id);
    expect(
      (
        await d.w.office.call.send('POST', deliveryRoutes.cancel(other.record.id), {
          version: other.v,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('Race, moved in and delivered between steps 2 and 3: the closed day names what it counted and the delivery stands beside it, delivered and in no closed day, for the page to say', async () => {
    const { f, d, first, sentFor, moveDay, body } = await spreadDay();
    const mover = await sentFor(DAY, AFTER);
    f.at('before', d.keys.closedDays, async () => {
      expect((await moveDay(mover.request.record.id, mover.request.v, DAY)).statusCode).toBe(200);
      const moved = await d.w.requestDoc(mover.request.record.id);
      expect((await deliverWithPhoto(d.tung.call, moved.record.id, moved.v)).statusCode).toBe(200);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(reconciliationSchema.parse(reply.json()).requests.map(({ id }) => id)).toEqual([
      first.request.record.id,
    ]);
    expect(await stateOf(d, mover)).toBe('delivered');
    expect((await d.requests()).find(({ id }) => id === mover.request.record.id)?.day).toBe(DAY);
    expect((await d.listed())[0]?.requests.map(({ id }) => id)).not.toContain(
      mover.request.record.id,
    );
  });

  it('Race, a driver’s Delivered pressed over the old day: the closed day was looked up by the old day, and a move between that look and the write changes the version, so the write is a 409 that carries the new day and delivers nothing; pressed again over it, it is delivered', async () => {
    const { f, d, late, moveDay, keyOf } = await spreadDay();
    const { id } = late.request.record;
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    f.at('before', keyOf(BEFORE), async () => {
      expect((await moveDay(id, late.request.v, AFTER)).statusCode).toBe(200);
    });

    const pressed = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: late.request.v,
    });

    expect(pressed.statusCode).toBe(409);
    const { current } = pressed.json<{ current: { v: string; record: { day: string } } }>();
    expect(current.record.day).toBe(AFTER);
    expect(await stateOf(d, late)).toBe('waiting');
    const again = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: current.v,
    });
    expect(again.statusCode).toBe(200);
    expect(await stateOf(d, late)).toBe('delivered');
  });

  it('Race, closed twice at once, over several made-days: one closed day written once, the other press is answered with it as it stands', async () => {
    const { f, d, body } = await spreadDay();
    let inner: { statusCode: number; json: <T>() => T } | null = null;
    f.at('before', d.keys.closedDays, async () => {
      inner = await d.close(d.tung, body);
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect((inner as unknown as { statusCode: number }).statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    expect(reply.json()).toEqual((inner as unknown as { json: () => unknown }).json());
  });

  it('Race, a stop of the write over several made-days: nothing is cancelled or freed, the day stays open and nothing is entered as saved, and pressed again the day closes', async () => {
    const recorded = recordingActivity();
    const { f, d, late, other, keyOf, body } = await spreadDay({ activity: recorded.client });
    recorded.entries.length = 0;
    f.plan.on = (key) => (key === keyOf(DAY) ? 'throw' : null);

    const stopped = await d.close(d.tung, body);
    f.plan.on = undefined;

    expect(stopped.statusCode).toBe(503);
    expect(await d.listed()).toEqual([]);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['waiting', 'waiting']);
    const closes = recorded.entries.filter(({ action }) => action === 'reconciliation.close');
    expect(closes.filter(({ memo }) => memo.outcome === 'saved')).toEqual([]);
    expect((await d.w.storedOrder(late.order.record.id)).request).not.toBeNull();

    const again = await d.close(d.tung, await d.asked(d.tung, 0));
    expect(again.statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
  });

  it('The close’s writes, over several made-days: one write a made-day that holds a request the page named, none to a list that holds none, and the closed day written last and once', async () => {
    const { f, d, keyOf, body } = await spreadDay();
    const written: string[] = [];
    f.plan.afterPut = (key) => {
      written.push(key);
      return Promise.resolve();
    };

    expect((await d.close(d.tung, body)).statusCode).toBe(200);

    const mine = written.filter(
      (key) => key.includes('.deliveries.') || key.includes('closed-days'),
    );
    expect(mine.slice(0, 2).sort()).toEqual([keyOf(BEFORE), keyOf(DAY)].sort());
    expect(mine.slice(2)).toEqual([d.keys.closedDays]);
    expect(written.filter((key) => key === d.keys.closedDays)).toHaveLength(1);
    expect(written).not.toContain(keyOf(FAR));
  });

  it('The made-days a body names are not all visited: those that hold no waiting request are neither read nor written for the cancel, and the same requests are cancelled', async () => {
    const touched: string[] = [];
    const counted = (client: CStorageClient): CStorageClient => ({
      ...client,
      async putRecord(key, data, ifTag) {
        touched.push(`put ${key}`);
        return await client.putRecord(key, data, ifTag);
      },
      async putRecords(writes) {
        for (const { key } of writes) touched.push(`put ${key}`);
        return await client.putRecords(writes);
      },
      async getRecord(key) {
        touched.push(`get ${key}`);
        return await client.getRecord(key);
      },
    });
    const { d, late, other, keyOf, body } = await spreadDay({ wrap: counted });
    // a page that names a thousand made-days, none of which holds a waiting request
    const empty = Array.from({ length: 40 }, (_, n) =>
      newFiledId('deliveries', addDays(DAY, -3 - n), newId()),
    );
    touched.length = 0;

    const reply = await d.close(d.tung, { ...body, waiting: [...body.waiting, ...empty] });

    expect(reply.statusCode).toBe(200);
    expect([await stateOf(d, late), await stateOf(d, other)]).toEqual(['cancelled', 'cancelled']);
    // no list of those days was asked for, read or written: the writes are the two that held a waiting one
    expect(
      touched.filter((key) => empty.some((id) => key.includes(`.deliveries.${madeOn(id)}.`))),
    ).toEqual([]);
    expect(
      touched.filter((key) => key.startsWith('put ') && key.includes('.deliveries.')).sort(),
    ).toEqual([`put ${keyOf(BEFORE)}`, `put ${keyOf(DAY)}`].sort());
  });

  it('The lists are looked for in one ask of every version and only those that exist are read, 8 side by side, each read held until the test lets it go', async () => {
    const asks: number[] = [];
    const reads: string[] = [];
    /** The reads of the first look, each held on a promise the test releases. */
    const held: (() => void)[] = [];
    // the lists that exist and are to be read: the day before, the day itself and nine days made before
    const MORE = 9;
    const LISTS = MORE + 2;
    let store: CStorageClient | undefined;
    let armed = false;
    let open = 0;
    let most = 0;
    const counted = (client: CStorageClient): CStorageClient => {
      store = client;
      return {
        ...client,
        async tags(names) {
          const lists = names.filter((name) => name.includes('.deliveries.'));
          if (lists.length > 0) asks.push(lists.length);
          return await client.tags(names);
        },
        async getRecord(key) {
          if (!armed || !key.includes('.deliveries.') || reads.length >= LISTS) {
            return await client.getRecord(key);
          }
          reads.push(key);
          open += 1;
          most = Math.max(most, open);
          await new Promise<void>((release) => held.push(release));
          open -= 1;
          return await client.getRecord(key);
        },
      };
    };
    const { d, keyOf, sentOn } = await spreadDay({ wrap: counted });
    const days = [BEFORE, DAY];
    for (let back = 2; back < 2 + MORE; back += 1) {
      days.push(addDays(DAY, -back));
      await sentOn(days[days.length - 1]);
    }
    const body = await d.asked(d.tung, 0);
    // each list is written again as it is, so that its version is no longer the one this process holds
    for (const day of days) {
      const now = (await store!.getRecord(keyOf(day)))!;
      await store!.putRecord(keyOf(day), now.data, now.tag);
    }
    asks.length = 0;
    armed = true;
    const release = () => held.splice(0).forEach((go) => go());

    const closing = d.close(d.tung, body);
    await vi.waitFor(() => expect(held).toHaveLength(8));
    release();
    await vi.waitFor(() => expect(held).toHaveLength(LISTS - 8));
    release();
    expect((await closing).statusCode).toBe(200);

    // the window’s lists are asked in one call of the look, whatever the client cuts it into
    expect(asks[0]).toBe(MADE_DAYS);
    // never a list that is not there, and each that exists is read once
    expect([...reads].sort()).toEqual(days.map(keyOf).sort());
    expect(most).toBe(8);
  }, 60_000);

  it('A driver whose waiting deliveries span more lists than one call of writes takes closes: the cancels land in batches, every request cancelled and every order free', async () => {
    const written: string[][] = [];
    const counted = (client: CStorageClient): CStorageClient => ({
      ...client,
      async putRecords(writes) {
        written.push(writes.map(({ key }) => key));
        return await client.putRecords(writes);
      },
    });
    const { d, sentOwnDay } = await spreadDay({ wrap: counted });
    // a request on each of made-days that, with the days of their orders, are more lists than one call takes
    const waiting = [];
    for (let back = 2; back < 2 + WRITES_PER_CALL / 2 + 1; back += 1) {
      waiting.push(await sentOwnDay(addDays(DAY, -back)));
    }
    const body = await d.asked(d.tung, 0);
    written.length = 0;

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    const cancels = written.filter((keys) => keys.some((key) => key.includes('.deliveries.')));
    expect(cancels.length).toBeGreaterThan(1);
    expect(cancels.every((keys) => keys.length <= WRITES_PER_CALL)).toBe(true);
    for (const one of waiting) expect(await stateOf(d, one)).toBe('cancelled');
    expect(await d.listed()).toHaveLength(1);
    // pressed again, the close is answered as it stands
    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
  }, 120_000);

  it('A close whose second batch of cancels fails enters the cancels of the first batch in the log, and the request stays refused', async () => {
    const recorded = recordingActivity();
    let cancelWrites = 0;
    let armed = false;
    const failing = (client: CStorageClient): CStorageClient => ({
      ...client,
      async putRecords(writes) {
        if (armed && writes.some(({ key }) => key.includes('.deliveries.'))) {
          cancelWrites += 1;
          if (cancelWrites > 1) throw new CStorageError(503, 'down');
        }
        return await client.putRecords(writes);
      },
    });
    const { d, sentOwnDay, late, other } = await spreadDay({
      wrap: failing,
      activity: recorded.client,
    });
    const waiting = [late, other];
    for (let back = 2; back < 2 + WRITES_PER_CALL / 2 + 1; back += 1) {
      waiting.push(await sentOwnDay(addDays(DAY, -back)));
    }
    const body = await d.asked(d.tung, 0);
    recorded.entries.length = 0;
    cancelWrites = 0;
    armed = true;

    const reply = await d.close(d.tung, body);
    armed = false;

    expect(reply.statusCode).toBe(503);
    const cancelled = [];
    for (const one of waiting) {
      if ((await stateOf(d, one)) === 'cancelled') cancelled.push(one);
    }
    expect(cancelled.length).toBeGreaterThan(0);
    expect(cancelled.length).toBeLessThan(waiting.length);
    const entered = recorded.entries
      .filter(({ action }) => action === 'delivery.cancel')
      .map(({ targetId }) => targetId)
      .sort();
    expect(entered).toEqual(cancelled.map((one) => one.request.record.id).sort());
    expect(await d.listed()).toHaveLength(0);
  }, 120_000);
});

describe('the close records the cash', () => {
  it('records each delivered note’s total as a cash payment on its order, on the driver’s day, by the closer and from the note, so that the order reads paid; a request cancelled by the close records none, and each payment is entered beside the close as the close’s', async () => {
    const recorded = recordingActivity();
    const d = await dayEnd({ activity: recorded.client });
    const done = await d.deliver();
    const waiting = await d.sentTo();
    recorded.entries.length = 0;

    const reply = await d.close(d.tung, await d.asked(d.tung, 0));

    expect(reply.statusCode).toBe(200);
    const paid = await d.w.storedOrder(done.order.record.id);
    expect(paid.payments).toHaveLength(1);
    expect(paid.payments?.[0]).toMatchObject({
      amount: done.request.record.total,
      day: DAY,
      method: 'cash',
      by: { code: 'OFFICE' },
      from: { id: done.request.record.id, number: done.request.record.number },
    });
    expect(paid.payments?.[0]).not.toHaveProperty('cancelled');
    expect((await d.w.storedOrder(waiting.order.record.id)).payments).toBeUndefined();
    const entry = recorded.entries.find(({ action }) => action === 'order.payment');
    expect(entry).toMatchObject({
      targetId: done.order.record.id,
      memo: { byClose: true, outcome: 'saved' },
    });
    expect(recorded.entries.filter(({ action }) => action === 'order.payment')).toHaveLength(1);
  });

  it('records what is missing when the close is pressed again over a day closed already, once, and never again a payment the office cancelled or on an order holding the most', async () => {
    const recorded = recordingActivity();
    const d = await dayEnd({ activity: recorded.client });
    const one = await d.deliver();
    const two = await d.deliver();
    const body = await d.asked(d.tung, 0);
    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    const heldBy = async (id: string) => (await d.w.storedOrder(id)).payments ?? [];
    const [kept] = await heldBy(one.order.record.id);
    // a day closed before payments were recorded: one order holds none, the other's was cancelled by the office
    await d.w.alterOrder(one.order.record.id, { payments: undefined });
    await d.w.alterOrder(two.order.record.id, {
      payments: (await heldBy(two.order.record.id)).map((payment) => ({
        ...payment,
        cancelled: { at: 1, by: payment.by },
      })),
    });
    recorded.entries.length = 0;

    const again = await d.close(d.tung, body);

    expect(again.statusCode).toBe(200);
    expect(await heldBy(one.order.record.id)).toHaveLength(1);
    expect((await heldBy(one.order.record.id))[0]?.from?.id).toBe(kept?.from?.id);
    expect(await heldBy(two.order.record.id)).toHaveLength(1);
    expect((await heldBy(two.order.record.id))[0]).toHaveProperty('cancelled');
    expect(recorded.entries.map(({ action }) => action)).toEqual([
      'reconciliation.close',
      'order.payment',
    ]);
    // pressed once more, nothing is missing: nothing is written or entered
    recorded.entries.length = 0;
    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    expect(await heldBy(one.order.record.id)).toHaveLength(1);
    expect(recorded.entries).toEqual([]);
  });

  it('leaves an order that holds the most payments as it is, and one the day’s list no longer holds', async () => {
    const d = await dayEnd();
    const full = await d.deliver();
    const gone = await d.deliver();
    await d.w.alterOrder(full.order.record.id, {
      payments: Array.from({ length: 40 }, () => ({
        id: newId(),
        amount: 1,
        day: DAY,
        method: 'cash',
        by: { id: null, code: null, name: 'root' },
        at: 1,
      })),
    });
    await d.w.alterOrder(gone.order.record.id, null);

    const reply = await d.close(d.tung, await d.asked(d.tung, 0));

    expect(reply.statusCode).toBe(200);
    expect((await d.w.storedOrder(full.order.record.id)).payments).toHaveLength(40);
  });

  it('enters nothing for a press that found the cash recorded and lost the write of the closed day', async () => {
    const recorded = recordingActivity();
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap, activity: recorded.client });
    await d.deliver();
    const body = await d.asked(d.tung, 0);
    // a first press stops at the closed day's write, after the cash was recorded
    f.plan.on = (key) => (key === d.keys.closedDays ? 'throw' : null);
    expect((await d.close(d.tung, body)).statusCode).toBe(503);
    f.plan.on = undefined;
    recorded.entries.length = 0;
    f.at('before', d.keys.closedDays, async () => {
      expect((await d.close(d.tung, body)).statusCode).toBe(200);
      recorded.entries.length = 0;
    });

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(200);
    expect(recorded.entries).toEqual([]);
  });
});

describe('A company that turned reconciling off', () => {
  /** The company's switch as its root saved it. */
  const switchTo = (d: Awaited<ReturnType<typeof dayEnd>>, reconcile: boolean) =>
    putPart(d.w.t.client, d.w.t.id, 'config', { ...startingConfig('Acme'), reconcile });

  it('reconcile-toggle#1: refuses a close, 400 reconcile-off: nothing cancelled, no payment, no closed day, no entry; a person without the right is still 403; on again, the close closes', async () => {
    const recorded = recordingActivity();
    const d = await dayEnd({ activity: recorded.client });
    const done = await d.deliver();
    const waiting = await d.sentTo();
    const body = await d.asked(d.tung, 0);
    const paidBefore = (await d.w.read(DAY, done.order.record.id)).record;
    await switchTo(d, false);
    recorded.entries.length = 0;

    const reply = await d.close(d.tung, body);

    expect(reply.statusCode).toBe(400);
    expect(reply.json<{ details: string }>().details).toBe(RECONCILE_OFF);
    expect((await d.close(d.tung, body, d.w.viewer.call)).statusCode).toBe(403);
    expect((await d.w.requestDoc(waiting.request.record.id)).record.state).toBe('waiting');
    expect((await d.w.read(DAY, done.order.record.id)).record).toEqual(paidBefore);
    expect(await d.listed()).toEqual([]);
    // the refused presses are entered as refused, with nothing saved and no entry beside them
    expect(recorded.entries.map(({ action, memo }) => [action, memo])).toEqual([
      ['reconciliation.close', expect.objectContaining({ outcome: 'refused' })],
      ['reconciliation.close', expect.objectContaining({ outcome: 'refused' })],
    ]);

    await switchTo(d, true);

    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
  });

  it('reconcile-toggle#1: a day closed before the switch went off stays closed: a send to its driver is day-closed, and its copy is served off and on', async () => {
    const d = await dayEnd();
    await d.deliver();
    const record = await d.closed(d.tung, 7);
    const draft = await d.w.made();

    await switchTo(d, false);

    const refused = await d.w.office.call.send(
      'POST',
      orderRoutes.confirm(draft.record.id),
      d.w.sendBody(draft, d.tung),
    );
    expect(refused.statusCode).toBe(400);
    expect(JSON.stringify(refused.json())).toContain(DAY_CLOSED);
    expect(await d.listed()).toEqual([record]);
    await switchTo(d, true);
    expect(await d.listed()).toEqual([record]);
  });
});

describe('the close counts what is left after payments by hand', () => {
  /** A day's end with a cashier who records payments, and the close's cash as the page would ask it. */
  async function paidDay(options: Parameters<typeof dayEnd>[0] = {}) {
    const d = await dayEnd(options);
    const cashier = await d.w.t.staff('CASHIER', {
      department: { 'orders.canView': true, 'prices.canView': true, 'payments.canEdit': true },
    });
    const pay = async (order: { record: { id: string } }, amount: number, id = newId()) => {
      const reply = await cashier.call.send('POST', orderRoutes.payments(order.record.id), {
        id,
        amount,
        day: DAY,
        method: 'transfer',
      });
      expect(reply.statusCode).toBe(200);
      return id;
    };
    const unpay = async (order: { record: { id: string } }, id: string) =>
      expect(
        (await cashier.call.send('POST', orderRoutes.paymentCancel(order.record.id, id), {}))
          .statusCode,
      ).toBe(200);
    const taken = async (order: { record: { id: string } }) =>
      (await d.w.storedOrder(order.record.id)).payments ?? [];
    return { ...d, pay, unpay, taken };
  }

  it('closes a part-prepaid note for what is left and a whole-prepaid one for nothing, never past the order’s total', async () => {
    const d = await paidDay();
    const part = await d.deliver();
    const whole = await d.deliver();
    const total = part.request.record.total!;
    await d.pay(part.order, total - 1000);
    await d.pay(whole.order, total);

    const body = await d.asked(d.tung, 1000);
    expect(body.shown).toBe(1000);
    const record = reconciliationSchema.parse((await d.close(d.tung, body)).json());

    expect(record).toMatchObject({ toCollect: 1000, difference: 0 });
    expect(record.requests.map(({ collect }) => collect)).toEqual([1000, 0]);
    expect((await d.taken(part.order)).map(({ amount }) => amount)).toEqual([total - 1000, 1000]);
    expect((await d.taken(whole.order)).map(({ amount }) => amount)).toEqual([total]);
  });

  it('pressed again records from the closed day’s own figures, never today’s notes: after a later payment and after a cancel', async () => {
    const d = await paidDay();
    const done = await d.deliver();
    const total = done.request.record.total!;
    const first = await d.pay(done.order, 1000);
    const body = await d.asked(d.tung, total - 1000);
    const closed = await d.close(d.tung, body);
    expect(closed.statusCode).toBe(200);

    // the payment by hand cancelled after the close: the closed day stands, the order reads what is left
    await d.unpay(done.order, first);
    const again = await d.close(d.tung, body);
    expect(again.json()).toEqual(closed.json());
    expect((await d.taken(done.order)).filter((one) => !one.cancelled)).toMatchObject([
      { amount: total - 1000 },
    ]);
    expect((await d.w.requestDoc(done.request.record.id)).record.collect).toBe(total - 1000);

    // a later payment moves no note and the press again adds nothing
    await d.pay(done.order, 500);
    expect((await d.close(d.tung, body)).statusCode).toBe(200);
    expect(await d.taken(done.order)).toHaveLength(3);
    expect((await d.w.requestDoc(done.request.record.id)).record.collect).toBe(total - 1000);
  });

  it('refuses a close whose sum a payment moved before the press, then closes with the new figures; a page that sends none is not compared', async () => {
    const d = await paidDay();
    const done = await d.deliver();
    const total = done.request.record.total!;
    const body = await d.asked(d.tung, total);
    await d.pay(done.order, 1000);

    const refused = await d.close(d.tung, body);

    expect(refused.statusCode).toBe(409);
    expect(await d.listed()).toEqual([]);
    expect(await d.taken(done.order)).toHaveLength(1);
    const { shown: _none, ...old } = body;
    expect((await d.close(d.tung, old)).statusCode).toBe(200);
    expect((await d.listed())[0]).toMatchObject({ toCollect: total - 1000, difference: 1000 });
  });

  it('refuses a close a payment lands in, between the cancels and the count or between the count and the record, then closes', async () => {
    for (const when of ['count', 'record'] as const) {
      const f = flaky();
      const d = await paidDay({ wrap: f.wrap });
      const done = await d.deliver();
      const total = done.request.record.total!;
      if (when === 'count') await d.sentTo();
      const orders = d.w.t.keys.orders(DAY);
      const body = await d.asked(d.tung, total);
      f.at(
        when === 'count' ? 'after' : 'before',
        when === 'count' ? d.keys.deliveries : orders,
        () => d.pay(done.order, 1000),
      );

      const refused = await d.close(d.tung, body);
      f.plan.afterPut = undefined;
      f.plan.beforePut = undefined;

      expect(refused.statusCode, when).toBe(409);
      expect(await d.listed(), when).toEqual([]);
      expect(await d.taken(done.order), when).toHaveLength(1);
      const closed = await d.closed(d.tung, total - 1000);
      expect(closed, when).toMatchObject({ toCollect: total - 1000, difference: 0 });
    }
  });
});
