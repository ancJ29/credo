import type { MantineColorsTuple } from '@mantine/core';
import { contrast, neutralOf } from './brandPalette';

/** Where a client's colour carries text: Mantine's filled parts, the header (its flat ground, and the sweep of the sign-in doors), the side menu's gradient. */
export type Surface = 'filled' | 'header' | 'menu';

/** The two inks: white, and the colour's darkest grey. */
type Ink = 'white' | 'dark';

/** The ratio small text needs against its ground. */
const MIN_RATIO = 4.5;

export const WHITE = '#ffffff';

/** The shades each surface spans under each ink, in drawing order: the first is where a gradient starts, a filled part's second its hover. */
const SPANS: Record<Surface, Record<Ink, readonly number[]>> = {
  filled: { white: [7, 8], dark: [7, 6] },
  header: { white: [7, 8, 9], dark: [5, 6, 7] },
  menu: { white: [9, 8], dark: [9, 8] },
};

/** The dark ink of a company's colour: the last of its neutral ten, a grey at the colour's hue. */
const darkInk = (colour: string) => neutralOf(colour)[9];

/** The ink's colour on the shades of one company colour (shade 7): white, or its darkest grey. */
const inkColour = (ink: Ink, shades: MantineColorsTuple) =>
  ink === 'white' ? WHITE : darkInk(shades[7]);

/** The ink that reads best on a plain `#rrggbb` colour itself, such as a mark drawn on the company's colour: white, or the colour's darkest grey, the one with the greater contrast. */
export const inkOn = (colour: string): string => {
  const dark = darkInk(colour);
  return contrast(colour, WHITE) >= contrast(colour, dark) ? WHITE : dark;
};

/** The last shade a span can move to, and the first. */
const DARKEST = 9;
const LIGHTEST = 0;

/** What the rule picks for one surface of one colour. */
export type Pick = {
  /** The ink. */
  ink: Ink;
  /** The ink's colour. */
  colour: string;
  /** The shades the surface spans, as the ink needs them; a shade may repeat where the span met an end. */
  span: readonly number[];
  /** The ratio of the ink against each shade of the span. */
  ratios: readonly number[];
  /** The least of the ratios. */
  least: number;
  /** Whether the least reaches 4.5:1. */
  passes: boolean;
};

/** The surface's span under an ink, moved `by` shades toward the ink's end: darker under white, lighter under dark. */
function attempt(shades: MantineColorsTuple, surface: Surface, ink: Ink, by: number): Pick {
  const span = SPANS[surface][ink].map((shade) =>
    ink === 'white' ? Math.min(shade + by, DARKEST) : Math.max(shade - by, LIGHTEST),
  );
  const colour = inkColour(ink, shades);
  const ratios = span.map((shade) => contrast(colour, shades[shade]));
  const least = Math.min(...ratios);
  return { ink, colour, span, ratios, least, passes: least >= MIN_RATIO };
}

/** A gradient from the first shade of a span to its last, as the `--mantine-color-brand-<n>` variables name them. */
export const gradientOf = (deg: number, span: readonly number[]) =>
  `linear-gradient(${deg}deg, var(--mantine-color-brand-${span[0]}) 0%, var(--mantine-color-brand-${span[span.length - 1]}) 100%)`;

/** The shade of a span nearest `own` (the company's own shade): the flat ground of the signed-in header, so a colour that takes dark ink shows its own colour and not a lighter one; the first on a tie. */
export const groundOf = (span: readonly number[], own: number) =>
  span.reduce((best, shade) => (Math.abs(shade - own) < Math.abs(best - own) ? shade : best));

/** White ink on the surface's plain span, whether it reads or not: what `onBrand` comes back with where no ink serves, and what a surface is compared with to tell whether the rule moved it. */
export const beforeOf = (shades: MantineColorsTuple, surface: Surface) =>
  attempt(shades, surface, 'white', 0);

/**
 * The ink for a surface of a client's colour: white where it reaches 4.5:1 against every shade of the
 * surface's span, else dark where it does; else the span moves a shade at a time, darker under white,
 * lighter under dark, the nearer pass winning and white on a tie. A colour no ink can serve comes back
 * with `passes` false and the white it had before the rule.
 */
export function onBrand(shades: MantineColorsTuple, surface: Surface): Pick {
  for (let by = 0; by <= DARKEST; by++) {
    for (const ink of ['white', 'dark'] as const) {
      const found = attempt(shades, surface, ink, by);
      if (found.passes) return found;
    }
  }
  return beforeOf(shades, surface);
}

/** What a link's rule picks for one colour: a shade of it, or the colour's darkest grey where no shade reads. */
export type Link = {
  /** The shade taken, or `null` where the darkest grey is. */
  shade: number | null;
  /** The text's colour, `#rrggbb`. */
  colour: string;
  /** What was taken, in words: `shade 7`, or `dark`. */
  name: string;
  /** The text's ratio on white. */
  ratio: number;
  /** The text as a stylesheet reads it: the brand's shade variable, or the grey itself. */
  value: string;
};

/**
 * The text of a link, or any brand-coloured text, on white: the first shade from `from` that reaches
 * 4.5:1 on white, a shade darker at a time; where none does, the colour's darkest grey (amber's case).
 */
export function onWhite(shades: MantineColorsTuple, from: number): Link {
  for (let shade = from; shade <= DARKEST; shade++) {
    const ratio = contrast(WHITE, shades[shade]);
    if (ratio >= MIN_RATIO)
      return {
        shade,
        colour: shades[shade],
        name: `shade ${shade}`,
        ratio,
        value: `var(--mantine-color-brand-${shade})`,
      };
  }
  const colour = darkInk(shades[7]);
  return { shade: null, colour, name: 'dark', ratio: contrast(WHITE, colour), value: colour };
}
