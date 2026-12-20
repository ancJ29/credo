import { describe, expect, it } from 'vitest';
import { fontFilesOf, SUBSETS } from './fonts';

/** The shape of the package's own stylesheet for one weight. */
const sheet = (weight: number, subsets: readonly string[]) =>
  subsets
    .map(
      (subset) => `/* be-vietnam-pro-${subset}-${weight}-normal */
@font-face {
  font-family: 'Be Vietnam Pro';
  font-weight: ${weight};
  src: url(./files/be-vietnam-pro-${subset}-${weight}-normal.woff2) format('woff2');
  unicode-range: U+${subset.length},U+0300-0301;
}
`,
    )
    .join('\n');

describe('the typeface’s files', () => {
  it('are the Vietnamese and Latin subsets of a weight, with the characters the package gives each', () => {
    expect(SUBSETS).toEqual(['vietnamese', 'latin']);
    expect(fontFilesOf(sheet(400, ['latin-ext', 'vietnamese', 'latin']), 400)).toEqual([
      {
        weight: 400,
        file: 'be-vietnam-pro-vietnamese-400-normal.woff2',
        range: 'U+10,U+0300-0301',
      },
      { weight: 400, file: 'be-vietnam-pro-latin-400-normal.woff2', range: 'U+5,U+0300-0301' },
    ]);
  });

  it('stop the build where a subset or a weight is missing from the stylesheet', () => {
    expect(() => fontFilesOf(sheet(400, ['latin']), 400)).toThrow('has no vietnamese subset');
    expect(() => fontFilesOf(sheet(600, ['vietnamese', 'latin']), 400)).toThrow(
      "the typeface's 400 stylesheet",
    );
  });
});
