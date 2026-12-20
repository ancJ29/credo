import { BREAK_QUERIES, CREDO_COLOUR } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { buildPalette, tenOf } from '../design-system/brandPalette';
import { ANGLES } from '../design-system/tokens';
import { type FontFace, landingStyle, SWEEP_DEG } from './style';

const FACES: FontFace[] = [
  { weight: 400, file: 'a.woff2', range: 'U+0000-00FF', url: '/assets/a-1.woff2' },
  { weight: 600, file: 'b.woff2', range: 'U+0102-0103', url: '/assets/b-2.woff2' },
];

describe('the landing’s stylesheet', () => {
  const css = landingStyle(FACES);

  it('names each file of the typeface by the address the build gave it, with its weight and characters', () => {
    expect(css).toContain(
      "@font-face{font-family:'Be Vietnam Pro';font-style:normal;font-display:swap;font-weight:400;src:url(/assets/a-1.woff2) format('woff2');unicode-range:U+0000-00FF}",
    );
    expect(css).toContain('font-weight:600;src:url(/assets/b-2.woff2)');
    expect(landingStyle([])).not.toContain('@font-face');
  });

  it('holds only colours the app’s palette of credo’s colour makes, and none typed', () => {
    const palette = buildPalette(CREDO_COLOUR);
    const made = new Set<string>([
      ...tenOf(CREDO_COLOUR),
      ...Object.values(palette).filter((value): value is string => typeof value === 'string'),
    ]);
    const written = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(written.length).toBeGreaterThan(5);
    expect(written.filter((colour) => !made.has(colour))).toEqual([]);
    expect(css).not.toMatch(/\b(?:rgb|hsl)a?\(/);
  });

  it('sweeps at the angle of the app’s own doors', () => {
    expect(SWEEP_DEG).toBe(ANGLES.header);
    expect(css).toContain(`linear-gradient(${ANGLES.header}deg,`);
  });

  it('sets the layout by the app’s breaks: one column, two from 768, four across and the closing pair from 1200', () => {
    expect(css).toContain(`@media ${BREAK_QUERIES['from-tablet']}{`);
    expect(css).toContain(`@media ${BREAK_QUERIES.wide}{`);
    const [, tablet, wide] = css.split('@media ');
    expect(tablet).toContain('.cards ul,.steps ol{grid-template-columns:repeat(2');
    expect(wide).toContain('.steps ol{grid-template-columns:repeat(4');
    expect(wide).toContain('.pair{grid-template-columns:repeat(2');
  });

  it('writes no script and no import', () => {
    expect(css).not.toMatch(/<|@import/);
  });
});
