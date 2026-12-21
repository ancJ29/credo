import { glyphStrokes, ICON_LETTERS, logoIsValid } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { inkOn } from './design-system/onBrand';
import { drawnLogos, letterPath, logoLetter, logoSet, markLettersOf, svgUrl } from './logoSet';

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

  it('draws a stroke that meets another line square half a line further in, so that its flat end leaves no gap (the E’s bar on its stem), and one that meets it slanted where it meets it (the A’s bar on its legs)', () => {
    const [, bar] = letterPath('A').split('M').slice(1);
    const [, middle] = letterPath('E').split('M').slice(1);

    expect(pointsOf(`M${bar}`)).toEqual([
      [20, 24],
      [28, 24],
    ]);
    expect(pointsOf(`M${middle}`)[0]).toEqual([14, 24]);
  });

  it('draws an end that meets another line with both corners of its flat end inside that line, so none sticks out: the 4’s top and the R’s bowl too', () => {
    const near = (point: number[], [[x1, y1], [x2, y2]]: number[][]) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const along = Math.min(
        1,
        Math.max(0, ((point[0] - x1) * dx + (point[1] - y1) * dy) / (dx * dx + dy * dy)),
      );
      return Math.hypot(point[0] - x1 - along * dx, point[1] - y1 - along * dy);
    };
    const reach = 2.01;
    let met = 0;
    for (const letter of ICON_LETTERS) {
      const strokes = letterPath(letter)
        .split('M')
        .slice(1)
        .filter((one) => !one.endsWith('Z'))
        .map((one) => pointsOf(`M${one}`));
      const lines = strokes.map((points) => points.slice(1).map((to, at) => [points[at], to]));
      strokes.forEach((points, of) => {
        const last = points.length - 1;
        [
          [points[0], points[1], 0],
          [points[last], points[last - 1], last - 1],
        ].forEach(([end, from, at]) => {
          const e = end as number[];
          const f = from as number[];
          const others = lines.flatMap((own, index) =>
            own.filter((_, n) => index !== of || n !== at),
          );
          if (!others.some((line) => near(e, line) <= reach)) return;
          met += 1;
          const length = Math.hypot(e[0] - f[0], e[1] - f[1]);
          const side = [(-(e[1] - f[1]) / length) * 2, ((e[0] - f[0]) / length) * 2];
          for (const sign of [1, -1]) {
            const corner = [e[0] + sign * side[0], e[1] + sign * side[1]];
            expect(
              others.some((line) => near(corner, line) <= reach),
              `${letter}: a corner of the end at ${e.join(',')} sticks out`,
            ).toBe(true);
          }
        });
      });
    }
    expect(met).toBeGreaterThan(10);
  });

  it('draws no two open strokes of a letter that share an end, so that the 4’s slanted stroke and its stem are one line with a round corner', () => {
    for (const letter of ICON_LETTERS) {
      const ends = letterPath(letter)
        .split('M')
        .slice(1)
        .filter((one) => !one.endsWith('Z'))
        .flatMap((one) => {
          const points = pointsOf(`M${one}`);
          return [points[0], points[points.length - 1]].map((end) => end.join(','));
        });
      expect(new Set(ends).size, `${letter}: two strokes end at one point`).toBe(ends.length);
    }
    expect(letterPath('4')).toBe('M32 24L16 24L28 14L28 34');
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

describe('drawnLogos, what a screen draws for a company with no logo', () => {
  it('is the maker’s logo and the coloured header’s of the name’s first letter in the colour, as addresses', () => {
    expect(drawnLogos('Acme', STEEL)).toEqual({
      logo: svgUrl(logoSet('A', STEEL).logo),
      onColour: svgUrl(logoSet('A', STEEL).onColour),
    });
  });

  it('draws what the tab icon draws for a first letter the app cannot draw: the next one it can, and C where none', () => {
    expect(drawnLogos('!Bao', STEEL).logo).toBe(svgUrl(logoSet('B', STEEL).logo));
    expect(drawnLogos('!?', STEEL).logo).toBe(svgUrl(logoSet('C', STEEL).logo));
    expect(drawnLogos('!?', STEEL, 'xy').logo).toBe(svgUrl(logoSet('X', STEEL).logo));
  });
});

describe('a set of two letters', () => {
  const paths = (drawing: string) =>
    [
      ...drawing.matchAll(/<path transform="translate\(([-\d.]+) 6\) scale\(0\.75\)" d="([^"]+)"/g),
    ].map((one) => ({ tx: Number(one[1]), d: one[2] }));

  it('draws one letter exactly as before: one path, no transform', () => {
    const one = logoSet('A', STEEL).logo;
    expect(one).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="${STEEL}"/><path d="${letterPath('A')}" fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/></svg>`,
    );
    expect(one).not.toContain('transform');
  });

  it('draws two letters as two paths at three quarters, the pair in the middle, TH at -3 and 15', () => {
    const [first, second] = paths(logoSet('TH', STEEL).logo);
    expect(first).toEqual({ tx: -3, d: letterPath('T') });
    expect(second).toEqual({ tx: 15, d: letterPath('H') });
    expect(paths(logoSet('TH', STEEL).app)).toHaveLength(2);
    expect(attribute(logoSet('TH', STEEL).logo, 'stroke-width')).toBe('4');
  });

  it('keeps the widest pair, MW, inside the square, at -5.25 and 17.25', () => {
    const drawn = paths(logoSet('MW', STEEL).logo);
    expect(drawn.map((one) => one.tx)).toEqual([-5.25, 17.25]);
    for (const { tx, d } of drawn)
      for (const [x, y] of pointsOf(d)) {
        const at = tx + 0.75 * x;
        expect(at >= 2 && at <= 46 && 6 + 0.75 * y >= 6 && 6 + 0.75 * y <= 42).toBe(true);
      }
  });
});

describe('the letters a company was given', () => {
  it('are drawn by drawnLogos where drawable, and the name’s letter where not or none', () => {
    expect(drawnLogos('Acme', STEEL, '', 'TH')).toEqual({
      logo: svgUrl(logoSet('TH', STEEL).logo),
      onColour: svgUrl(logoSet('TH', STEEL).onColour),
    });
    expect(drawnLogos('Acme', STEEL, '', 'T@')).toEqual(drawnLogos('Acme', STEEL));
    expect(drawnLogos('Acme', STEEL, '', undefined)).toEqual(drawnLogos('Acme', STEEL));
  });

  it('are read from what is typed: capitals, marks and spaces dropped, two kept, none for nothing, a letter the app cannot draw left in', () => {
    expect(markLettersOf('th')).toBe('TH');
    expect(markLettersOf(' t h x')).toBe('TH');
    expect(markLettersOf('Đă')).toBe('ĐA');
    expect(markLettersOf('  ')).toBeUndefined();
    expect(markLettersOf('')).toBeUndefined();
    expect(markLettersOf('t@')).toBe('T@');
  });
});
