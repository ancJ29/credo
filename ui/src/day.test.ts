import { describe, expect, it, vi } from 'vitest';
import {
  weekdayDay,
  DAY_FORMAT,
  dayOf,
  localToday,
  minuteOf,
  nearDay,
  readDay,
  shortDay,
  shownDay,
  timeOf,
} from './day';

describe('a made-on day', () => {
  const noon = Date.UTC(2026, 9, 29, 12);

  it('reads as 29/10/2026 in Vietnamese and 29 Oct 2026 in English', () => {
    expect(dayOf(noon, 'vi')).toBe('29/10/2026');
    expect(dayOf(noon, 'en')).toBe('29 Oct 2026');
  });

  it('is a dash for a client made before the time was kept', () => {
    expect(dayOf(null, 'vi')).toBe('—');
    expect(dayOf(null, 'en')).toBe('—');
  });
});

describe('a checked-at time', () => {
  it('C: reads as the clock to the second on 24 hours, midnight as 00 and not 24, the same in both languages', () => {
    const early = new Date(2026, 9, 31, 0, 5, 9).getTime();
    const late = new Date(2026, 9, 31, 19, 7, 3).getTime();

    expect(timeOf(early, 'vi')).toBe('00:05:09');
    expect(timeOf(early, 'en')).toBe('00:05:09');
    expect(timeOf(late, 'vi')).toBe('19:07:03');
    expect(timeOf(late, 'en')).toBe('19:07:03');
  });
});

describe('the office’s day', () => {
  it('is today as the browser’s calendar has it, a real YYYY-MM-DD with the month and day padded', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 4, 10, 0));
    expect(localToday()).toBe('2026-11-04');
    vi.setSystemTime(new Date(2026, 0, 9, 23, 59));
    expect(localToday()).toBe('2026-01-09');
    vi.useRealTimers();
  });

  it('is written as 04/11/2026 in Vietnamese and 4 Nov 2026 in English, whatever zone the browser is in', () => {
    expect(shownDay('2026-11-04', 'vi')).toBe('04/11/2026');
    expect(shownDay('2026-11-04', 'en')).toBe('4 Nov 2026');
  });
});

describe('a day near today', () => {
  const now = new Date(2026, 11, 5, 9, 0).getTime();

  it('is today for any time of the same calendar day, yesterday for the one before it, and none for another', () => {
    expect(nearDay(new Date(2026, 11, 5, 0, 1).getTime(), now)).toBe('today');
    expect(nearDay(new Date(2026, 11, 4, 23, 59).getTime(), now)).toBe('yesterday');
    expect(nearDay(new Date(2026, 11, 3, 12).getTime(), now)).toBeNull();
  });
});

describe('a day typed into a date box', () => {
  it('is read as day, month and year, padded in one part only or not', () => {
    expect(readDay('29/10/2026')).toBe('2026-10-29');
    expect(readDay(' 5/9/2026 ')).toBe('2026-09-05');
    expect(readDay('05/9/2026')).toBe('2026-09-05');
  });

  it('is read back from the format the box shows it in', () => {
    expect(DAY_FORMAT).toBe('DD/MM/YYYY');
    expect(readDay('29/10/2026')).toBe('2026-10-29');
  });

  it('is no day when it is not a real one', () => {
    expect(readDay('30/02/2026')).toBeNull();
    expect(readDay('2026-10-29')).toBeNull();
  });
});

describe('a day with its weekday', () => {
  it('names the weekday before the day, in each language', () => {
    expect(weekdayDay('2026-12-28', 'vi')).toBe('Thứ Hai, 28/12/2026');
    expect(weekdayDay('2026-12-28', 'en')).toBe('Monday, 28 Dec 2026');
  });
});

describe('the formatters', () => {
  it('are made once a language and its options, never for each time drawn', () => {
    const made = vi.spyOn(Intl, 'DateTimeFormat');
    const at = Date.UTC(2026, 9, 29, 12);
    for (let row = 0; row < 5; row++) {
      dayOf(at, 'vi');
      timeOf(at, 'vi');
      minuteOf(at, 'vi');
      shownDay('2026-10-29', 'vi');
    }
    expect(made.mock.calls.length).toBeLessThanOrEqual(4);
    made.mockRestore();
  });
});

describe('shortDay', () => {
  it('writes a day as day and month', () => {
    expect(shortDay('2026-11-04')).toBe('04/11');
  });
});
