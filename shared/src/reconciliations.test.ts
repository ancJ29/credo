import { describe, expect, it } from 'vitest';
import {
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_RECONCILIATIONS,
  DEMO_TODAY,
  demoId,
} from './demo';
import { newFiledId } from './ids';
import { addDays, type DeliveryRequest, REQUEST_KIND, toCollectOf, TOTAL_MAX } from './orders';
import {
  closeDayRequestSchema,
  closeRequestFor,
  driverDay,
  closePaymentOf,
  gapOf,
  handedInSchema,
  closedDaySchema,
  reconciliationSchema,
  closedDaysCopySchema,
  CLOSED_DAY_KIND,
  sameIds,
  storedClosedDaysSchema,
  storedDeliveriesSchema,
  withClosePayments,
} from './reconciliations';
import { CUSTOMER_KIND } from './lists';
import { stamped, upgraded } from './schema-forms';
import { reconciliationRoutes } from './wire';

const driver = (code: string) => DEMO_EMPLOYEES.find((one) => one.code === code)!;
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);

describe('a driver’s day', () => {
  it('A driver’s day opened lists the requests they delivered that day, and the sum to collect; those still waiting are listed apart, with nothing to collect; a cancelled one is left out', () => {
    const day = driverDay(today, driver('EMP-0005').id);

    expect(day.delivered.map((one) => one.state)).toEqual(['delivered']);
    expect(day.waiting.map((one) => one.state)).toEqual(['waiting']);
    expect(today.filter((one) => one.driver.code === 'EMP-0005')).toHaveLength(3);
    const all = [...day.delivered, ...day.waiting].map((one) => one.number);
    expect(all).not.toContain(
      today.find((one) => one.driver.code === 'EMP-0005' && one.state === 'cancelled')!.number,
    );
    // the waiting one adds nothing to collect
    expect(day.toCollect).toBe(day.delivered[0].total);
    expect(day.waiting[0].total).toBeGreaterThan(0);
    expect(day.tooLarge).toBe(false);
  });

  it('A note with no total adds nothing to collect and no payment: only the notes that hold one count', () => {
    const delivered = today.filter(
      (one) => one.driver.code === 'EMP-0005' && one.state === 'delivered',
    );
    const { total: _gone, ...bare } = delivered[0];
    const note = { ...bare, lines: [{ ...bare.lines[0], price: undefined, amount: undefined }] };
    const mixed = driverDay(
      [delivered[0], { ...note, id: delivered[0].id + 'x' }],
      delivered[0].driver.id,
    );
    expect(mixed.delivered).toHaveLength(2);
    expect(mixed.toCollect).toBe(delivered[0].total);
    expect(driverDay([note], delivered[0].driver.id).toCollect).toBe(0);
    const order = DEMO_ORDERS[0];
    const closer = { id: null, code: null, name: 'root' };
    let made = 0;
    const newId = () => demoId(700 + made++);
    const done = withClosePayments(order, [note, delivered[0]], '2026-12-20', closer, 5, newId);
    expect(done.payments?.map((one) => one.from?.id)).toEqual([
      ...(order.payments ?? []).map((one) => one.from?.id),
      delivered[0].id,
    ]);
    expect(withClosePayments(order, [note], '2026-12-20', closer, 5, newId)).toBe(order);
    expect(closePaymentOf({ ...delivered[0], total: 7 }, '2026-12-20', closer, 5, 'x').amount).toBe(
      7,
    );
  });

  it('A driver’s day is in number order as a number: past 999, and an old code before every new one', () => {
    const codes = ['GH-261218-1000', 'GH-261218-999', 'GH-00041', 'GH-261218-002'];
    const made = codes.map((number, index) => ({
      ...today[0],
      id: newFiledId('deliveries', DEMO_TODAY, demoId(800 + index)),
      number,
      state: 'delivered' as const,
    }));
    expect(driverDay(made, today[0].driver.id).delivered.map((one) => one.number)).toEqual([
      'GH-00041',
      'GH-261218-002',
      'GH-261218-999',
      'GH-261218-1000',
    ]);
  });

  it('The sum to collect is made from the delivered requests’ totals, never typed: the close names the requests and the cash, and no sum', () => {
    const tens = (count: number): DeliveryRequest[] =>
      [...Array(count).keys()].map((index) => ({
        ...today[0],
        id: newFiledId('deliveries', DEMO_TODAY, demoId(900 + index)),
        number: `GH-000${90 + index}`,
        state: 'delivered' as const,
        total: 10_000 + index,
        collect: undefined,
      }));
    const waiting: DeliveryRequest = {
      ...today[0],
      id: newFiledId('deliveries', DEMO_TODAY, demoId(990)),
      number: 'GH-00990',
      state: 'waiting',
    };
    const day = driverDay([...tens(3), waiting], today[0].driver.id);

    expect(day.toCollect).toBe(10_000 + 10_001 + 10_002);
    const asked = closeRequestFor(day, 30_000);
    expect(asked).toEqual({
      delivered: day.delivered.map((one) => one.id),
      waiting: [waiting.id],
      handedIn: 30_000,
      // the sum the page drew, sent with the cash, compared and never stored
      shown: 30_003,
    });
    // a sum typed beside them is refused: the app makes it
    expect(closeDayRequestSchema.safeParse({ ...asked, toCollect: 30_003 }).success).toBe(false);
    expect(closeDayRequestSchema.safeParse(asked).success).toBe(true);
    // with no cash there is no sum to compare
    expect(closeRequestFor(day)).not.toHaveProperty('shown');
    // the sum of a day past the most parses, for the server to refuse with its own reason
    expect(closeDayRequestSchema.safeParse({ ...asked, shown: 2 * TOTAL_MAX }).success).toBe(true);
    for (const shown of [-1, 30_003.5]) {
      expect(closeDayRequestSchema.safeParse({ ...asked, shown }).success, String(shown)).toBe(
        false,
      );
    }
  });

  it('A day sums what each note has to collect, and records that sum: none for a note with nothing left', () => {
    const note = {
      ...today.find((one) => one.state === 'delivered')!,
      total: 500,
      collect: 200,
    };
    const paid = { ...note, id: demoId(995), number: 'GH-00995', collect: 0 };
    const day = driverDay([note, paid], note.driver.id);
    expect(day.toCollect).toBe(200);
    expect(day.collects).toBe(true);
    const closer = { id: null, code: null, name: 'root' };
    const order = { total: 1000 } as (typeof DEMO_ORDERS)[number];
    const done = withClosePayments(order, [paid, note], '2026-12-20', closer, 5, () => 'x');
    expect(done.payments).toHaveLength(1);
    expect(done.payments![0]).toMatchObject({ amount: 200, from: { id: note.id } });
    expect(withClosePayments(order, [paid], '2026-12-20', closer, 5, () => 'x')).toBe(order);
  });

  it('A driver’s day is summed in one place, whoever asks: another driver’s requests never enter it, and a day past TOTAL_MAX cannot close', () => {
    const other = driverDay(today, driver('EMP-0006').id);

    expect(other.delivered).toEqual([]);
    expect(other.waiting).toHaveLength(2);
    expect(other.toCollect).toBe(0);
    const big = { ...today.find((one) => one.state === 'delivered')!, total: TOTAL_MAX };
    const twice = [big, { ...big, id: demoId(998), number: 'GH-00998' }];

    expect(driverDay(twice, big.driver.id)).toMatchObject({
      toCollect: 2 * TOTAL_MAX,
      tooLarge: true,
    });
    expect(driverDay([big], big.driver.id).tooLarge).toBe(false);
  });
});

describe('the cash handed in', () => {
  it('The cash is whole đồng from 0, and the difference is handed in minus to collect: exact, short or over; nothing is rounded', () => {
    expect(handedInSchema.safeParse(0).success).toBe(true);
    expect(handedInSchema.safeParse(TOTAL_MAX).success).toBe(true);
    for (const bad of [-1, 1.5, 100_000.4, TOTAL_MAX + 1, Number.NaN, '100000']) {
      expect(handedInSchema.safeParse(bad).success, String(bad)).toBe(false);
    }
    expect(gapOf(150_000, 150_000)).toBe(0);
    expect(gapOf(150_000, 130_000)).toBe(-20_000);
    expect(gapOf(150_000, 150_001)).toBe(1);
  });

  it('keeps the notes a close cancelled, by their ids, and reads a day closed before it did', () => {
    const record = DEMO_RECONCILIATIONS[0];
    const id = record.requests[0].id;

    expect(reconciliationSchema.safeParse({ ...record, cancelled: [] }).success).toBe(true);
    expect(reconciliationSchema.safeParse({ ...record, cancelled: [id] }).success).toBe(true);
    expect(reconciliationSchema.safeParse({ ...record, cancelled: ['nobody'] }).success).toBe(
      false,
    );
    expect(closedDaySchema.safeParse(record).data).not.toHaveProperty('cancelled');
  });

  it('Every amount is an integer of đồng: a record with a fractional amount is refused', () => {
    const record = DEMO_RECONCILIATIONS[0];

    expect(reconciliationSchema.safeParse(record).success).toBe(true);
    for (const field of ['toCollect', 'handedIn', 'difference'] as const) {
      expect(reconciliationSchema.safeParse({ ...record, [field]: 0.5 }).success, field).toBe(
        false,
      );
    }
    expect(
      reconciliationSchema.safeParse({
        ...record,
        requests: [{ ...record.requests[0], total: 10.5 }],
      }).success,
    ).toBe(false);
  });
});

describe('a day without money', () => {
  it('A day of notes with no total has no money to collect: the close asks no cash, and a closed day holds the sum, the cash and the difference all or none', () => {
    const notes = today
      .filter((one) => one.state === 'delivered')
      .map(({ total: _total, ...rest }) => rest);
    const day = driverDay(notes, notes[0].driver.id);

    expect(day.collects).toBe(false);
    expect(day.toCollect).toBe(0);
    const asked = closeRequestFor(day);
    expect(asked).not.toHaveProperty('handedIn');
    expect(closeDayRequestSchema.safeParse(asked).success).toBe(true);
    expect(driverDay(today, notes[0].driver.id).collects).toBe(true);

    const record = DEMO_RECONCILIATIONS[0];
    const { toCollect, handedIn, difference, ...bare } = record;
    expect(reconciliationSchema.safeParse(bare).success).toBe(true);
    expect([toCollect, handedIn, difference].every((one) => one !== undefined)).toBe(true);
    expect(reconciliationSchema.safeParse({ ...bare, toCollect: 0 }).success).toBe(false);
    expect(reconciliationSchema.safeParse({ ...bare, handedIn, difference }).success).toBe(false);
    expect(reconciliationSchema.safeParse({ ...record, difference: undefined }).success).toBe(
      false,
    );
  });
});

describe('a closed day', () => {
  it('A closed day is kept in its own list, one a driver under the driver’s id, each with its version, and the route names the day and the driver', () => {
    expect(reconciliationRoutes.close('2026-11-03', 'd1')).toBe(
      '/api/reconciliations/2026-11-03/d1/close',
    );
    const list = {
      // the customer's copy inside says its form too, as one written now does
      records: DEMO_DELIVERIES.map((record, n) => ({
        v: demoId(n),
        record: stamped(REQUEST_KIND, {
          ...record,
          customer: stamped(CUSTOMER_KIND, record.customer),
        }),
      })),
    };
    expect(storedDeliveriesSchema.parse(list)).toEqual(list);
    expect(storedDeliveriesSchema.parse({ records: [] })).toEqual({ records: [] });
    const closed = {
      records: DEMO_RECONCILIATIONS.map((record, n) => ({
        v: demoId(n),
        record: stamped(CLOSED_DAY_KIND, record),
      })),
    };
    expect(storedClosedDaysSchema.parse(closed)).toEqual(closed);
    expect(storedClosedDaysSchema.parse({ records: [] })).toEqual({ records: [] });
    expect(storedClosedDaysSchema.safeParse({ records: [{ v: 'x' }] }).success).toBe(false);
    const version = demoId(9);
    expect(closedDaysCopySchema.safeParse({ changed: true, version, data: closed }).success).toBe(
      true,
    );
    expect(DEMO_RECONCILIATIONS.every((one) => one.id === one.driver.id)).toBe(true);
    // a record keeps no field the schema does not name
    expect(reconciliationSchema.safeParse({ ...DEMO_RECONCILIATIONS[0], note: 'x' }).success).toBe(
      false,
    );
  });

  it('A delivery note and a closed day stored with no sum left to collect read as they did', () => {
    const note = stamped(REQUEST_KIND, DEMO_DELIVERIES[0]);
    const list = { records: [{ v: demoId(1), record: note }] };
    const read = storedDeliveriesSchema.parse(list).records[0].record;
    expect(read).not.toHaveProperty('collect');
    expect(toCollectOf(read)).toBe(read.total);
    const day = DEMO_RECONCILIATIONS.find((one) => one.requests.length > 0)!;
    const stored = { records: [{ v: demoId(2), record: stamped(CLOSED_DAY_KIND, day) }] };
    const [kept] = storedClosedDaysSchema.parse(stored).records[0].record.requests;
    expect(kept).not.toHaveProperty('collect');
    expect(toCollectOf(kept)).toBe(kept.total);
  });

  it('A closed day of the form before its own id is read as the newest form: its id is its driver’s', () => {
    const { id, schemaVersion: _form, ...older } = DEMO_RECONCILIATIONS[0];
    const read = upgraded(CLOSED_DAY_KIND, {
      ...older,
      schemaVersion: CLOSED_DAY_KIND.forms[0].version,
    });
    expect(read).toMatchObject({ id, schemaVersion: CLOSED_DAY_KIND.forms[2].version });
    expect(upgraded(CLOSED_DAY_KIND, older)).toMatchObject({ id });
  });

  it('Two lists name the same requests whatever their order', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false);
    expect(sameIds(['a'], ['a', 'a'])).toBe(false);
    expect(sameIds([], [])).toBe(true);
  });

  it('The data set closes every driver’s day before today at 17:45 by EMP-0001, exact but yesterday’s EMP-0006, short 20,000 đồng; today’s are open', () => {
    const manager = driver('EMP-0001');

    expect(DEMO_RECONCILIATIONS.every((one) => one.day < DEMO_TODAY)).toBe(true);
    expect(new Set(DEMO_RECONCILIATIONS.map((one) => one.closedBy.code))).toEqual(
      new Set(['EMP-0001']),
    );
    expect(DEMO_RECONCILIATIONS.every((one) => one.closedBy.id === manager.id)).toBe(true);
    const short = DEMO_RECONCILIATIONS.filter((one) => one.difference);
    expect(short.map((one) => [one.day, one.driver.code, one.difference])).toEqual([
      [addDays(DEMO_TODAY, -1), 'EMP-0006', -20_000],
    ]);
    // each closed day is its driver's delivered requests of that day, summed
    for (const one of DEMO_RECONCILIATIONS) {
      const mine = driverDay(
        DEMO_DELIVERIES.filter((request) => request.day === one.day),
        one.driver.id,
      );
      expect(one.requests.map((request) => request.id)).toEqual(
        mine.delivered.map((request) => request.id),
      );
      // a day with no total held has no cash, none of the three
      expect(one.toCollect).toBe(mine.collects ? mine.toCollect : undefined);
      expect(one.difference).toBe(mine.collects ? gapOf(one.toCollect!, one.handedIn!) : undefined);
      expect(new Date(one.closedAt).toISOString()).toBe(`${one.day}T10:45:00.000Z`);
    }
    // one a driver a day
    const keys = DEMO_RECONCILIATIONS.map((one) => `${one.day}.${one.driver.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    // every driver who had a request on a past day has it closed, a cancelled-only day with no cash
    const asked = new Set(
      DEMO_DELIVERIES.filter((one) => one.day < DEMO_TODAY).map(
        (one) => `${one.day}.${one.driver.id}`,
      ),
    );
    expect(new Set(keys)).toEqual(asked);
    expect(
      DEMO_RECONCILIATIONS.some((one) => one.requests.length === 0 && one.toCollect === undefined),
    ).toBe(true);
  });
});
