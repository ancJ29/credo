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
import { newId } from '../ids';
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
 * near and between. The office holds the right to sort and sees every note; the drivers hold the right alone. */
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
  const order = (
    stops: string[],
    seen: number | null,
    call: Call = office.call,
    driver = tung,
    day = DAY,
  ) => call.send('POST', roundRoutes.order(day), { driver: driver.employee.id, stops, seen });
  /** The stored days of a driver, as anyone of the company is sent them. */
  const daysOf = async (driver = tung) => {
    const copy = roundsCopySchema.parse((await w.someone.call.get(copyRoute('rounds'))).json());
    if (!copy.changed) return expect.unreachable('no version was sent');
    return copy.data.records.find(({ record }) => record.id === driver.employee.id)?.record.days;
  };
  const written = () =>
    logged.filter((one) => one.action === 'delivery.order' && one.memo.outcome === 'saved');
  return { w, office, tung, other, far, near, middle, order, daysOf, written };
}

describe('A driver’s day put in an order', () => {
  it('is saved by the office for any driver, leaves every note as it was, and writes nothing a second time', async () => {
    const d = await roundTenant();
    const before = await Promise.all([d.far, d.near, d.middle].map((id) => d.w.requestDoc(id)));
    const theirs = await d.w.confirmed(await d.w.made(), d.other);
    const stops = [d.near, d.middle, d.far];

    expect((await d.order(stops, null)).statusCode).toBe(200);
    const [day] = (await d.daysOf())!;
    expect((await d.order(stops, day.at)).statusCode).toBe(200);
    expect(
      (await d.order([theirs.record.request!.id], null, d.office.call, d.other)).statusCode,
    ).toBe(200);

    expect(day).toMatchObject({
      day: DAY,
      stops,
      by: { id: d.office.employee.id, name: d.office.employee.name },
    });
    // the automatic order saved as it is, is not a hand's
    expect(day).not.toHaveProperty('hand');
    expect(await d.daysOf()).toEqual([day]);
    expect(await d.daysOf(d.other)).toHaveLength(1);
    expect(await Promise.all([d.far, d.near, d.middle].map((id) => d.w.requestDoc(id)))).toEqual(
      before,
    );
    expect(d.written()).toHaveLength(2);
    expect(d.written()[0].targetId).toBe(DAY);
  });

  it('stores nothing for an id that is nobody’s, or a later day the driver has no note on', async () => {
    const d = await roundTenant();
    const nobody = await d.office.call.send('POST', roundRoutes.order(DAY), {
      driver: newId(),
      stops: [],
      seen: null,
    });
    const later = await d.order([d.near], null, d.office.call, d.tung, '2999-01-01');

    expect([nobody.statusCode, later.statusCode]).toEqual([200, 200]);
    const held = await d.w.someone.call.get(copyRoute('rounds'));
    expect(roundsCopySchema.parse(held.json())).toMatchObject({ data: { records: [] } });
    expect(d.written()).toEqual([]);
  });

  it('is refused to a driver, their own day included, to the right without seeing every note, and without the right', async () => {
    const d = await roundTenant();
    const blind = await d.w.t.staff('PICK', { department: { 'deliveries.canArrange': true } });

    for (const reply of [
      await d.order([d.near], null, d.tung.call),
      await d.order([d.near], null, d.other.call),
      await d.order([d.near], null, blind.call),
      await d.order([d.near], null, d.w.office.call),
    ]) {
      expect(reply.statusCode).toBe(403);
    }
    expect(await d.daysOf()).toBeUndefined();
  });

  it('ends two saves made at once in one whole order', async () => {
    const d = await roundTenant();

    const replies = await Promise.all([
      d.order([d.far, d.near, d.middle], null),
      d.order([d.far, d.near, d.middle], null),
    ]);

    expect(replies.map((one) => one.statusCode)).toEqual([200, 200]);
    expect((await d.daysOf())!.map(({ stops }) => stops)).toEqual([[d.far, d.near, d.middle]]);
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

    await d.order([d.near], null);

    expect((await d.daysOf())!.map(({ day }) => day)).toEqual([
      addDays(DAY, -1),
      addDays(DAY, 3),
      DAY,
    ]);
    const past = await d.order([d.near], null, d.office.call, d.tung, addDays(DAY, -2));
    expect(past.statusCode).toBe(400);
    const none = await roundTenant({ shop: false });
    expect((await none.order([none.near], null)).statusCode).toBe(400);
    expect(await none.daysOf()).toBeUndefined();
  });

  it('stands as given, marked as by hand where the automatic order says otherwise', async () => {
    const d = await roundTenant();
    await d.order([d.near, d.middle, d.far], null);
    const [first] = (await d.daysOf())!;

    expect((await d.order([d.far, d.near, d.middle], first.at)).statusCode).toBe(200);
    expect((await d.daysOf())![0]).toMatchObject({
      stops: [d.far, d.near, d.middle],
      hand: true,
    });
  });

  it('is refused over another order than the one seen, unless it already stands', async () => {
    const d = await roundTenant();

    expect((await d.order([d.near, d.middle, d.far], null)).statusCode).toBe(200);
    const [day] = (await d.daysOf())!;

    expect((await d.order([d.near, d.middle, d.far], null)).statusCode).toBe(200);
    expect((await d.order([d.far, d.near, d.middle], null)).statusCode).toBe(409);
    expect((await d.daysOf())!).toEqual([day]);
    expect(d.written()).toHaveLength(1);
  });

  it('drops an id of another driver or no longer waiting', async () => {
    const d = await roundTenant();
    const theirs = await d.w.confirmed(await d.w.made(), d.other);
    await d.order([d.near, d.middle, d.far], null);
    const [first] = (await d.daysOf())!;
    const { v } = await d.w.requestDoc(d.middle);
    await d.w.office.call.send('POST', deliveryRoutes.cancel(d.middle), { version: v });

    const reply = await d.order([d.far, d.middle, theirs.record.request!.id, d.near], first.at);

    expect(reply.statusCode).toBe(200);
    expect((await d.daysOf())![0].stops).toEqual([d.far, d.near]);
  });
});
