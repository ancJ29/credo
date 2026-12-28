import { createHash } from 'node:crypto';
import { addDays, NOTE_MAX, vietnamAt, vietnamDay } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { askedCells, asSent, between, noteLine, planDays, readyOrders } from './days-plan';
import type { DemoDays, PlannedOrder } from './days-plan';

const DAYS = DEMO_KINDS.find((kind) => kind.days)!.days!;
const CUSTOMERS = Array.from({ length: 40 }, (_, at) => `KH-${String(at + 1).padStart(3, '0')}`);
const PRODUCTS = Array.from({ length: 20 }, (_, at) => ({
  code: `SP-${at}`,
  sizes: ['S', 'M', 'L', 'XL'],
  colours: ['Đen', 'Trắng', 'Xanh'],
}));
const REASONS = { cancel: ['Đổi ý', 'Trùng đơn'], fail: ['Vắng', 'Sai chỗ'] };
const TODAYS = ['2026-01-01', '2026-03-31', '2026-06-15', '2026-09-02', '2026-12-25'];

const daysFrom = (from: string, at: number) =>
  (Date.parse(vietnamDay(at)) - Date.parse(from)) / 86_400_000;
const inHours = (at: number) => {
  const day = vietnamDay(at);
  return at >= vietnamAt(day, '07:30') && at <= vietnamAt(day, '18:30');
};
/** The lines of a note, its remark left out. */
const noteLines = (note: string) => note.split('\n').at(-1)!.split('. ');
/** The figures of one note line added up: the number that ends each cell. */
const figures = (line: string) =>
  line
    .slice(line.indexOf(' ') + 1)
    .split(/[;,]/)
    .reduce((sum, cell) => sum + Number(cell.trim().split(' ').at(-1)), 0);

describe('the plan of a shop’s days', () => {
  it.each(TODAYS)('holds about twenty orders a day of the thirty that end %s', (today) => {
    const plan = planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS);

    expect(plan.length).toBeGreaterThanOrEqual(540);
    expect(plan.length).toBeLessThanOrEqual(660);
    expect(plan.length / 30).toBeGreaterThanOrEqual(19);
    expect(plan.length / 30).toBeLessThanOrEqual(21);
    expect([...new Set(plan.map((order) => order.day))]).toEqual(
      Array.from({ length: 30 }, (_, at) => addDays(today, at - 29)),
    );
    expect(planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS)).toEqual(plan);
  });

  it.each(TODAYS)('delivers in one to three days, each act after the last, of %s', (today) => {
    const plan = planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS);
    const leads = [0, 0, 0];
    for (const order of plan) {
      const lead = daysFrom(order.day, order.delivered);
      expect([1, 2, 3]).toContain(lead);
      leads[lead - 1] += 1;
      const acts = [order.made, order.confirmed, order.given, order.delivered];
      expect(acts).toEqual([...acts].sort((a, b) => a - b));
      expect(new Set(acts).size).toBe(4);
      for (const at of acts) expect(inHours(at)).toBe(true);
      expect(vietnamDay(order.made)).toBe(order.day);
      expect(order.made).toBeLessThanOrEqual(vietnamAt(order.day, '17:00'));
      expect(vietnamDay(order.given) <= order.sentFor).toBe(true);
      if (order.cancelled) {
        expect(order.cancelled.at).toBeGreaterThan(order.confirmed);
        expect(order.cancelled.at).toBeLessThan(order.given);
      }
      if (order.failed) {
        // the first try on the day said at the give, given again after it for the day it is delivered
        expect(vietnamDay(order.failed.at)).toBe(order.sentFor);
        expect(vietnamDay(order.delivered)).toBe(order.failed.sentFor);
        expect(order.failed.sentFor).toBe(addDays(order.sentFor, 1));
        const tries = [order.given, order.failed.at, order.failed.again, order.delivered];
        expect(tries).toEqual([...tries].sort((a, b) => a - b));
        expect(inHours(order.failed.at) && inHours(order.failed.again)).toBe(true);
        expect(order.moved).toBeUndefined();
        expect(REASONS.fail).toContain(order.failed.reason);
      } else if (order.moved === undefined) expect(vietnamDay(order.delivered)).toBe(order.sentFor);
      else {
        expect(vietnamDay(order.delivered)).toBe(addDays(order.sentFor, 1));
        expect(order.moved).toBeGreaterThan(order.given);
        expect(order.moved).toBeLessThan(order.delivered);
      }
    }
    expect(leads[0]).toBeGreaterThan(leads[1]);
    expect(leads[1]).toBeGreaterThan(leads[2]);
    const late = plan.filter((order) => order.late);
    expect(late.map((order) => order.day)).toEqual([addDays(today, -5), addDays(today, -4)]);
    for (const order of late)
      expect([order.cancelled, order.moved]).toEqual([undefined, undefined]);
    for (const order of late) expect(order.failed).toBeUndefined();
    const share = (of: (order: (typeof plan)[number]) => unknown) =>
      plan.filter(of).length / plan.length;
    expect(share((order) => order.cancelled)).toBeLessThan(0.07);
    expect(share((order) => order.failed)).toBeGreaterThan(0);
    expect(share((order) => order.failed)).toBeLessThan(0.07);
    expect(share((order) => order.urgent)).toBeLessThan(0.1);
    expect(share((order) => order.moved)).toBeLessThan(0.05);
  });

  it('gives a shop that lists no reasons its cancels without one, and no delivery that fails', () => {
    const [today] = TODAYS;
    const bare = planDays(today, DAYS, CUSTOMERS, PRODUCTS, { cancel: [], fail: [] });

    const cancelled = bare.filter((order) => order.cancelled);
    expect(cancelled.length).toBeGreaterThan(0);
    expect(cancelled.every((order) => order.cancelled!.reason === undefined)).toBe(true);
    expect(bare.some((order) => order.failed)).toBe(false);
  });

  it('writes each line’s quantity out by size and colour, the figures adding up, under the note’s length', () => {
    for (const today of TODAYS) {
      for (const order of planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS)) {
        const lines = noteLines(order.note);
        expect(lines.map((line) => line.split(' ')[0])).toEqual(order.lines.map((one) => one.code));
        expect(lines.map(figures)).toEqual(order.lines.map((one) => one.quantity));
        expect(order.note.length).toBeLessThan(NOTE_MAX);
        expect(order.lines.length).toBeGreaterThanOrEqual(1);
        expect(order.lines.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it('writes the cells of a line by colour, a size only where one is to be said', () => {
    const cells = [
      { colour: 'Đỏ', size: 'M', quantity: 4 },
      { colour: 'Đỏ', size: 'L', quantity: 6 },
      { colour: 'Đen', size: 'M', quantity: 10 },
      { colour: 'Đen', size: 'L', quantity: 0 },
    ];

    expect(noteLine('A', cells, true)).toBe('A Đỏ: M 4, L 6; Đen: M 10');
    expect(noteLine('B', [{ colour: '', size: 'M', quantity: 7 }], true)).toBe('B M 7');
    expect(noteLine('C', [{ colour: 'Đỏ', size: 'F', quantity: 10 }], false)).toBe('C Đỏ: 10');
  });

  it('writes a product with no colours, or no sizes, as before under an entry with no quantities', () => {
    const plain = { ...DAYS, quantities: undefined };
    const bare = [
      { code: 'A', sizes: [], colours: ['Đỏ'] },
      { code: 'B', sizes: ['M'], colours: [] },
    ];

    const lines = planDays('2026-06-15', plain, CUSTOMERS, bare, REASONS).flatMap((order) =>
      noteLines(order.note),
    );

    for (const line of lines) expect(line).toMatch(/^(A Đỏ: \d+|B M \d+)$/);
  });

  it('takes a share of the working time, the night counting for nothing', () => {
    const from = vietnamAt('2026-12-01', '17:30');
    const to = vietnamAt('2026-12-02', '08:30');

    expect(between(from, to, 0.25)).toBe(vietnamAt('2026-12-01', '18:00'));
    expect(between(from, to, 0.75)).toBe(vietnamAt('2026-12-02', '08:00'));
  });
});

describe('the ready orders of a shop', () => {
  const RUNS = ['08:00', '10:00', '15:00'];
  const FORTNIGHT = Array.from({ length: 14 }, (_, at) => addDays('2026-12-28', at));
  const DRIVERS = 3;

  it.each(FORTNIGHT)(
    'gives one driver five notes of %s and one five of the next day, an urgent one today alone and one with no point in each, all written and given the evening before',
    (today) => {
      const plan = planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS);
      const ready = readyOrders(today, DAYS, plan, PRODUCTS, DRIVERS);
      const yesterday = addDays(today, -1);

      expect(ready).toHaveLength(11);
      expect(readyOrders(today, DAYS, plan, PRODUCTS, DRIVERS)).toEqual(ready);
      for (const day of [today, addDays(today, 1)]) {
        const notes = ready.filter((one) => one.sentFor === day && !one.carrier);
        expect(notes).toHaveLength(5);
        expect(new Set(notes.map((one) => one.driver)).size).toBe(1);
        expect(notes.filter((one) => one.urgent)).toHaveLength(day === today ? 1 : 0);
        expect(notes.filter((one) => one.customer === DAYS.ready!.customer.code)).toHaveLength(1);
      }
      for (const one of ready) {
        expect(one.made).toBeGreaterThan(vietnamAt(yesterday, '17:00'));
        expect(one.given).toBeGreaterThan(vietnamAt(yesterday, '18:30'));
        expect(one.confirmed).toBeGreaterThan(one.made);
        // so it is past at any hour of the run, and after every planned act of its kind that day
        for (const run of RUNS) expect(one.given).toBeLessThan(vietnamAt(today, run));
        expect(one.late).toBe(true);
      }
      for (const one of plan.filter((order) => order.day === yesterday)) {
        expect(one.made).toBeLessThan(ready[0].made);
      }
      for (const one of plan.filter((order) => vietnamDay(order.given) === yesterday)) {
        expect(one.given).toBeLessThan(ready[0].given);
      }
    },
  );

  it('goes to the driver holding the fewest planned notes of the day, and is nothing for an entry that says none', () => {
    const [today] = FORTNIGHT;
    const plan = planDays(today, DAYS, CUSTOMERS, PRODUCTS, REASONS);
    const held = [0, 1, 2].map(
      (driver) =>
        plan.filter(
          (order) =>
            !order.cancelled &&
            (order.sentFor === today || order.failed?.sentFor === today) &&
            Math.floor(order.driver * DRIVERS) === driver,
        ).length,
    );
    const [first] = readyOrders(today, DAYS, plan, PRODUCTS, DRIVERS);

    expect(held[Math.floor(first.driver * DRIVERS)]).toBe(Math.min(...held));
    expect(readyOrders(today, { ...DAYS, ready: undefined }, plan, PRODUCTS, DRIVERS)).toEqual([]);
    const bare = { ...DAYS.ready!, carried: undefined };
    expect(readyOrders(today, { ...DAYS, ready: bare }, plan, PRODUCTS, DRIVERS)).toHaveLength(10);
    // an entry that says no value of the shop's own fields, no parcels and no note gives orders that carry none
    const plain = {
      ...DAYS.ready!,
      today: [{ customer: 'KH-001' }],
      next: [],
      carried: { customer: 'KH-002', carrier: 'Viettel Post', code: 'VTP1' },
    };
    const unsaid = { ...DAYS, ready: plain, parcels: undefined };
    for (const one of readyOrders(today, unsaid, plan, PRODUCTS, DRIVERS)) {
      expect([one.extra, one.noteExtra, one.driverNote]).toEqual([undefined, undefined, undefined]);
    }
  });
});

const SHOP = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
const WHOLE = SHOP.days!;
const list = (value: unknown) => value as string[];
const GOODS = SHOP.products.records.map(({ code, extra }) => ({
  code,
  sizes: list(extra['size']),
  colours: list(extra['colour']),
}));
const EVERYONE = [...SHOP.customers.records, ...WHOLE.customers];
const CODES = EVERYONE.map((one) => one.code);
const FAR = EVERYONE.filter((one) => one.extra['addresses'] !== undefined).map((one) => one.code);
const PLACED = new Set(FAR);
const SAID = { cancel: SHOP.settings.cancelReasons!, fail: SHOP.settings.failReasons! };
const month = (today: string) => planDays(today, WHOLE, CODES, GOODS, SAID, PLACED);
const MONTHS = TODAYS.map((today) => ({ today, plan: month(today) }));
const ALL = MONTHS.flatMap(({ plan }) => plan);
const part = <T>(all: readonly T[], of: (one: T) => unknown) => all.filter(of).length / all.length;

describe('the month of the sportswear shop', () => {
  it('has the same forty customers, the ready orders’ own beside them, sixteen of them far', () => {
    expect(CODES).toEqual(CUSTOMERS);
    expect(CODES).not.toContain(WHOLE.ready!.customer.code);
    expect(FAR).toEqual(CUSTOMERS.filter((_, at) => (at >= 4 && at < 8) || at >= 28));
    expect(Object.keys(WHOLE.buyers!.every)).toEqual(FAR);
  });

  it.each(MONTHS)(
    'has no customer twice a day, a far one once a week at most, of $today',
    (one) => {
      const days = new Map<string, string[]>();
      for (const { day, customer } of one.plan) days.set(day, [...(days.get(day) ?? []), customer]);
      for (const customers of days.values()) expect(new Set(customers).size).toBe(customers.length);
      for (const code of FAR) {
        const at = one.plan
          .filter((order) => order.customer === code)
          .map((order) => daysFrom(one.today, order.made));
        for (const [of, day] of at.entries()) {
          if (of > 0) expect(day - at[of - 1], code).toBeGreaterThanOrEqual(7);
        }
      }
      expect(part(one.plan, (order) => PLACED.has(order.customer))).toBeGreaterThan(0.05);
      expect(part(one.plan, (order) => PLACED.has(order.customer))).toBeLessThan(0.15);
    },
  );

  it('sells round quantities, twenty the commonest, a hundred rare, the best sellers well ahead', () => {
    const lines = ALL.flatMap((order) => order.lines);
    const of = (quantity: number) => part(lines, (line) => line.quantity === quantity);
    expect([...new Set(lines.map((line) => line.quantity))].sort((a, b) => a - b)).toEqual([
      10, 20, 30, 50, 100,
    ]);
    expect(of(20)).toBeGreaterThan(of(10));
    expect(of(10)).toBeGreaterThan(of(30));
    expect(of(30)).toBeGreaterThan(of(50));
    expect(of(100)).toBeLessThan(0.06);
    const sold = (code: string) => part(lines, (line) => line.code === code);
    for (const best of ['AT-01', 'VO-01', 'BD-01']) {
      expect(sold(best), best).toBeGreaterThan(sold('QS-01') * 2);
      expect(sold(best), best).toBeGreaterThan(sold('AK-01') * 5);
    }
  });

  it('writes each quantity as a size run: cells of fives adding up, the middle ones at least as large as the ends', () => {
    for (const order of ALL) {
      for (const line of order.lines) {
        const goods = GOODS.find((one) => one.code === line.code)!;
        const sum = line.cells.reduce((all, cell) => all + cell.quantity, 0);
        expect(sum, order.note).toBe(line.quantity);
        for (const colour of new Set(line.cells.map((cell) => cell.colour))) {
          const run = line.cells.filter((cell) => cell.colour === colour);
          const figures = run.map((cell) => cell.quantity);
          for (const figure of figures) {
            expect([figure % 5, figure >= 5], order.note).toEqual([0, true]);
          }
          if (goods.sizes.length === 1) continue;
          expect(run.length).toBeGreaterThanOrEqual(2);
          const from = goods.sizes.indexOf(run[0].size);
          expect(run.map((cell) => cell.size)).toEqual(goods.sizes.slice(from, from + run.length));
          for (const middle of figures.slice(1, -1)) {
            expect(middle, order.note).toBeGreaterThanOrEqual(
              Math.max(figures[0], figures.at(-1)!),
            );
          }
        }
      }
      const written = noteLines(order.note);
      expect(written.map(figures)).toEqual(order.lines.map((line) => line.quantity));
      for (const line of written) expect(line).not.toContain('FreeSize');
      expect(order.note.length).toBeLessThan(NOTE_MAX);
    }
  });

  it('writes any multiple of five of any product in fives, adding up', () => {
    const many: [number, number][] = Array.from({ length: 40 }, (_, at) => [(at + 1) * 5, 1]);
    const lines = TODAYS.flatMap((today) =>
      planDays(today, { ...WHOLE, quantities: many }, CODES, GOODS, SAID, PLACED),
    ).flatMap((order) => order.lines);

    expect(new Set(lines.map((line) => line.quantity)).size).toBe(many.length);
    expect(new Set(lines.map((line) => line.code)).size).toBe(GOODS.length);
    for (const line of lines) {
      expect(line.cells.reduce((all, cell) => all + cell.quantity, 0)).toBe(line.quantity);
      for (const cell of line.cells) {
        expect([cell.quantity % 5, cell.quantity >= 5]).toEqual([0, true]);
      }
      for (const colour of new Set(line.cells.map((cell) => cell.colour))) {
        const figures = line.cells
          .filter((cell) => cell.colour === colour)
          .map((cell) => cell.quantity);
        const ends = Math.max(figures[0], figures.at(-1)!);
        for (const middle of figures.slice(1, -1)) expect(middle).toBeGreaterThanOrEqual(ends);
      }
    }
  });

  it('says how each came, the day promised, the parcels, a remark on some and a note for the driver on fewer', () => {
    const channel = (value: string) => part(ALL, (order) => order.extra!['channel'] === value);
    expect(channel('zalo')).toBeGreaterThan(channel('phone'));
    expect(channel('phone')).toBeGreaterThan(channel('counter'));
    expect(channel('counter')).toBeGreaterThan(0.05);
    for (const order of ALL) {
      expect(order.promised).toBe(order.sentFor);
      const pieces = order.lines.reduce((all, line) => all + line.quantity, 0);
      expect(order.noteExtra).toEqual({ parcels: Math.max(1, Math.ceil(pieces / 60)) });
    }
    const { remarks } = WHOLE;
    const remarked = (order: PlannedOrder) => order.note.includes('\n');
    expect(part(ALL, remarked)).toBeGreaterThan(0.2);
    expect(part(ALL, remarked)).toBeLessThan(0.3);
    for (const order of ALL.filter(remarked)) {
      expect(remarks!.order.words).toContain(order.note.split('\n')[0]);
    }
    const noted = ALL.filter((order) => order.driverNote !== undefined);
    expect(noted.length / ALL.length).toBeGreaterThan(0.16);
    expect(noted.length / ALL.length).toBeLessThan(0.24);
    for (const order of noted) {
      const where = PLACED.has(order.customer) ? 'place' : 'door';
      expect(remarks![where].words).toContain(order.driverNote);
    }
    for (const { words } of Object.values(remarks!)) expect(new Set(words).size).toBe(words.length);
  });

  it('sends an urgent order the next day, and gives each delivery not made a reason of its place', () => {
    const urgent = ALL.filter((order) => order.urgent);
    expect(urgent.length).toBeGreaterThan(0);
    for (const order of urgent) {
      expect(order.sentFor).toBe(addDays(order.day, 1));
      expect(order.moved).toBeUndefined();
    }
    const failed = ALL.filter((order) => order.failed);
    expect(failed.some((order) => PLACED.has(order.customer))).toBe(true);
    for (const order of failed) {
      expect(WHOLE.placeReasons!.includes(order.failed!.reason)).toBe(PLACED.has(order.customer));
    }
    expect(part(ALL, (order) => order.failed)).toBeLessThan(0.05);
    expect(part(ALL, (order) => order.cancelled)).toBeLessThan(0.05);
  });

  it('writes the ready orders the same way, their parcels worked from their pieces', () => {
    const [{ today, plan }] = MONTHS;
    for (const order of readyOrders(today, WHOLE, plan, GOODS, 3)) {
      const pieces = order.lines.reduce((all, line) => all + line.quantity, 0);
      for (const line of order.lines) expect([10, 20, 30, 50, 100]).toContain(line.quantity);
      expect(order.noteExtra).toEqual({ parcels: Math.ceil(pieces / 60) });
      expect(order.promised).toBe(order.sentFor);
      if (order.urgent) expect(order.sentFor).toBe(addDays(order.day, 1));
    }
  });

  it.each(MONTHS)(
    'sends one customer’s notes of a day with one driver, and a second try at another minute, of $today',
    ({ today, plan }) => {
      const ready = readyOrders(today, WHOLE, plan, GOODS, 3);
      const sent = asSent(plan, ready);
      const drivers = new Map<string, Set<number>>();
      for (const order of sent) {
        if (order.cancelled || order.carrier) continue;
        const days = order.late ? [order.sentFor] : [order.sentFor, vietnamDay(order.delivered)];
        for (const day of days) {
          const key = `${order.customer} ${day}`;
          drivers.set(key, (drivers.get(key) ?? new Set()).add(Math.floor(order.driver * 3)));
        }
      }
      for (const [key, of] of drivers) expect(of.size, key).toBe(1);
      // the ready ones keep their one driver a day
      expect(sent.slice(plan.length)).toEqual(ready);
      // nothing but who drives, and when a second try delivers, differs
      const rest = ({ driver: _driver, delivered: _at, ...order }: PlannedOrder) => order;
      expect(sent.map(rest)).toEqual([...plan, ...ready].map(rest));
      const clock = (at: number) => (at - vietnamAt(vietnamDay(at), '00:00')) / 60_000;
      for (const [at, order] of sent.entries()) {
        const before = [...plan, ...ready][at];
        if (!order.failed) expect(order.delivered).toBe(before.delivered);
        else {
          expect(vietnamDay(order.delivered)).toBe(order.failed.sentFor);
          expect(Math.abs(clock(order.delivered) - clock(order.failed.at))).toBeGreaterThanOrEqual(
            30,
          );
          expect(order.delivered).toBeGreaterThan(order.failed.again);
          expect(clock(order.delivered)).toBeGreaterThanOrEqual(9 * 60);
          expect(clock(order.delivered)).toBeLessThanOrEqual(17 * 60 + 30);
        }
      }
    },
  );

  it('takes anyone where no buyer is left, and any product where fewer are sold than asked', () => {
    const few = planDays(
      '2026-06-15',
      WHOLE,
      ['KH-005', 'KH-001'],
      GOODS.slice(0, 2),
      SAID,
      PLACED,
    );

    expect(new Set(few.map((order) => order.customer))).toEqual(new Set(['KH-005', 'KH-001']));
    for (const order of few) expect(order.lines.length).toBeLessThanOrEqual(2);
  });
});

describe('an entry without the new parts', () => {
  const hash = (orders: PlannedOrder[]) =>
    createHash('sha256')
      .update(
        JSON.stringify(
          orders.map((order) => ({
            ...order,
            lines: order.lines.map(({ code, quantity }) => ({ code, quantity })),
          })),
        ),
      )
      .digest('hex');

  it('plans as before: the month accepted on 12-25, order by order', () => {
    const { back, perDay, lead, writers, drivers, note, customers, ready } = WHOLE;
    const before: DemoDays = { back, perDay, lead, writers, drivers, note, customers, ready };

    const plan = planDays('2026-12-28', before, CUSTOMERS, PRODUCTS, REASONS, PLACED);

    expect(hash(plan)).toBe('4b2e826c8df671c53a4e1da86ea58e77d8e21cd3896c9bebb8a62a7c20d43c53');
    // moved once since: the next day's ready list holds no urgent order (12-28)
    expect(hash(readyOrders('2026-12-28', before, plan, PRODUCTS, 3))).toBe(
      '70c11258e2ba640d69fc19a24b62f12833eaf21e4e4dbfcf58f14009b3a0caee',
    );
    // the first eight customers order more often than the rest
    expect(part(plan, (order) => order.customer <= 'KH-008')).toBeGreaterThan(0.3);
    expect(plan.filter((order) => order.promised ?? order.extra ?? order.noteExtra)).toEqual([]);
  });
});

describe('a line’s figures as its order asks them', () => {
  const named = { sizes: 'size', colours: 'colour' };

  it('are cells by the entry’s fields, a figure of 0 and an empty value left out', () => {
    expect(
      askedCells(
        [
          { colour: 'Đỏ', size: 'M', quantity: 5 },
          { colour: 'Đỏ', size: 'L', quantity: 0 },
          { colour: '', size: 'XL', quantity: 10 },
          { colour: 'Đen', size: '', quantity: 15 },
        ],
        named,
      ),
    ).toEqual({
      cells: [
        { of: { size: 'M', colour: 'Đỏ' }, quantity: 5 },
        { of: { size: 'XL' }, quantity: 10 },
        { of: { colour: 'Đen' }, quantity: 15 },
      ],
    });
  });

  it('are none for a product with neither', () => {
    expect(askedCells([{ colour: '', size: '', quantity: 5 }], named)).toEqual({});
  });

  it('come with the remark apart from the note that holds the figures', () => {
    const plan = planDays(TODAYS[0], DAYS, CUSTOMERS, PRODUCTS, REASONS);
    const remarked = plan.filter((order) => order.remark !== undefined);
    expect(remarked.length).toBeGreaterThan(0);
    for (const order of plan) {
      expect(order.note.split('\n')).toHaveLength(order.remark === undefined ? 1 : 2);
      if (order.remark !== undefined) expect(order.note.startsWith(`${order.remark}\n`)).toBe(true);
    }
  });
});
