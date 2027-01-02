import {
  type ActivityEntry,
  addDays,
  CHANGE_DRIVER_OFF,
  closeRequestFor,
  DAY_CLOSED,
  deliveryDocSchema,
  deliveryRoutes,
  driverDay,
  employeeRoutes,
  newFiledId,
  orderActOf,
  type PermissionId,
  type ReadEntry,
  reconciliationRoutes,
  ROUTES,
  roundRoutes,
  savedDeliverySchema,
  startingConfig,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { newId } from '../ids';
import { readFlowAndPresses } from '../records/flow';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { personCalls } from '../../tests/staff';

/** As it is, but a test may run something between a route's first read of a note and its write. */
vi.mock('../records/flow', async (importOriginal) => {
  const real = await importOriginal<typeof import('../records/flow')>();
  return { ...real, readFlowAndPresses: vi.fn(real.readFlowAndPresses) };
});

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const NEXT = addDays(DAY, 1);
const DELIVERS = { department: { 'deliveries.canDeliver': true } } as const;

/** A tenant with the change of driver on (off with `on: false`), its office, and two drivers who sign in. */
async function changingTenant({ on = true } = {}) {
  const logged: ActivityEntry[] = [];
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  if (on) {
    await putPart(w.t.client, w.t.id, 'config', { ...startingConfig('Acme'), changeDriver: true });
  }
  const tung = await w.t.staff('DRV-S', DELIVERS);
  const nam = await w.t.staff('DRV-T', DELIVERS);
  const sentFor = async (day = DAY, driver = tung) => {
    const order = await w.confirmed(await w.made(), driver, { day });
    return { order, request: await w.requestDoc(order.record.request!.id) };
  };
  type Call = typeof w.office.call;
  const change = (id: string, version: string, driverId: string, call: Call = w.office.call) =>
    call.send('POST', deliveryRoutes.driver(id), { version, driverId });
  const changeDay = (
    notes: string[],
    day = DAY,
    call: Call = w.office.call,
    from = tung,
    to = nam,
  ) =>
    call.send('POST', roundRoutes.driver(day), {
      driver: from.employee.id,
      to: to.employee.id,
      notes,
    });
  const closeDay = async (day: string, driver: typeof tung) => {
    const notes = (await w.dueOn(day)).map((one) => one.record);
    const reply = await w.office.call.send(
      'POST',
      reconciliationRoutes.close(day, driver.employee.id),
      closeRequestFor(driverDay(notes, driver.employee.id)),
    );
    expect(reply.statusCode).toBe(200);
  };
  const written = () =>
    logged.filter((one) => one.action === 'delivery.driver' && one.memo.outcome === 'saved');
  return { w, tung, nam, sentFor, change, changeDay, closeDay, written };
}

describe('An act on a note by a person who is not sent it: one right alone, no right to see notes or orders', () => {
  /** A note of a driver's, and a person who holds `held` and nothing else. */
  async function lone(held: PermissionId) {
    const d = await changingTenant();
    const todo = await d.sentFor();
    const other = await d.w.t.staff('ONE-RIGHT', { department: { [held]: true } });
    return { d, other, ...todo.request, id: todo.request.record.id };
  }

  it('moves its step: a 403 that carries no record, and nothing is written', async () => {
    const { d, other, id, v } = await lone('deliveries.canEdit');

    const reply = await other.call.send('POST', deliveryRoutes.status(id), {
      version: v,
      status: 'left',
    });

    expect(reply.statusCode).toBe(403);
    expect(reply.body).not.toContain(id);
    expect((await d.w.requestDoc(id)).v).toBe(v);
  });

  it('cancels it where the company’s rules refuse: the 409 keeps its reason', async () => {
    const { d, other, id, v } = await lone('deliveries.canDelete');
    const real = vi.mocked(readFlowAndPresses).getMockImplementation()!;
    // a rule that takes the order where no button leads
    vi.mocked(readFlowAndPresses).mockImplementationOnce(async (storage) => {
      const rules = await real(storage);
      const when = { kind: 'request', status: 'cancelled' };
      const then = { link: 'order', status: 'fulfilled' };
      return { ...rules, flow: { ...rules.flow, rules: [{ key: 'r', when, then }] } };
    });

    const reply = await other.call.send('POST', deliveryRoutes.cancel(id), { version: v });

    expect(reply.statusCode).toBe(409);
    expect(reply.json()).toMatchObject({ details: 'flow:no-button' });
    expect(reply.body).not.toContain(id);
    expect((await d.w.requestDoc(id)).v).toBe(v);
  });

  it.each<[string, PermissionId, (id: string) => string, (to: string) => object]>([
    ['cancels it', 'deliveries.canDelete', deliveryRoutes.cancel, () => ({})],
    ['changes its day', 'orders.canEdit', deliveryRoutes.day, () => ({ day: NEXT })],
    ['changes its driver', 'orders.canEdit', deliveryRoutes.driver, (driverId) => ({ driverId })],
    [
      'writes its memo',
      'orders.canEdit',
      deliveryRoutes.driverNote,
      () => ({ driverNote: 'Gate 2' }),
    ],
    [
      'pins its address',
      'orders.canEdit',
      deliveryRoutes.point,
      () => ({ point: { lat: 10.7, lng: 106.6 } }),
    ],
    ['writes its own values', 'orders.canEdit', deliveryRoutes.fields, () => ({ extra: { a: 1 } })],
  ])('%s, as before: it is written, and answered with no record', async (_, held, route, body) => {
    const { d, other, id, v } = await lone(held);
    const send = (version: string) =>
      other.call.send('POST', route(id), { version, ...body(d.nam.employee.id) });

    const met = await send(newId());
    expect(met.statusCode).toBe(409);
    expect(met.json()).toHaveProperty('current', null);
    expect(met.body).not.toContain(id);

    const reply = await send(v);

    expect(reply.statusCode).toBe(200);
    expect(reply.json()).toBeNull();
    expect((await d.w.requestDoc(id)).v).not.toBe(v);
  });

  it('is answered whole where it is her own note, and so is a 409 of an old version', async () => {
    const d = await changingTenant();
    const own = await d.w.t.staff('OWN-NOTE', {
      department: { 'deliveries.canDeliver': true, 'orders.canEdit': true },
    });
    const { request } = await d.sentFor(DAY, own);
    const { id } = request.record;
    // she sees no orders, so the prices are kept from her, as in every answer to her
    const unpriced = (record: typeof request.record) => ({
      ...record,
      lines: record.lines.map(({ price: _price, amount: _amount, ...line }) => line),
    });
    const send = (version: string) =>
      own.call.send('POST', deliveryRoutes.driverNote(id), { version, driverNote: 'Gate 2' });

    // a refusal that is no conflict stays as it is
    const bad = await own.call.send('POST', deliveryRoutes.driverNote(id), { version: request.v });
    expect(bad.statusCode).toBe(400);

    const met = await send(newId());
    expect(met.statusCode).toBe(409);
    expect(met.json()).toMatchObject({
      current: { v: request.v, record: unpriced(request.record) },
    });

    const reply = await send(request.v);

    expect(reply.statusCode).toBe(200);
    const saved = await d.w.requestDoc(id);
    expect(saved.record.driver.id).toBe(own.employee.id);
    expect(reply.json()).toMatchObject({ v: saved.v, record: unpriced(saved.record) });
  });
});

describe('A waiting delivery given to another driver', () => {
  it('as its driver moves its step: the move is a 403 that carries no record of the note', async () => {
    const d = await changingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const real = vi.mocked(readFlowAndPresses).getMockImplementation()!;
    // the office gives the note away after the move has read it and found it its driver's
    vi.mocked(readFlowAndPresses).mockImplementationOnce(async (storage) => {
      expect((await d.change(id, todo.request.v, d.nam.employee.id)).statusCode).toBe(200);
      return await real(storage);
    });

    const reply = await d.tung.call.send('POST', deliveryRoutes.status(id), {
      version: todo.request.v,
      status: 'left',
    });

    expect(reply.statusCode).toBe(403);
    expect(reply.body).not.toContain(id);
    expect(reply.json()).not.toHaveProperty('current');
  });

  it('takes the mark of a change off, one note or a driver’s day: all of it is new to them', async () => {
    const d = await changingTenant();
    for (const give of [
      (id: string, v: string) => d.change(id, v, d.nam.employee.id),
      (id: string) => d.changeDay([id], NEXT),
    ]) {
      const todo = await d.sentFor();
      const { id } = todo.request.record;
      await d.w.office.call.send('POST', deliveryRoutes.day(id), {
        version: todo.request.v,
        day: NEXT,
      });
      const marked = await d.w.requestDoc(id);
      expect(marked.record).toHaveProperty('corrected');

      expect((await give(id, marked.v)).statusCode).toBe(200);

      const after = (await d.w.requestDoc(id)).record;
      expect(after.driver.id).toBe(d.nam.employee.id);
      expect(after).not.toHaveProperty('corrected');
    }
  });

  it('changes the driver alone, set off or not, is entered with the new name, and the same driver again writes nothing', async () => {
    const d = await changingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const set = savedDeliverySchema.parse(
      (
        await d.tung.call.send('POST', deliveryRoutes.status(id), {
          version: todo.request.v,
          status: 'left',
        })
      ).json(),
    );
    const orderBefore = await d.w.storedOrder(todo.order.record.id);
    const before = (await d.w.requestDoc(id)).record;

    const reply = await d.change(id, set.v, d.nam.employee.id);

    expect(reply.statusCode).toBe(200);
    const saved = savedDeliverySchema.parse(reply.json());
    expect(saved.record).toEqual({ ...before, driver: saved.record.driver });
    expect(saved.record.driver.id).toBe(d.nam.employee.id);
    expect(saved.order).toBeNull();
    expect(await d.w.storedOrder(todo.order.record.id)).toEqual(orderBefore);
    expect((await d.w.read(DAY, todo.order.record.id)).record.request?.driver.id).toBe(
      d.nam.employee.id,
    );
    expect(d.written()).toHaveLength(1);
    const [entry] = d.written();
    expect(
      orderActOf({ ...entry, id: 'e', createdAt: '2026-10-28T00:00:00.000Z' } as ReadEntry),
    ).toMatchObject({ to: saved.record.driver.name, toId: d.nam.employee.id });

    const again = await d.change(id, set.v, d.nam.employee.id);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ v: saved.v });
    expect(d.written()).toHaveLength(1);
  });

  it('takes the old driver’s presses away and gives them to the new one, and the fulfilled order names the new driver', async () => {
    const d = await changingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const saved = savedDeliverySchema.parse(
      (await d.change(id, todo.request.v, d.nam.employee.id)).json(),
    );
    const version = saved.v;
    for (const [route, body] of [
      [deliveryRoutes.photoAddress(id), PHOTO_ASK],
      [deliveryRoutes.deliver(id), { version }],
      [deliveryRoutes.fail(id), { version, reason: 'Khách vắng' }],
    ] as const) {
      expect((await d.tung.call.send('POST', route, body)).statusCode).toBe(403);
    }
    await d.nam.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const done = await d.nam.call.send('POST', deliveryRoutes.deliver(id), { version });
    expect(done.statusCode).toBe(200);
    expect(await d.w.storedOrder(todo.order.record.id)).toMatchObject({
      state: 'fulfilled',
      request: { id, driver: { id: d.nam.employee.id } },
    });
  });

  it('refuses a delivered, a cancelled and a stale version, with it as it is now', async () => {
    const d = await changingTenant();
    const delivered = await d.sentFor();
    const { id } = delivered.request.record;
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    await d.tung.call.send('POST', deliveryRoutes.deliver(id), { version: delivered.request.v });
    const cancelled = await d.sentFor();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(cancelled.request.record.id), {
      version: cancelled.request.v,
    });
    const moved = await d.sentFor();
    await d.w.office.call.send('POST', deliveryRoutes.day(moved.request.record.id), {
      version: moved.request.v,
      day: NEXT,
    });
    for (const { request } of [delivered, cancelled, moved]) {
      const reply = await d.change(request.record.id, request.v, d.nam.employee.id);
      expect(reply.statusCode).toBe(409);
      expect(
        deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).record.driver.id,
      ).toBe(d.tung.employee.id);
    }
    expect(d.written()).toEqual([]);
  });

  it('refuses a person who may not deliver, a locked one and an unknown id, and a closed day of the new driver but not of the old', async () => {
    const d = await changingTenant();
    const theirs = await d.sentFor(NEXT, d.nam);
    const other = await d.sentFor(DAY);
    const todo = await d.sentFor(NEXT);
    const { id } = todo.request.record;
    const locked = await d.w.t.staff('DRV-L', DELIVERS);
    const archived = await d.w.t.rootCall.send('POST', employeeRoutes.archive(locked.employee.id), {
      version: (await personCalls.doc(d.w.t.rootCall, locked.employee.id)).version,
    });
    expect(archived.statusCode).toBe(200);
    for (const who of [d.w.someone.employee.id, locked.employee.id, '01JGZ8Y5T0000000000000000A']) {
      expect((await d.change(id, todo.request.v, who)).statusCode).toBe(400);
    }
    await d.closeDay(NEXT, d.nam);
    expect((await d.w.requestDoc(theirs.request.record.id)).record.state).toBe('cancelled');
    const reply = await d.change(id, todo.request.v, d.nam.employee.id);
    expect(reply.statusCode).toBe(400);
    expect(reply.json()).toMatchObject({ details: DAY_CLOSED });
    expect(d.written()).toEqual([]);
    // leaving a closed day is allowed: a note written there still waiting, as a give that crossed the close leaves it
    await d.closeDay(DAY, d.tung);
    const stored = (await d.w.requestDoc(other.request.record.id)).record;
    expect(stored.state).toBe('cancelled');
    const left = newFiledId('deliveries', addDays(DAY, -1), newId());
    const { cancelReason: _why, ...kept } = stored;
    await d.w.t.client.putRecord(d.w.t.keys.deliveries(addDays(DAY, -1)), {
      records: [{ v: newId(), record: { ...kept, id: left, state: 'waiting' } }],
    });
    const moved = await d.change(left, (await d.w.requestDoc(left)).v, d.w.driverTwo.employee.id);
    expect(moved.statusCode).toBe(200);
    expect((await d.w.requestDoc(left)).record.driver.id).toBe(d.w.driverTwo.employee.id);
  });

  it('refuses without the right, and whom the list of the give leaves out, and everything while the company has it off', async () => {
    const d = await changingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const to = d.nam.employee.id;
    for (const call of [d.w.viewer.call, d.tung.call]) {
      expect((await d.change(id, todo.request.v, to, call)).statusCode).toBe(403);
      expect((await d.changeDay([id], DAY, call)).statusCode).toBe(403);
    }
    const listed = await d.w.t.rootCall.send('PUT', ROUTES.flowPresses, {
      version: null,
      presses: {
        'request/waiting': {
          departments: [],
          people: [d.w.viewer.employee.id],
          without: [],
        },
      },
    });
    expect(listed.statusCode).toBe(200);
    expect((await d.change(id, todo.request.v, to)).statusCode).toBe(403);
    expect((await d.changeDay([id])).statusCode).toBe(403);
    expect((await d.w.requestDoc(id)).record.driver.id).toBe(d.tung.employee.id);

    const off = await changingTenant({ on: false });
    const note = await off.sentFor();
    for (const reply of [
      await off.change(note.request.record.id, note.request.v, off.nam.employee.id),
      await off.changeDay([note.request.record.id]),
    ]) {
      expect(reply.statusCode).toBe(400);
      expect(reply.json()).toMatchObject({ details: CHANGE_DRIVER_OFF });
    }
    expect(await off.w.requestDoc(note.request.record.id)).toEqual(note.request);
    expect(off.written()).toEqual([]);
  });
});

describe('A driver’s day given to another', () => {
  it('moves the named notes of two made-days that still wait, leaves the rest, answers what moved and enters a line a note', async () => {
    const d = await changingTenant();
    const [one, two, done, moved, unnamed] = [
      await d.sentFor(),
      await d.sentFor(),
      await d.sentFor(),
      await d.sentFor(),
      await d.sentFor(),
    ];
    // a note of another made-day, written into its list as a give of the day before leaves it
    const stored = (await d.w.requestDoc(two.request.record.id)).record;
    const earlier = newFiledId('deliveries', addDays(DAY, -1), newId());
    await d.w.t.client.putRecord(d.w.t.keys.deliveries(addDays(DAY, -1)), {
      records: [{ v: newId(), record: { ...stored, id: earlier } }],
    });
    const doneId = done.request.record.id;
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(doneId), PHOTO_ASK);
    await d.tung.call.send('POST', deliveryRoutes.deliver(doneId), { version: done.request.v });
    await d.w.office.call.send('POST', deliveryRoutes.day(moved.request.record.id), {
      version: moved.request.v,
      day: NEXT,
    });
    // one the office gave another driver meanwhile stays too
    const third = await d.sentFor(DAY, d.w.driverTwo);
    const named = [
      one.request.record.id,
      earlier,
      doneId,
      moved.request.record.id,
      third.request.record.id,
    ];

    const reply = await d.changeDay(named);

    expect(reply.statusCode).toBe(200);
    const answer = reply.json<{ moved: string[] }>();
    expect([...answer.moved].sort()).toEqual([one.request.record.id, earlier].sort());
    for (const { request } of [done, moved, unnamed]) {
      expect((await d.w.requestDoc(request.record.id)).record.driver.id).toBe(d.tung.employee.id);
    }
    expect((await d.w.requestDoc(earlier)).record.driver.id).toBe(d.nam.employee.id);
    expect((await d.w.requestDoc(third.request.record.id)).record.driver.id).toBe(
      d.w.driverTwo.employee.id,
    );
    expect(
      d
        .written()
        .map(({ targetId }) => targetId)
        .sort(),
    ).toEqual([...answer.moved].sort());

    // the same press again: they are the new driver's already, nothing written
    expect((await d.changeDay(named)).json()).toMatchObject(answer);
    expect(d.written()).toHaveLength(2);
    // nothing left of the driver's to move: no line
    expect((await d.changeDay([doneId])).json()).toEqual({ moved: [] });
    expect(d.written()).toHaveLength(2);
  });

  it('leaves a close of the old driver’s day, pressed with a note since moved, to close without cancelling it', async () => {
    const d = await changingTenant();
    const stays = await d.sentFor();
    const goes = await d.sentFor();
    const body = closeRequestFor(
      driverDay(
        (await d.w.dueOn(DAY)).map((one) => one.record),
        d.tung.employee.id,
      ),
    );
    await d.changeDay([goes.request.record.id]);

    const reply = await d.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, d.tung.employee.id),
      body,
    );

    expect(reply.statusCode).toBe(200);
    expect((await d.w.requestDoc(stays.request.record.id)).record.state).toBe('cancelled');
    expect((await d.w.requestDoc(goes.request.record.id)).record.state).toBe('waiting');
  });
});
