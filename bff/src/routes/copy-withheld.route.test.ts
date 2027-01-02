import {
  closedDaysCopySchema,
  closeRequestFor,
  driverDay,
  reconciliationRoutes,
  storedClosedDaysSchema,
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  customersCopySchema,
  dayCopy,
  deliveriesCopyDataSchema,
  deliveriesCopySchema,
  deliveryRoutes,
  ordersCopySchema,
  productRoutes,
  startingConfig,
  stockCopySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, OFFICE_RIGHTS, ordersTenant, deliverWithPhoto } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof ordersTenant>>;

/** A driver: signed in, and sent none of these lists. */
const DRIVER = { 'deliveries.canDeliver': true };

/** The lists a right keeps from a person: the right that is taken off the office's to make who does not hold
 * one, a record the list holds, and what leaves it a record to tag. */
const KINDS = [
  {
    name: 'stock' as const,
    schema: stockCopySchema,
    lacking: { ...OFFICE_RIGHTS, 'products.canView': false },
    records: 1,
    holds: (w: Tenant) => w.ids.cement,
    async seed(w: Tenant) {
      const first = await w.office.call.get(productRoutes.stock(w.ids.cement));
      const { version } = first.json<{ version: string }>();
      const counted = await w.office.call.send('POST', productRoutes.count(w.ids.cement), {
        counted: 40,
        version,
      });
      expect(counted.statusCode).toBe(200);
    },
  },
  {
    name: 'customers' as const,
    schema: customersCopySchema,
    lacking: {
      ...OFFICE_RIGHTS,
      'customers.canView': false,
      'orders.canView': false,
      'orders.canEdit': false,
    },
    records: 2,
    holds: (w: Tenant) => w.ids.anh,
    seed: () => Promise.resolve(),
  },
  {
    name: dayCopy('orders', DAY),
    schema: ordersCopySchema,
    lacking: { ...OFFICE_RIGHTS, 'orders.canView': false },
    records: 1,
    holds: () => '"records":[{',
    async seed(w: Tenant) {
      await w.made();
    },
  },
];

describe.each(KINDS)('The $name copy is sent to who holds a right to it', (kind) => {
  async function tenant() {
    const w = await ordersTenant(cs);
    const clerk = await w.t.staff('CLERK', { department: kind.lacking });
    const driver = await w.t.staff('DRV-3', { department: DRIVER });
    await kind.seed(w);
    return { w, clerk, driver };
  }

  it('sends the office the whole list under the plain tag and a person without the right the list read as empty under a version that says so', async () => {
    const { w, clerk, driver } = await tenant();
    const url = copyRoute(kind.name);
    const office = kind.schema.parse((await w.office.call.get(url)).json());
    const sent = kind.schema.parse((await clerk.call.get(url)).json());
    if (!office.changed || !sent.changed) throw new Error('whole');
    expect(office.data.records).toHaveLength(kind.records);
    expect(office.version).not.toContain('.');
    expect(sent.data.records).toEqual([]);
    expect(sent.version).toBe(`${office.version}.w`);
    // a driver is sent the same, under marks of their own beside it (an order's prices and own fields)
    const driven = kind.schema.parse((await driver.call.get(url)).json());
    if (!driven.changed) throw new Error('whole');
    expect(driven.data).toEqual(sent.data);
    expect(driven.version).toMatch(/\.w$/);

    // asked again at the version each holds: no change, and never a refusal
    expect((await clerk.call.get(`${url}?version=${sent.version}`)).json()).toEqual({
      changed: false,
      version: sent.version,
    });
    // a copy made for the other is no copy at the same version: the list comes, in each one's own shape
    expect((await clerk.call.get(`${url}?version=${office.version}`)).json()).toMatchObject({
      changed: true,
      version: sent.version,
    });
    const given = await w.office.call.get(`${url}?version=${sent.version}`);
    expect(given.json()).toMatchObject({ changed: true, version: office.version });
  });

  it('answers the minute’s ask by the same rule: a right given or taken away brings the list at the next ask', async () => {
    const { w, clerk, driver } = await tenant();
    const ask = async (call: typeof clerk.call, held: Record<string, string>) =>
      (await call.send('POST', COPIES_ROUTE, { held })).json<CopiesReply>();
    const first = await ask(driver.call, { [kind.name]: '' });
    expect(first.moved[kind.name]?.data).toEqual({ records: [] });
    expect(first.moved[kind.name]?.version).toMatch(/\.w$/);
    expect(first.failed).toEqual([]);
    const bare = first.moved[kind.name]!.version;
    // held at what it was sent: nothing moves
    expect((await ask(driver.call, { [kind.name]: bare })).moved).toEqual({});
    // a person who holds the right, holding what the driver held, is sent the list whole, under its plain tag
    const given = await ask(w.office.call, { [kind.name]: bare });
    expect(given.moved[kind.name]?.version).toBe(bare.split('.')[0]);
    expect(JSON.stringify(given.moved[kind.name]?.data)).toContain(kind.holds(w));
    // and one without it, holding the plain tag, is sent the list read as empty
    const taken = await ask(clerk.call, { [kind.name]: given.moved[kind.name]!.version });
    expect(taken.moved[kind.name]?.data).toEqual({ records: [] });
  });
});

describe('A day’s notes are sent in part to who may see neither notes nor orders', () => {
  const name = dayCopy('deliveries', DAY);
  const url = copyRoute(name);
  const OTHER = { name: 'Bà Tư', phone: '0987654321', address: '99 Trần Phú' };

  /** Two waiting notes of one day, each another driver's and another customer's, in a company that changes drivers. */
  async function tenant() {
    const w = await ordersTenant(cs);
    await putPart(w.t.client, w.t.id, 'config', { ...startingConfig('Acme'), changeDriver: true });
    const driverOne = await w.t.staff('DRV-3', { department: DRIVER });
    const driverTwo = await w.t.staff('DRV-4', { department: DRIVER });
    const mine = await w.confirmed(await w.made(), driverOne);
    const theirs = await w.confirmed(
      await w.made({ customerId: undefined, walkIn: OTHER }),
      driverTwo,
    );
    const note = async (of: typeof mine) => await w.requestDoc(of.record.request!.id);
    const give = async (of: typeof mine, driver: typeof driverOne) =>
      expect(
        (
          await w.office.call.send('POST', deliveryRoutes.driver(of.record.request!.id), {
            version: (await note(of)).v,
            driverId: driver.employee.id,
          })
        ).statusCode,
      ).toBe(200);
    const ask = async (call: typeof w.office.call, version: string) =>
      (await call.send('POST', COPIES_ROUTE, { held: { [name]: version } })).json<CopiesReply>()
        .moved[name];
    return { w, driverOne, driverTwo, mine, theirs, note, give, ask };
  }
  const partOf = (moved: { data?: unknown } | undefined) =>
    deliveriesCopyDataSchema.parse(moved?.data);

  it('a driver is sent their own notes and no other customer’s name, phone or address, by the route and by the ask', async () => {
    const d = await tenant();
    const { driverOne } = d;
    const reply = await driverOne.call.get(url);
    const sent = deliveriesCopySchema.parse(reply.json());
    if (!sent.changed) throw new Error('whole');
    const moved = await d.ask(driverOne.call, '');
    for (const data of [sent.data, partOf(moved)]) {
      expect(data.records.map(({ record }) => record.id)).toEqual([d.mine.record.request!.id]);
      expect(data.othersWait).toBe(true);
      expect(data).not.toHaveProperty('numbering');
    }
    for (const text of [reply.body, JSON.stringify(moved)]) {
      for (const private_ of Object.values(OTHER)) expect(text).not.toContain(private_);
    }
    expect(sent.version).toMatch(/\.c\.w$/);
    expect(moved?.version).toBe(sent.version);
    expect((await driverOne.call.get(`${url}?version=${sent.version}`)).json()).toEqual({
      changed: false,
      version: sent.version,
    });
    expect(await d.ask(driverOne.call, sent.version)).toBeUndefined();
  });

  it('a note given to them, then taken away: each brings the day at the next ask', async () => {
    const d = await tenant();
    const { driverOne, driverTwo } = d;
    const held = (await d.ask(driverOne.call, ''))!.version;

    await d.give(d.theirs, driverOne);
    const given = await d.ask(driverOne.call, held);
    expect(
      partOf(given)
        .records.map(({ record }) => record.id)
        .sort(),
    ).toEqual([d.mine.record.request!.id, d.theirs.record.request!.id].sort());
    expect(partOf(given)).not.toHaveProperty('othersWait');

    await d.give(d.theirs, driverTwo);
    const taken = await d.ask(driverOne.call, given!.version);
    expect(partOf(taken).records.map(({ record }) => record.id)).toEqual([
      d.mine.record.request!.id,
    ]);
    expect(JSON.stringify(taken)).not.toContain(OTHER.name);
  });

  it('is sent whole to who may see orders alone, and a right given or taken away brings the whole or the part', async () => {
    const d = await tenant();
    const seer = await d.w.t.staff('SEER', { department: { 'orders.canView': true } });
    const whole = await d.ask(seer.call, '');
    expect(partOf(whole).records).toHaveLength(2);
    expect(whole!.version).not.toContain('w');
    // held by a driver, the whole version is no copy of theirs; held by the seer, the part's is none of theirs
    const part = await d.ask(d.driverOne.call, whole!.version);
    expect(partOf(part).records).toHaveLength(1);
    expect(partOf(await d.ask(seer.call, part!.version)).records).toHaveLength(2);
    // a list no write has made has no version to mark
    const none = copyRoute(dayCopy('deliveries', '2026-01-01'));
    expect((await d.driverOne.call.get(none)).json()).toMatchObject({
      version: '',
      data: { records: [] },
    });
  });
});

describe('A day’s closed days are sent in part to who may see neither notes nor orders', () => {
  const name = dayCopy('closed-days', DAY);
  const url = copyRoute(name);

  /** Two drivers, each with a delivered note whose day the office has closed. */
  async function tenant() {
    const w = await ordersTenant(cs);
    const mine = await w.t.staff('DRV-3', { department: DRIVER });
    const theirs = await w.t.staff('DRV-4', { department: DRIVER });
    for (const driver of [mine, theirs]) {
      const sent = await w.confirmed(await w.made(), driver);
      const note = await w.requestDoc(sent.record.request!.id);
      const done = await deliverWithPhoto(driver.call, note.record.id, note.v);
      expect(done.statusCode).toBe(200);
      const notes = (await w.dueOn(DAY)).map((one) => one.record);
      const figures = driverDay(notes, driver.employee.id);
      const closed = await w.office.call.send(
        'POST',
        reconciliationRoutes.close(DAY, driver.employee.id),
        closeRequestFor(figures, figures.toCollect),
      );
      expect(closed.statusCode).toBe(200);
    }
    const driversIn = (data: unknown) =>
      storedClosedDaysSchema.parse(data).records.map(({ record }) => record.driver.id);
    return { w, mine, theirs, driversIn };
  }

  it('a driver is sent their own closed day and no other driver’s sums, by the route and by the ask', async () => {
    const d = await tenant();
    const sent = closedDaysCopySchema.parse((await d.mine.call.get(url)).json());
    if (!sent.changed) throw new Error('whole');
    const { moved } = (
      await d.mine.call.send('POST', COPIES_ROUTE, { held: { [name]: '' } })
    ).json<CopiesReply>();
    for (const data of [sent.data, moved[name]!.data]) {
      expect(d.driversIn(data)).toEqual([d.mine.employee.id]);
      expect(JSON.stringify(data)).not.toContain(d.theirs.employee.id);
      expect(data).not.toHaveProperty('othersWait');
    }
    expect(sent.version).toMatch(/\.c\.w$/);
    expect(moved[name]?.version).toBe(sent.version);
  });

  it('the right to see notes, alone, is sent every driver’s', async () => {
    const d = await tenant();
    const seer = await d.w.t.staff('SEER', { department: { 'deliveries.canView': true } });
    const sent = closedDaysCopySchema.parse((await seer.call.get(url)).json());
    if (!sent.changed) throw new Error('whole');
    expect(d.driversIn(sent.data).sort()).toEqual(
      [d.mine.employee.id, d.theirs.employee.id].sort(),
    );
    expect(sent.version).not.toContain('w');
  });

  it('the right to see orders, alone, is sent no driver’s sums, by the route and by the ask', async () => {
    const d = await tenant();
    const seer = await d.w.t.staff('SEER', { department: { 'orders.canView': true } });
    const sent = closedDaysCopySchema.parse((await seer.call.get(url)).json());
    if (!sent.changed) throw new Error('whole');
    const { moved } = (
      await seer.call.send('POST', COPIES_ROUTE, { held: { [name]: '' } })
    ).json<CopiesReply>();
    for (const data of [sent.data, moved[name]!.data]) {
      expect(d.driversIn(data)).toEqual([]);
    }
    expect(sent.version).toMatch(/\.w$/);
    expect(moved[name]?.version).toBe(sent.version);
  });
});

describe('A product’s own stock page', () => {
  it('still asks the right to see products', async () => {
    const w = await ordersTenant(cs);
    const clerk = await w.t.staff('CLERK', {
      department: { ...OFFICE_RIGHTS, 'products.canView': false },
    });
    expect((await clerk.call.get(productRoutes.stock(w.ids.cement))).statusCode).toBe(403);
  });
});
