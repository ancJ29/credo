import { describe, expect, it } from 'vitest';
import { themeOf, shadesOf } from './appTheme';
import { credoVariables } from './cssVariables';
import { contrast, inkOn, onBrand, onWhite, beforeOf, type Surface } from './onBrand';
import { neutralOf } from './brandPalette';
import { PALETTES } from './palettes';
import { TOKENS } from './tokens';

const SURFACES: Surface[] = ['filled', 'header', 'menu'];
const WHITE = '#ffffff';

const stock = PALETTES.map(({ name, shades }) => ({ name, shades: shadesOf(shades[7]) }));

/** The ratio of a pick's ink against each shade of its span, worked out here, never read from the pick. */
const ratiosOf = (colour: string, shades: readonly string[], span: readonly number[]) =>
  span.map((shade) => contrast(colour, shades[shade]));

describe('onBrand', () => {
  it('gives every surface of every stock colour a text at 4.5:1 or more against every shade of its span', () => {
    expect(stock).toHaveLength(6);
    for (const { name, shades } of stock) {
      for (const surface of SURFACES) {
        const pick = onBrand(shades, surface);
        const found = ratiosOf(pick.colour, shades, pick.span);
        expect(Math.min(...found), `${name} ${surface}`).toBeGreaterThanOrEqual(4.5);
        expect(pick.passes).toBe(true);
        expect(pick.least).toBe(Math.min(...found));
      }
    }
  });

  it('finds a pass on every surface for each of 4,096 typed colours and five named ones', () => {
    const steps = Array.from({ length: 16 }, (_, at) => at * 17);
    const typed = steps.flatMap((red) =>
      steps.flatMap((green) =>
        steps.map(
          (blue) => `#${[red, green, blue].map((n) => n.toString(16).padStart(2, '0')).join('')}`,
        ),
      ),
    );
    const named = ['#ffeb3b', '#00ffff', '#ffbf00', '#ff0000', '#808080'];
    expect(typed).toHaveLength(4096);
    const failed = [...typed, ...named].flatMap((colour) =>
      SURFACES.filter((surface) => !onBrand(shadesOf(colour), surface).passes).map(
        (surface) => `${colour} ${surface}`,
      ),
    );
    expect(failed).toEqual([]);
    // Alone on the Mac 2.9 s (neutralOf's palette made once for each of the 4,101 colours); the whole
    // gate's load took it past vitest's 5 s (batch 24), and GitHub's runner is about six times slower.
  }, 30_000);

  it('a colour no text can serve says so, with the white from before the rule', () => {
    const grey = Array.from({ length: 10 }, () => '#777777') as unknown as ReturnType<
      typeof shadesOf
    >;
    const pick = onBrand(grey, 'filled');
    expect(pick.passes).toBe(false);
    expect(pick.ink).toBe('white');
    expect(pick.span).toEqual([7, 8]);
  });

  it('keeps white wherever it passes, so every stock colour keeps its spans from before the rule', () => {
    for (const name of ['steel', 'brick', 'bronze', 'plum', 'indigo']) {
      const shades = stock.find((each) => each.name === name)!.shades;
      for (const surface of SURFACES) {
        const pick = onBrand(shades, surface);
        expect(pick.ink, `${name} ${surface}`).toBe('white');
        expect(pick.span).toEqual(beforeOf(shades, surface).span);
      }
    }
    // Emerald's shade 7 reads white, so its buttons stay white now that they start at 7.
    const emerald = stock.find((each) => each.name === 'emerald')!.shades;
    for (const surface of SURFACES) expect(onBrand(emerald, surface).ink).toBe('white');
  });

  it('refuses white on a light typed colour’s shade 7, the planted failing pair', () => {
    const light = shadesOf('#d97757');
    expect(contrast(WHITE, light[7])).toBeLessThan(4.5);
    const pick = onBrand(light, 'filled');
    expect(pick.ink).toBe('dark');
    expect(pick.span).toEqual([7, 6]);
    expect(contrast(pick.colour, light[7])).toBeGreaterThanOrEqual(4.5);
  });

  it('draws dark as the colour’s own darkest grey, read from the theme, a grey at its hue', () => {
    const neutral = themeOf('#d97757').colors!['neutral'];
    const light = shadesOf('#d97757');
    expect(onBrand(light, 'filled').colour).toBe(neutral![9]);
    expect(onBrand(light, 'filled').colour).toBe('#25130d');
    // Another colour's darkest grey is its own.
    expect(onBrand(shadesOf('#ffbf00'), 'filled').colour).toBe(neutralOf('#ffbf00')[9]);
    expect(neutralOf('#ffbf00')[9]).not.toBe(neutralOf('#d97757')[9]);
  });

  const NAMED = ['#ffeb3b', '#00ffff', '#ffbf00', '#ff0000', '#808080', '#d97757', '#2f7d6d'];

  it('every stock and typed colour’s links and brand text reach 4.5:1 on white, amber by the dark grey', () => {
    const steps = Array.from({ length: 16 }, (_, at) => at * 17);
    const typed = steps.flatMap((red) =>
      steps.flatMap((green) =>
        steps.map(
          (blue) => `#${[red, green, blue].map((n) => n.toString(16).padStart(2, '0')).join('')}`,
        ),
      ),
    );
    expect(typed).toHaveLength(4096);
    const colours = [...stock.map(({ shades }) => shades), ...[...typed, ...NAMED].map(shadesOf)];
    expect(colours).toHaveLength(6 + 4096 + NAMED.length);
    const failed = colours.flatMap((shades, at) =>
      [7, 8]
        .filter((from) => {
          const link = onWhite(shades, from);
          // The ratio is worked out here from the colour taken, never read from the link.
          return (
            contrast(WHITE, link.colour) < 4.5 ||
            link.colour !== (link.shade === null ? neutralOf(shades[7])[9] : shades[link.shade])
          );
        })
        .map((from) => `${at} from ${from}`),
    );
    expect(failed).toEqual([]);
    const amber = onWhite(shadesOf('#ffbf00'), 7);
    expect(amber.shade).toBeNull();
    expect(amber.colour).toBe(themeOf('#ffbf00').colors!['neutral']![9]);
  });

  it('Mantine’s links, brand text and outline, and the frame’s brand text, are written from the rule', () => {
    for (const colour of ['#047857', '#2f7d6d', '#ffbf00', '#3e618c']) {
      const shades = shadesOf(colour);
      const written = credoVariables(themeOf(colour) as never);
      const link = onWhite(shades, 7).value;
      for (const name of ['anchor', 'brand-text', 'brand-outline'])
        expect(written.light[`--mantine-color-${name}`], `${colour} ${name}`).toBe(link);
      expect(written.variables['--credo-brand-text']).toBe(onWhite(shades, 7).value);
    }
  });

  it('emerald’s shade 6 as a link is refused, the planted failing pair', () => {
    const emerald = stock.find((each) => each.name === 'emerald')!.shades;
    expect(contrast(WHITE, emerald[6])).toBeLessThan(4.5);
    const link = onWhite(emerald, 6);
    expect(link.shade).toBe(7);
    expect(contrast(WHITE, emerald[7])).toBeGreaterThanOrEqual(4.5);
    expect(link.ratio).toBe(contrast(WHITE, emerald[7]));
  });

  it('a start that passes is kept: the back link and every link start at 7, steel’s and brick’s too', () => {
    for (const { name, shades } of stock) {
      expect(onWhite(shades, 7).shade, `${name} brand text`).toBe(7);
    }
    expect(onWhite(shadesOf('#2f7d6d'), 7).shade).toBe(7);
    for (const name of ['steel', 'brick']) {
      const shades = stock.find((each) => each.name === name)!.shades;
      expect(contrast(WHITE, shades[7])).toBeGreaterThanOrEqual(4.5);
      expect(onWhite(shades, TOKENS.primaryShade).shade, `${name} link`).toBe(7);
    }
  });
});

describe('inkOn', () => {
  it('is white on a dark colour and the colour’s own darkest grey on a light one, the one that reads better', () => {
    expect(inkOn('#047857')).toBe(WHITE);
    expect(inkOn('#ffd54f')).toBe(neutralOf('#ffd54f')[9]);
    for (const colour of ['#047857', '#ffd54f', '#808080'])
      expect(contrast(colour, inkOn(colour))).toBeGreaterThanOrEqual(
        Math.max(contrast(colour, WHITE), contrast(colour, neutralOf(colour)[9])) - 1e-9,
      );
  });
});
