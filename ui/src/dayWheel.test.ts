import { describe, expect, it } from 'vitest';
import {
  holds,
  opensOn,
  partOf,
  quickDays,
  spanOf,
  turned,
  within,
  yearsOf,
  dayPills,
} from './dayWheel';

const TODAY = '2026-12-28';

describe('the day wheels’ judge', () => {
  it('gives a day the month has not the month’s last, 29 February in a leap year alone', () => {
    const span = spanOf({}, TODAY);
    expect(turned('2026-01-31', 'month', 2, span)).toBe('2026-02-28');
    expect(turned('2028-01-31', 'month', 2, span)).toBe('2028-02-29');
    expect(turned('2028-02-29', 'year', 2029, span)).toBe('2029-02-28');
    expect(turned('2026-02-10', 'day', 31, span)).toBe('2026-02-28');
  });

  it('keeps the value chosen and moves the other wheels to the nearest allowed day that holds it', () => {
    const span = spanOf({ min: '2026-12-27', max: '2027-03-31' }, TODAY);
    expect(turned(TODAY, 'day', 2, span)).toBe('2027-01-02');
    expect(turned(TODAY, 'month', 1, span)).toBe('2027-01-28');
    expect(turned(TODAY, 'year', 2027, span)).toBe('2027-03-31');
    expect(turned('2027-01-02', 'year', 2026, span)).toBe('2026-12-27');
  });

  it('gives the nearest allowed day where none holds the value chosen', () => {
    const span = spanOf({ min: '2026-12-20', max: '2026-12-31' }, TODAY);
    expect(turned(TODAY, 'day', 2, span)).toBe('2026-12-20');
    expect(turned(TODAY, 'month', 5, span)).toBe('2026-12-20');
    expect(holds('day', 2, span)).toBe(false);
    expect(holds('day', 25, span)).toBe(true);
    expect(holds('month', 5, span)).toBe(false);
    expect(holds('month', 12, span)).toBe(true);
    expect(holds('year', 2027, span)).toBe(false);
  });

  it('spans 1920 to ten years on where the box has no bounds, and a held day beyond', () => {
    const years = yearsOf(spanOf({}, TODAY));
    expect([years[0], years.at(-1)]).toEqual([1920, 2036]);
    expect(spanOf({}, TODAY, '1910-05-05').min).toBe('1910-05-05');
    expect(spanOf({}, TODAY, '2050-05-05').max).toBe('2050-05-05');
    expect(spanOf({ min: '2040-01-01' }, TODAY).max).toBe('2040-01-01');
    expect(holds('day', 31, spanOf({}, TODAY))).toBe(true);
    expect(partOf(TODAY, 'month')).toBe(12);
  });

  it('opens on the box’s day, else today or years before it, inside the bounds', () => {
    const open = spanOf({}, TODAY);
    expect(opensOn('2026-03-04', TODAY, open)).toBe('2026-03-04');
    expect(opensOn(null, TODAY, open)).toBe(TODAY);
    expect(opensOn(null, TODAY, open, 30)).toBe('1996-12-28');
    expect(opensOn(null, '2028-02-29', open, 1)).toBe('2027-02-28');
    const span = spanOf({ max: '2026-12-01' }, TODAY);
    expect(opensOn('2026-12-30', TODAY, span)).toBe('2026-12-01');
    expect(within('2026-11-30', span)).toBe('2026-11-30');
  });

  it('offers today and tomorrow, yesterday where no later day is taken, today alone with no bounds', () => {
    const keys = (min?: string, max?: string) => quickDays({ min, max }, TODAY).map((q) => q.key);
    expect(keys()).toEqual(['today']);
    expect(keys('2026-12-01')).toEqual(['today', 'tomorrow']);
    expect(keys('2026-12-01', TODAY)).toEqual(['today', 'yesterday']);
    expect(keys('2027-01-01')).toEqual([]);
    expect(quickDays({ min: '2026-12-01' }, TODAY)[1].day).toBe('2026-12-29');
  });
});

describe('dayPills', () => {
  const today = '2026-12-30';
  const keys = (kind: 'ordered' | 'delivery', min?: string, value: string | null = null) =>
    dayPills(kind, { min }, today, value);

  it('names the near days of its kind that the bounds take', () => {
    expect(keys('ordered').named.map(({ key }) => key)).toEqual(['today', 'yesterday']);
    expect(keys('delivery').named.map(({ key }) => key)).toEqual(['tomorrow', 'today']);
    expect(keys('delivery', '2026-12-31').named.map(({ key }) => key)).toEqual(['tomorrow']);
    expect(dayPills('delivery', { max: today }, today, null).named).toEqual([
      { key: 'today', day: today },
    ]);
  });

  it('fills the day’s own pill, “other” for a day none names, none for no day', () => {
    expect(keys('ordered', undefined, '2026-12-29').filled).toBe('yesterday');
    expect(keys('delivery', undefined, '2027-01-04').filled).toBe('other');
    expect(keys('delivery').filled).toBeNull();
    expect(keys('delivery', undefined, '').filled).toBeNull();
  });
});
