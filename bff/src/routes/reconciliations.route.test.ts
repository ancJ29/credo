import {
  closeRequestFor,
  deliveryRoutes,
  driverDay,
  gapOf,
  orderRoutes,
  reconciliationRoutes,
  reconciliationSchema,
  type StoredDeliveries,
  TOTAL_MAX,
} from '@credo/shared';
import { CLOSED_DAY_KIND, CStorageError, type CStorageClient, newestOf } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';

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
  } = {};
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
      // the write landed and its answer was lost
      if (what === 'lost') throw new CStorageError(503, 'answer lost');
      return saved;
    },
  });
  return { plan, wrap };
}

/** A tenant with its office, a viewer, two drivers who sign in, and the calls a day's end makes. */
async function dayEnd(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const nam = await w.t.staff('DRV-T', { department: { 'deliveries.canDeliver': true } });
  const sentTo = async (driver = tung, over: object = {}) => {
    const sent = await w.confirmed(await w.made(over), driver);
    const request = await w.requestDoc(DAY, sent.record.request!.id, driver.call);
    return { order: sent, request };
  };
  const deliver = async (driver = tung, over: object = {}) => {
    const todo = await sentTo(driver, over);
    const reply = await deliverWithPhoto(driver.call, todo.request.record.id, todo.request.v);
    expect(reply.statusCode).toBe(200);
    return todo;
  };
  /** The day's requests as the office reads them. */
  const requests = async () => (await w.deliveriesOn(DAY)).records.map(({ record }) => record);
  /** The close a page makes of a driver's day as it now is. */
  const asked = async (driver: typeof tung, handedIn: number) =>
    closeRequestFor(driverDay(await requests(), driver.employee.id), handedIn);
  const close = (
    driver: typeof tung,
    body: unknown,
    call: { send: typeof w.office.call.send } = w.office.call,
    day = DAY,
  ) => call.send('POST', reconciliationRoutes.close(day, driver.employee.id), body);
  const closed = async (driver = tung, handedIn = 0) => {
    const reply = await close(driver, await asked(driver, handedIn));
    expect(reply.statusCode).toBe(200);
    // As the day's list keeps it: the close's own answer is the record before it is stamped.
    return {
      ...reconciliationSchema.parse(reply.json()),
      schemaVersion: newestOf(CLOSED_DAY_KIND),
    };
  };
  const listed = async (call: { get: typeof w.office.call.get } = w.office.call) =>
    (await w.deliveriesOn(DAY, call)).closed.map(({ record }) => record);
  return { w, tung, nam, sentTo, deliver, requests, asked, close, closed, listed };
}

describe('Row 1: the closed days', () => {
  it('A day’s closed days are in the day’s copy, each as it was closed, beside every request of the day', async () => {
    const d = await dayEnd();
    await d.deliver(d.nam);
    const first = await d.closed(d.nam, 1);
    await d.deliver(d.tung);
    const closed = [first, await d.closed(d.tung, 2)];

    expect(await d.listed(d.tung.call)).toEqual(closed);
    expect(await d.requests()).toHaveLength(2);
  });
});

describe('Rows 4, 11 and 12: the close', () => {
  it('Close the day writes one closed day: the delivered requests it covers, their sum made from the records, the cash as typed, the difference, who closed it and the BFF’s clock; the requests still waiting are cancelled and their orders freed to send again', async () => {
    const d = await dayEnd();
    const first = await d.deliver();
    const second = await d.deliver();
    const waiting = await d.sentTo();
    await d.deliver(d.nam);
    const total = first.request.record.total + second.request.record.total;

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
    expect(await d.listed()).toEqual([{ ...record, schemaVersion: newestOf(CLOSED_DAY_KIND) }]);
    // the waiting request is cancelled, its order is confirmed with none and offers to send again
    expect((await d.w.requestDoc(DAY, waiting.request.record.id)).record.state).toBe('cancelled');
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
    expect(entries).toHaveLength(1);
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
    expect(again?.requests.reduce((sum, one) => sum + one.total, 0)).toBe(after.toCollect);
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
    const left = await d.w.requestDoc(DAY, waiting.request.record.id, d.w.t.rootCall);
    expect(left.record.state).toBe('waiting');
    expect(await d.listed(d.w.t.rootCall)).toEqual([]);
  });

  it('A driver whose only request was cancelled closes with nothing to collect and 0', async () => {
    const d = await dayEnd();
    const todo = await d.sentTo();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, todo.request.record.id), {
      version: todo.request.v,
    });

    const reply = await d.close(d.tung, await d.asked(d.tung, 0));

    expect(reconciliationSchema.parse(reply.json())).toMatchObject({ requests: [], toCollect: 0 });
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
    const key = d.w.t.keys.deliveries(DAY);
    const stored = (await d.w.t.client.getRecord(key))!;
    const { records } = stored.data as StoredDeliveries;
    const of = (id: string) => records.find(({ record }) => record.id === id)!;
    const big = { ...of(todo.request.record.id).record, total: TOTAL_MAX };
    const heavier = [
      { v: newVersion(), record: big },
      { v: newVersion(), record: { ...big, id: newId(), number: 'GH-90999' } },
      of(waiting.request.record.id),
    ];
    await d.w.t.client.putRecord(key, { records: heavier, closed: [] }, stored.tag);
    const heavy = await d.asked(d.tung, 0);
    expect((await d.close(d.tung, heavy)).statusCode).toBe(400);
    expect((await d.w.requestDoc(DAY, waiting.request.record.id)).record.state).toBe('waiting');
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
      orderRoutes.confirm(DAY, draft.record.id),
      d.w.sendBody(draft, d.tung),
    );
    expect(refused.statusCode).toBe(400);
    expect(JSON.stringify(refused.json())).toContain('not closed');
    // the other driver, and the same driver on another day, are sent as before
    expect(
      (
        await d.w.office.call.send(
          'POST',
          orderRoutes.confirm(DAY, draft.record.id),
          d.w.sendBody(draft, d.nam),
        )
      ).statusCode,
    ).toBe(200);
    const later = await d.w.made();
    expect(
      (
        await d.w.office.call.send(
          'POST',
          orderRoutes.confirm(DAY, later.record.id),
          d.w.sendBody(later, d.tung, { day: '2026-10-29' }),
        )
      ).statusCode,
    ).toBe(200);
    // sending again a cancelled request's order is refused the same way
    const cancelled = await d.sentTo(d.nam);
    await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, cancelled.request.record.id), {
      version: cancelled.request.v,
    });
    const order = await d.w.read(DAY, cancelled.order.record.id);
    const sendAgain = await d.w.office.call.send(
      'POST',
      orderRoutes.send(DAY, order.record.id),
      d.w.sendBody(order, d.tung),
    );
    expect(sendAgain.statusCode).toBe(400);
  });
});

describe('Row 6: who may close', () => {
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
    const request = await d.w.requestDoc(DAY, waiting.request.record.id, d.tung.call);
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
    expect((await d.w.requestDoc(DAY, waiting.request.record.id)).record.state).toBe('waiting');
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

describe('Row 16: the close’s writes', () => {
  it('is one write of the day: the waiting requests cancelled and the closed day added together, so a write that fails leaves the day as it was and the same close goes through after it', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    await d.sentTo();
    await d.sentTo();
    const body = await d.asked(d.tung, 0);
    const before = await d.w.deliveriesOn(DAY);
    const writes: string[] = [];
    f.plan.on = (key) => {
      writes.push(key);
      return 'throw';
    };

    const stopped = await d.close(d.tung, body);

    expect(stopped.statusCode).toBe(503);
    expect(await d.w.deliveriesOn(DAY)).toEqual(before);
    writes.length = 0;
    f.plan.on = (key) => {
      writes.push(key);
      return null;
    };
    const reply = await d.close(d.tung, body);
    f.plan.on = undefined;
    expect(reply.statusCode).toBe(200);
    // the day once, then the waiting requests' orders freed
    expect(writes.filter((key) => key === d.w.t.keys.deliveries(DAY))).toHaveLength(1);
    expect(writes).toHaveLength(2);
    expect((await d.requests()).map((one) => one.state)).toEqual([
      'delivered',
      'cancelled',
      'cancelled',
    ]);
    expect(await d.listed()).toHaveLength(1);
  });

  it('A day that moves at every try closes nothing, and a close whose answer was lost is the close', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    const body = await d.asked(d.tung, 3);
    f.plan.on = (key) => (key.includes('.deliveries.') ? 'moved' : null);
    expect((await d.close(d.tung, body)).statusCode).toBe(503);
    f.plan.on = undefined;
    expect(await d.listed()).toEqual([]);

    f.plan.on = (key) => (key.includes('.deliveries.') ? 'lost' : null);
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
    const days = [await d.w.ordersOn(DAY), await d.w.deliveriesOn(DAY)];

    const again = await d.close(d.tung, body);

    expect([first.statusCode, again.statusCode]).toEqual([200, 200]);
    // the first answer is the record as made; the second, the one the list holds, stamped with its form
    expect(again.json()).toEqual({ ...first.json(), schemaVersion: newestOf(CLOSED_DAY_KIND) });
    for (const other of [
      { ...body, handedIn: 4 },
      { ...body, delivered: [] },
    ]) {
      expect((await d.close(d.tung, other)).statusCode).toBe(409);
    }
    expect([await d.w.ordersOn(DAY), await d.w.deliveriesOn(DAY)]).toEqual(days);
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

  it('A request sent as its driver’s day is closed is never in the closed day: the confirm is refused, and its order, which names none that is there, is sent again', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    await d.deliver();
    const body = await d.asked(d.tung, 0);
    const draft = await d.w.made();
    // the day is closed between the confirm's check and its request's write
    let closing: Promise<unknown> | null = null;
    f.plan.beforePut = async (key) => {
      if (!key.includes('.orders.') || closing) return;
      closing = d.close(d.tung, body);
      await closing;
    };

    const confirm = orderRoutes.confirm(DAY, draft.record.id);
    const reply = await d.w.office.call.send('POST', confirm, d.w.sendBody(draft, d.tung));
    f.plan.beforePut = undefined;

    expect(reply.statusCode).toBe(400);
    expect(await d.requests()).toHaveLength(1);
    const order = await d.w.read(DAY, draft.record.id);
    expect(order.record).toMatchObject({ state: 'confirmed', request: null });
    const again = await d.w.office.call.send(
      'POST',
      orderRoutes.send(DAY, draft.record.id),
      d.w.sendBody(order, d.nam),
    );
    expect(again.statusCode).toBe(200);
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

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);
    f.plan.on = undefined;

    expect(writes).toBe(1);
    const stored = (await d.w.ordersOn(DAY)).records;
    expect(stored.map(({ record }) => [record.state, record.request])).toEqual(
      waiting.map(() => ['confirmed', null]),
    );
  });

  it('A stop after the day is closed leaves its orders naming cancelled requests, which read as having none', async () => {
    const f = flaky();
    const d = await dayEnd({ wrap: f.wrap });
    const waiting = await d.sentTo();
    f.plan.on = (key) => (key.includes('.orders.') ? 'throw' : null);

    const stopped = await d.close(d.tung, await d.asked(d.tung, 0));
    f.plan.on = undefined;

    expect(stopped.statusCode).toBe(200);
    expect(await d.listed()).toHaveLength(1);
    expect((await d.w.storedOrder(waiting.order.record.id)).request).not.toBeNull();
    expect((await d.w.requestDoc(DAY, waiting.request.record.id)).record.state).toBe('cancelled');
    expect((await d.w.read(DAY, waiting.order.record.id)).record.request).toBeNull();
  });

  it('An order that no longer names the request is left as it is when the request is cancelled', async () => {
    const d = await dayEnd();
    const waiting = await d.sentTo();
    await d.w.alterOrder(waiting.order.record.id, { request: null });
    const elsewhere = await d.w.ordersOn(DAY);

    expect((await d.close(d.tung, await d.asked(d.tung, 0))).statusCode).toBe(200);

    expect((await d.w.requestDoc(DAY, waiting.request.record.id)).record.state).toBe('cancelled');
    expect(await d.w.ordersOn(DAY)).toEqual(elsewhere);
  });
});
