import {
  type ActivityEntry,
  addDays,
  copyRoute,
  deliveryRoutes,
  roundRoutes,
  roundsCopySchema,
  startingConfig,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const SHOP = { address: 'Shop', lat: 0, lng: 0 };
/** A street running east from the shop. */
const at = (far: number) => ({ lat: 0, lng: far / 1000 });

/** A company with its shop's place (none with `shop: false`), one driver holding three notes of the day, pinned far,
 * near and between, and the right to arrange with the office and that driver. */
async function roundTenant({ shop = true } = {}) {
  const logged: ActivityEntry[] = [];
  let time = Date.UTC(2026, 9, 28, 9, 0, 0);
  const w = await ordersTenant(cs, {
    activity: logTo(logged),
    now: () => (time += 1000),
    today: () => Date.UTC(2026, 9, 28, 9, 0, 0),
  });
  if (shop) {
    await putPart(w.t.client, w.t.id, 'config', { ...startingConfig('Acme'), shopPlace: SHOP });
  }
  const may = { 'deliveries.canArrange': true, 'deliveries.canDeliver': true } as const;
  const office = await w.t.staff('PLANNER', {
    department: { 'deliveries.canArrange': true, 'deliveries.canView': true },
  });
  const tung = await w.t.staff('DRV-N', { department: may });
  const other = await w.t.staff('DRV-M', { department: may });
  const ids: string[] = [];
  for (const far of [9, 1, 5]) {
    const order = await w.confirmed(await w.made(), tung);
    const id = order.record.request!.id;
    const { v } = await w.requestDoc(id);
    const pinned = await w.office.call.send('POST', deliveryRoutes.point(id), {
      version: v,
      point: at(far),
    });
    expect(pinned.statusCode).toBe(200);
    ids.push(id);
  }
  const [far, near, middle] = ids;
  type Call = typeof office.call;
  const arrange = (body: object = { over: [] }, call: Call = office.call, day = DAY) =>
    call.send('POST', roundRoutes.arrange(day), body);
  const order = (stops: string[], seen: number | null, call: Call = office.call, driver = tung) =>
    call.send('POST', roundRoutes.order(DAY), { driver: driver.employee.id, stops, seen });
  /** The stored days of a driver, as anyone of the company is sent them. */
  const daysOf = async (driver = tung) => {
    const copy = roundsCopySchema.parse((await w.someone.call.get(copyRoute('rounds'))).json());
    if (!copy.changed) return expect.unreachable('no version was sent');
    return copy.data.records.find(({ record }) => record.id === driver.employee.id)?.record.days;
  };
  const written = () =>
    logged.filter(
      (one) =>
        (one.action === 'delivery.arrange' || one.action === 'delivery.order') &&
        one.memo.outcome === 'saved',
    );
  return { w, office, tung, other, far, near, middle, arrange, order, daysOf, written };
}

describe('A day arranged by the press', () => {
  it('writes each driver’s order from the shop outwards, leaves every note as it was, and writes nothing a second time', async () => {
    const d = await roundTenant();
    const before = await Promise.all([d.far, d.near, d.middle].map((id) => d.w.requestDoc(id)));

    // a driver with no pinned note is left as they stand
    await d.w.confirmed(await d.w.made(), d.other);
    expect((await d.arrange()).statusCode).toBe(200);
    const [day] = (await d.daysOf())!;
    expect((await d.arrange()).statusCode).toBe(200);

    expect(day).toMatchObject({
      day: DAY,
      stops: [d.near, d.middle, d.far],
      by: { id: d.office.employee.id, name: d.office.employee.name },
    });
    expect(day).not.toHaveProperty('hand');
    expect(await d.daysOf()).toEqual([day]);
    expect(await d.daysOf(d.other)).toBeUndefined();
    expect(await Promise.all([d.far, d.near, d.middle].map((id) => d.w.requestDoc(id)))).toEqual(
      before,
    );
    expect(d.written()).toHaveLength(1);
    expect(d.written()[0].targetId).toBe(DAY);
  });

  it('is pressed by the office for anyone and by a driver for their own alone, and by nobody without the right', async () => {
    const d = await roundTenant();
    const own = { driver: d.tung.employee.id, over: [] };

    for (const reply of [
      await d.arrange(own, d.other.call),
      await d.arrange({ over: [] }, d.tung.call),
      await d.arrange(own, d.w.office.call),
      await d.order([d.near], null, d.other.call),
    ]) {
      expect(reply.statusCode).toBe(403);
    }
    expect(await d.daysOf()).toBeUndefined();

    expect((await d.arrange(own, d.tung.call)).statusCode).toBe(200);
    expect(await d.daysOf()).toHaveLength(1);
  });

  it('ends two presses made at once in one whole order', async () => {
    const d = await roundTenant();

    const replies = await Promise.all([d.arrange(), d.arrange()]);

    expect(replies.map((one) => one.statusCode)).toEqual([200, 200]);
    expect((await d.daysOf())!.map(({ stops }) => stops)).toEqual([[d.near, d.middle, d.far]]);
  });

  it('keeps the driver’s other days and drops those before yesterday; a day past and a company with no shop’s place are refused', async () => {
    const d = await roundTenant();
    const list = { key: d.w.t.keys.rounds };
    const old = { stops: [], by: { id: null, name: 'An' }, at: 1 };
    const days = [-2, -1, 3].map((n) => ({ ...old, day: addDays(DAY, n) }));
    await d.w.t.client.putRecord(
      list.key,
      { records: [{ v: '01JGZ8Y5T0000000000000000A', record: { id: d.tung.employee.id, days } }] },
      null,
    );

    await d.arrange();

    expect((await d.daysOf())!.map(({ day }) => day)).toEqual([
      addDays(DAY, -1),
      addDays(DAY, 3),
      DAY,
    ]);
    expect((await d.arrange({ over: [] }, d.office.call, addDays(DAY, -2))).statusCode).toBe(400);
    const none = await roundTenant({ shop: false });
    expect((await none.arrange()).statusCode).toBe(400);
    expect(await none.daysOf()).toBeUndefined();
  });
});

describe('A driver’s day put in an order by hand', () => {
  it('stands as given, marked as by hand, and a press over it asks to be told it may', async () => {
    const d = await roundTenant();
    await d.arrange();
    const [pressed] = (await d.daysOf())!;

    expect((await d.order([d.far, d.near, d.middle], pressed.at)).statusCode).toBe(200);
    const [hand] = (await d.daysOf())!;
    expect(hand).toMatchObject({ stops: [d.far, d.near, d.middle], hand: true });

    expect((await d.arrange()).statusCode).toBe(409);
    expect((await d.daysOf())![0]).toEqual(hand);
    expect((await d.arrange({ over: [hand.at] })).statusCode).toBe(200);
    expect((await d.daysOf())![0]).toMatchObject({ stops: [d.near, d.middle, d.far] });
    expect((await d.daysOf())![0]).not.toHaveProperty('hand');
  });

  it('is refused over another order than the one seen, unless it already stands, and the press’s own order is not called a hand’s', async () => {
    const d = await roundTenant();

    expect((await d.order([d.near, d.middle, d.far], null)).statusCode).toBe(200);
    const [day] = (await d.daysOf())!;
    expect(day).not.toHaveProperty('hand');

    expect((await d.order([d.near, d.middle, d.far], null)).statusCode).toBe(200);
    expect((await d.order([d.far, d.near, d.middle], null)).statusCode).toBe(409);
    expect((await d.daysOf())!).toEqual([day]);
    expect(d.written()).toHaveLength(1);
  });

  it('drops an id of another driver or no longer waiting, and keeps the delivered of the order in front', async () => {
    const d = await roundTenant();
    const theirs = await d.w.confirmed(await d.w.made(), d.other);
    await d.arrange({ driver: d.tung.employee.id, over: [] });
    const [pressed] = (await d.daysOf())!;
    const { v } = await d.w.requestDoc(d.middle);
    await d.w.office.call.send('POST', deliveryRoutes.cancel(d.middle), { version: v });

    const reply = await d.order([d.far, d.middle, theirs.record.request!.id, d.near], pressed.at);

    expect(reply.statusCode).toBe(200);
    expect((await d.daysOf())![0].stops).toEqual([d.far, d.near]);
  });
});
