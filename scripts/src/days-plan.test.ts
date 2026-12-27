import { createHash } from 'node:crypto';
import { addDays, NOTE_MAX, vietnamAt, vietnamDay } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { between, noteLine, planDays, readyOrders } from './days-plan';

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
    // the first eight customers order more often than the rest
    expect(share((order) => order.customer <= 'KH-008')).toBeGreaterThan(0.3);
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
        const lines = order.note.split('. ');
        expect(lines.map((line) => line.split(' ')[0])).toEqual(order.lines.map((one) => one.code));
        expect(lines.map(figures)).toEqual(order.lines.map((one) => one.quantity));
        expect(order.note.length).toBeLessThan(NOTE_MAX);
        for (const { quantity } of order.lines) {
          expect(quantity).toBeGreaterThanOrEqual(6);
          expect(quantity).toBeLessThanOrEqual(60);
        }
        expect(order.lines.length).toBeGreaterThanOrEqual(1);
        expect(order.lines.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it('writes a product with no sizes by colour alone, and one with no colours by size alone', () => {
    const half = () => 0.5;

    expect(noteLine(half, { code: 'A', sizes: [], colours: ['Đỏ'] }, 6)).toBe('A Đỏ: 6');
    expect(noteLine(half, { code: 'B', sizes: ['M'], colours: [] }, 7)).toBe('B M 7');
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
    'gives one driver five notes of %s and one five of the next day, each with an urgent one and one with no point, all written and given the evening before',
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
        expect(notes.filter((one) => one.urgent)).toHaveLength(1);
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
    // an entry that says no value of the shop's own fields and no note gives orders that carry none
    const plain = {
      ...DAYS.ready!,
      today: [{ customer: 'KH-001' }],
      next: [],
      carried: { customer: 'KH-002', carrier: 'Viettel Post', code: 'VTP1' },
    };
    for (const one of readyOrders(today, { ...DAYS, ready: plain }, plan, PRODUCTS, DRIVERS)) {
      expect([one.extra, one.noteExtra, one.driverNote]).toEqual([undefined, undefined, undefined]);
    }
  });
});

describe('the accepted month of the sportswear shop', () => {
  const codes = Array.from({ length: 40 }, (_, at) => `KH-${String(at + 1).padStart(3, '0')}`);

  it('is drawn over its forty customers as it was accepted, the ready orders’ own customer beside them', () => {
    const sportswear = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
    const { ready, ...accepted } = sportswear.days!;
    const plan = planDays('2026-12-28', sportswear.days!, codes, PRODUCTS, REASONS);

    expect([...sportswear.customers.records, ...accepted.customers].map((one) => one.code)).toEqual(
      codes,
    );
    expect(codes).not.toContain(ready!.customer.code);
    expect(createHash('sha256').update(JSON.stringify(plan)).digest('hex')).toBe(
      '4b2e826c8df671c53a4e1da86ea58e77d8e21cd3896c9bebb8a62a7c20d43c53',
    );
  });
});
