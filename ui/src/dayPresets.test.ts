import { describe, expect, it } from 'vitest';
import { DAY_PRESETS, presetOf, presetRange, rangeOf, rangeText } from './dayPresets';

// 2026-12-22 is a Tuesday; its week runs Monday the 21st to Sunday the 27th.
const TODAY = '2026-12-22';

describe('the presets of a day range', () => {
  it('name one day or a Monday-to-Sunday week against today', () => {
    expect(DAY_PRESETS.map((preset) => presetRange(preset, TODAY))).toEqual([
      { day: '2026-12-22', to: '2026-12-22' },
      { day: '2026-12-21', to: '2026-12-21' },
      { day: '2026-12-23', to: '2026-12-23' },
      { day: '2026-12-21', to: '2026-12-27' },
      { day: '2026-12-14', to: '2026-12-20' },
      { day: '2026-12-28', to: '2027-01-03' },
    ]);
  });

  it('keep a Sunday in the week it ends and a Monday in the week it starts', () => {
    expect(presetRange('thisWeek', '2026-12-27')).toEqual({ day: '2026-12-21', to: '2026-12-27' });
    expect(presetRange('thisWeek', '2026-12-21')).toEqual({ day: '2026-12-21', to: '2026-12-27' });
    expect(presetRange('lastWeek', '2026-12-28')).toEqual({ day: '2026-12-21', to: '2026-12-27' });
  });

  it('say which preset a range is, among all or among those a list offers, and none for another range', () => {
    expect(presetOf({ day: '2026-12-21', to: '2026-12-27' }, TODAY)).toBe('thisWeek');
    expect(presetOf({ day: '2026-12-22', to: '2026-12-22' }, TODAY)).toBe('today');
    expect(
      presetOf({ day: '2026-12-23', to: '2026-12-23' }, TODAY, ['today', 'thisWeek']),
    ).toBeNull();
    expect(presetOf({ day: '2026-12-21', to: '2026-12-26' }, TODAY)).toBeNull();
  });
});

describe('a range as one text', () => {
  it('reads what it writes, and nothing from a text that is no range', () => {
    const range = { day: '2026-12-21', to: '2026-12-27' };
    expect(rangeText(range)).toBe('2026-12-21..2026-12-27');
    expect(rangeOf(rangeText(range))).toEqual(range);
    for (const bad of [
      '',
      '2026-12-21',
      '2026-12-27..2026-12-21',
      '2026-12-21..x',
      'x..2026-12-21',
      '2026-12-21..2026-12-22..2026-12-23',
      undefined,
      7,
    ]) {
      expect(rangeOf(bad)).toBeNull();
    }
  });
});
