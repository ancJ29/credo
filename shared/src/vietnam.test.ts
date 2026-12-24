import { describe, expect, it } from 'vitest';
import { vietnamAt, vietnamDay } from './vietnam';

describe('the day and the time in Vietnam', () => {
  it('turns the day at 17:00 UTC', () => {
    expect(vietnamDay(Date.UTC(2026, 11, 18, 18, 30))).toBe('2026-12-19');
    expect(vietnamDay(Date.UTC(2026, 11, 18, 16, 59))).toBe('2026-12-18');
    expect(vietnamDay(Date.UTC(2026, 11, 19, 16, 59))).toBe('2026-12-19');
    expect(vietnamDay(Date.UTC(2026, 11, 19, 17, 0))).toBe('2026-12-20');
    // The night's run, 20:17 UTC on 11-03, is 03:17 on 11-04 there.
    expect(vietnamDay(Date.parse('2026-11-03T20:17:00Z'))).toBe('2026-11-04');
  });

  it('reads a time of day on a day there, seven hours ahead of UTC', () => {
    expect(vietnamAt('2026-12-19', '07:00')).toBe(Date.UTC(2026, 11, 19, 0, 0));
    expect(vietnamAt('2027-01-01', '00:30')).toBe(Date.UTC(2026, 11, 31, 17, 30));
  });
});
