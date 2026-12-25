import { describe, expect, it } from 'vitest';
import { addDays, atMinute } from './days';

describe('the days', () => {
  it('are read as Vietnam wrote them, and what is not a day is refused', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(new Date(atMinute('2026-10-30', 450)).toISOString()).toBe('2026-10-30T00:30:00.000Z');
    expect(() => addDays('2026-02-30', 1)).toThrow('not a day');
    expect(() => addDays('30/10/2026', 1)).toThrow('not a day');
  });
});
