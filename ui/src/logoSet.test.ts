import { glyphStrokes, ICON_LETTERS, logoIsValid } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { inkOn } from './design-system/onBrand';
import { letterPath, logoLetter, logoSet, svgUrl } from './logoSet';

const STEEL = '#3e618c';
const pointsOf = (path: string) =>
  (path.match(/[ML][^MLZ]*/g) ?? []).map((part) => part.slice(1).split(' ').map(Number));
const pathOf = (drawing: string) => /<path d="([^"]+)"/.exec(drawing)![1];
const attribute = (drawing: string, name: string) =>
  new RegExp(`${name}="([^"]+)"`).exec(drawing)![1];

describe('the letter of a set', () => {
  it('reads a letter with marks as its plain one, a small letter as a capital, and keeps Đ and the digits', () => {
    expect(logoLetter('ă')).toBe('A');
    expect(logoLetter('Ê')).toBe('E');
    expect(logoLetter('m')).toBe('M');
    expect(logoLetter('đ')).toBe('Đ');
    expect(logoLetter(' 7')).toBe('7');
  });

  it('refuses a character with no drawing, and nothing typed', () => {
    expect(logoLetter('@')).toBeNull();
    expect(logoLetter('日')).toBeNull();
    expect(logoLetter('')).toBeNull();
    expect(logoLetter('  ')).toBeNull();
  });
});

describe('the set of a letter and a colour', () => {
  it('gives a valid set for every letter the app can draw', () => {
    for (const letter of ICON_LETTERS) {
      const set = logoSet(letter, STEEL);
      for (const drawing of Object.values(set)) {
        expect(logoIsValid(svgUrl(drawing)), letter).toBe(true);
        for (const [x, y] of pointsOf(pathOf(drawing))) {
          expect(x >= 11 && x <= 37 && y >= 12 && y <= 36, `${letter} stays in its box`).toBe(true);
        }
      }
    }
  });

  it('draws “M” on #3e618c as the sample: the square of 10-unit corners, its M one white line of 4 with round joins', () => {
    const { logo } = logoSet('M', STEEL);

    expect(pointsOf(pathOf(logo))).toEqual([
      [13, 33],
      [13, 15],
      [24, 27],
      [35, 15],
      [35, 33],
    ]);
    expect(attribute(logo, 'viewBox')).toBe('0 0 48 48');
    expect(attribute(logo, 'rx')).toBe('10');
    expect(attribute(logo, 'fill')).toBe(STEEL);
    expect(logo).toContain('fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"');
  });

  it('sets M and W 22 wide and 18 high and every other letter 16 wide and 20 high, in the middle', () => {
    const box = (letter: string) => {
      const points = pointsOf(letterPath(letter));
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    };

    expect(box('W')).toEqual([13, 35, 15, 33]);
    expect(box('M')).toEqual([13, 35, 15, 33]);
    expect(box('L')).toEqual([16, 32, 14, 34]);
    expect(box('Đ')).toEqual([14, 34, 14, 34]);
  });

  it('draws Đ with its bar from the left edge to the middle of the bowl, inside it', () => {
    const strokes = letterPath('Đ').split('M').slice(1);

    expect(strokes).toHaveLength(2);
    expect(pointsOf(`M${strokes[1]}`)).toEqual([
      [14, 24],
      [24, 24],
    ]);
  });

  it('closes every stroke that ends where it starts, with Z, and leaves the open ones open', () => {
    for (const letter of ICON_LETTERS) {
      const strokes = letterPath(letter).split('M').slice(1);
      const closed = glyphStrokes(letter)
        .slice(0, strokes.length)
        .map((points) => points[0].join() === points[points.length - 1].join());
      expect(
        strokes.map((stroke) => stroke.endsWith('Z')),
        letter,
      ).toEqual(closed);
    }
    expect(letterPath('M')).not.toContain('Z');
    expect(letterPath('B').endsWith('Z')).toBe(true);
  });

  it('draws a stroke that ends on another line half a line further in, so that its flat end leaves no gap (the A’s bar on its legs)', () => {
    const [, bar] = letterPath('A').split('M').slice(1);

    expect(pointsOf(`M${bar}`)).toEqual([
      [18, 24],
      [30, 24],
    ]);
  });

  it('makes the four drawings: the logo and tab icon rounded, the phone-app icon the full square, and the header logo white with the letter in the colour', () => {
    const set = logoSet('A', STEEL);

    expect(attribute(set.logo, 'rx')).toBe('10');
    expect(set.tab).toBe(set.logo);
    expect(attribute(set.app, 'rx')).toBe('0');
    expect(attribute(set.app, 'fill')).toBe(STEEL);
    expect(attribute(set.onColour, 'fill')).toBe('#ffffff');
    expect(attribute(set.onColour, 'stroke')).toBe(STEEL);
  });

  it('takes the dark ink for the letter on a pale colour, and in the header logo too', () => {
    const pale = '#ffe08a';
    const ink = inkOn(pale);
    const set = logoSet('A', pale);

    expect(ink).not.toBe('#ffffff');
    expect(attribute(set.logo, 'stroke')).toBe(ink);
    expect(attribute(set.onColour, 'stroke')).toBe(ink);
    expect(attribute(set.onColour, 'fill')).toBe('#ffffff');
  });
});
