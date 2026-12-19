import { addDays } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { AHEAD_DAYS, PAST_DAYS, closedDays, daysAround, type DayKind } from './demo-days';

const TODAY = '2026-03-11';
const KINDS: DayKind[] = [
  'delivered',
  'waiting',
  'ungiven',
  'draft',
  'order-cancelled',
  'request-cancelled',
];

describe('the days around today', () => {
  it('gives the same list for the same day, oldest first and in the order made', () => {
    const specs = daysAround(TODAY);

    expect(daysAround(TODAY)).toEqual(specs);
    const keys = specs.map((one) => `${one.day} ${one.time}`);
    expect(keys).toEqual([...keys].sort());
    expect(daysAround(addDays(TODAY, 1))).not.toEqual(specs);
  });

  it('holds orders from the past days to today, made at 07:00 or later, over the lists’ own codes', () => {
    const specs = daysAround(TODAY);

    expect(specs[0].day).toBe(addDays(TODAY, -PAST_DAYS));
    expect(specs.every((one) => one.day <= TODAY && one.day >= addDays(TODAY, -PAST_DAYS))).toBe(
      true,
    );
    for (const one of specs) {
      expect(one.time >= '07:00').toBe(true);
      expect(one.customer).toMatch(/^KH-00[1-6]$/);
      expect(one.lines.length).toBeGreaterThan(0);
    }
    expect(specs.some((one) => one.lines.some(([code]) => code === 'DV-001'))).toBe(true);
  });

  it('shows every kind of day, and each kind carries what its story needs', () => {
    const specs = Array.from({ length: 30 }, (_, back) => daysAround(addDays(TODAY, -back))).flat();

    for (const kind of KINDS)
      expect(
        specs.some((one) => one.kind === kind),
        kind,
      ).toBe(true);
    for (const one of specs) {
      if (one.kind === 'draft' || one.kind === 'ungiven') {
        // a draft, or an order not yet given its delivery note: no driver and no day
        expect(one.sentFor).toBeUndefined();
        expect(one.driver).toBeUndefined();
      } else {
        expect(one.sentFor).toBeDefined();
        expect(one.driver).toBeDefined();
      }
      expect(one.deliveredAt !== undefined).toBe(one.kind === 'delivered');
    }
  });

  it('sends a late order, a Sunday’s and some others for the next day, and counts a Sunday’s orders lowest', () => {
    const runs = Array.from({ length: 60 }, (_, back) => {
      const today = addDays(TODAY, -back);
      return daysAround(today).filter((one) => one.day < today && one.sentFor);
    });
    const past = runs.flat();

    expect(past.filter((one) => one.time > '13:30').every((one) => one.sentFor! > one.day)).toBe(
      true,
    );
    const sundays = past.filter((one) => new Date(`${one.day}T00:00:00Z`).getUTCDay() === 0);
    expect(sundays.length).toBeGreaterThan(0);
    // the two cancelled orders of `endings` are sent for their own day whatever it is, so they are not the rule's
    expect(
      sundays
        .filter((one) => one.kind !== 'order-cancelled')
        .every((one) => one.sentFor! > one.day),
    ).toBe(true);
    expect(past.some((one) => one.sentFor === one.day)).toBe(true);
    const perDay = (weekday: number) => {
      const days = new Map<string, number>();
      for (const one of daysAround(TODAY).filter(
        (spec) => spec.day < TODAY && new Date(`${spec.day}T00:00:00Z`).getUTCDay() === weekday,
      )) {
        days.set(one.day, (days.get(one.day) ?? 0) + 1);
      }
      return [...days.values()];
    };
    expect(Math.max(...perDay(0))).toBeLessThanOrEqual(2);
    expect(Math.max(...perDay(6))).toBeLessThanOrEqual(5);
    expect(Math.min(...perDay(2))).toBeGreaterThanOrEqual(3);
  });

  it('holds today’s own orders: two delivered early, two waiting for the day, a draft, one for tomorrow', () => {
    const today = daysAround(TODAY).filter((one) => one.day === TODAY);
    const at = (time: string) => today.find((one) => one.time === time)!;

    expect([at('07:30'), at('08:10')].map((one) => one.kind)).toEqual(['delivered', 'delivered']);
    expect(at('07:30').deliveredAt).toBe('09:15');
    expect([at('09:00'), at('09:40')].map((one) => [one.kind, one.sentFor])).toEqual([
      ['waiting', TODAY],
      ['waiting', TODAY],
    ]);
    expect(at('10:25').kind).toBe('draft');
    expect([at('11:10').kind, at('11:10').sentFor]).toEqual(['waiting', addDays(TODAY, 1)]);
  });

  it('puts the last two delivered of yesterday out today, still waiting', () => {
    const specs = daysAround(TODAY);
    const yesterday = addDays(TODAY, -1);
    const late = specs.filter(
      (one) => one.day === yesterday && one.kind === 'waiting' && one.sentFor === TODAY,
    );

    expect(late.length).toBeGreaterThanOrEqual(2);
    expect(late.every((one) => one.deliveredAt === undefined)).toBe(true);
  });

  it('leaves an earlier day’s delivery as delivered where that day has none to put out', () => {
    // a day (found by trying) whose third day back holds no delivery sent before today
    const today = '2025-11-12';
    const specs = daysAround(today);

    expect(
      specs.filter(
        (one) => one.day === addDays(today, -3) && one.kind === 'waiting' && one.sentFor! < today,
      ),
    ).toEqual([]);
  });

  it('plans orders on each of the next days, made yesterday and today', () => {
    const specs = daysAround(TODAY);
    const ahead = specs.filter((one) => one.sentFor && one.sentFor > TODAY);

    for (let offset = 1; offset <= AHEAD_DAYS; offset++) {
      expect(
        ahead.some((one) => one.sentFor === addDays(TODAY, offset)),
        `+${offset}`,
      ).toBe(true);
    }
    expect(ahead.every((one) => one.kind === 'waiting')).toBe(true);
  });

  it('names the days before today that hold a request, each once, oldest first', () => {
    const specs = daysAround(TODAY);
    const closed = closedDays(specs, TODAY);

    expect(closed).toEqual([...new Set(closed)].sort());
    expect(closed.every((day) => day < TODAY)).toBe(true);
    expect(closed.length).toBeGreaterThan(5);
    expect(closedDays([], TODAY)).toEqual([]);
    expect(
      closedDays(
        specs.filter((one) => !one.sentFor),
        TODAY,
      ),
    ).toEqual([]);
  });
});
