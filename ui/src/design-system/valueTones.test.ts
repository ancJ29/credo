import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { themeOf } from './appTheme';
import { contrast } from './onBrand';
import { NEUTRAL } from './palettes';
import { hashFrom, VALUE_TONES } from './tokens';

const theme = mergeMantineTheme(DEFAULT_THEME, themeOf('#2563eb'));
const INKS: Record<string, string> = {
  'var(--mantine-color-white)': '#ffffff',
  // `--credo-text` is the neutral palette's shade 8
  'var(--credo-text)': NEUTRAL[8],
};
const hexOf = (color: string) => {
  const [name, shade] = color.split('.');
  return theme.colors[name][Number(shade)];
};

describe('VALUE_TONES', () => {
  it('keeps the six hues, two tones of each', () => {
    const hues = VALUE_TONES.map((tone) => tone.color.split('.')[0]);
    expect([...new Set(hues)].sort()).toEqual([
      'blue',
      'brown',
      'green',
      'orange',
      'red',
      'yellow',
    ]);
    expect(VALUE_TONES).toHaveLength(12);
    expect(new Set(VALUE_TONES.map((tone) => tone.color)).size).toBe(12);
  });

  it('gives every tone 4.5:1 or more with its ink (break 5)', () => {
    for (const tone of VALUE_TONES) {
      const ink = INKS[tone.ink];
      expect(ink, `${tone.color}'s ink`).toBeDefined();
      expect(contrast(hexOf(tone.color), ink), tone.color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('hands out its tones by a stable hash', () => {
    expect(hashFrom('Kế toán')).toBe(hashFrom('Kế toán'));
    expect(VALUE_TONES).toContain(hashFrom('Văn phòng'));
  });
});
