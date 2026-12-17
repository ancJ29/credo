import type { CSSVariablesResolver } from '@mantine/core';
import { buildPalette, contrast, onTint } from './brandPalette';
import { beforeOf, gradientOf, groundOf, onBrand, onWhite } from './onBrand';
import {
  ANGLES,
  BRAND_TEXT_FROM,
  FRAME_VALUES,
  HEADER_WASHES,
  MENU_WASHES,
  type ROLES,
  TOKENS,
} from './tokens';

/** The least contrast of the brand's light variant: its words (shade 9) on its tint (shade 1). */
const MIN_LIGHT_RATIO = 4.5;

/** What each role of `ROLES` is written as before the company's colour moves it: a shade of the palette, or a plain value. The two that follow the colour (`brand-text`, `on-brand-tint`) are written over their start below. */
const STARTS = {
  surface: 'var(--mantine-color-neutral-0)',
  'surface-sunken': 'var(--mantine-color-neutral-1)',
  text: 'var(--mantine-color-neutral-8)',
  'text-muted': 'var(--mantine-color-neutral-7)',
  border: 'var(--mantine-color-neutral-2)',
  'border-strong': 'var(--mantine-color-neutral-3)',
  'hover-ink': 'rgba(0, 0, 0, 0.04)',
  'brand-text': `var(--mantine-color-brand-${BRAND_TEXT_FROM})`,
  'brand-tint': 'var(--mantine-color-brand-0)',
  'brand-tint-strong': 'var(--mantine-color-brand-1)',
  'brand-line': 'var(--mantine-color-brand-2)',
  'on-brand-tint': 'var(--mantine-color-brand-7)',
  tip: 'var(--mantine-color-neutral-8)',
  'on-tip': '#fff',
  'warning-text': 'var(--mantine-color-warning-filled)',
  'warning-dot': '#f76707',
} satisfies Record<keyof typeof ROLES, string>;

/** `#rrggbb` as `rgba(r, g, b, share)`, the share written as a decimal as the stylesheet's own were. */
const wash = (hex: string, percent: number) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${percent / 100})`;
};

/** The name of a department's colour variable (without its `--credo-`), by its slot, 1 to 9: the one place the name is built. */
const deptName = (slot: number) => `dept-${slot}`;

/** A department's colour as a CSS value (`var(--credo-dept-<slot>)`), by its slot, 1 to 9: what every part that draws a department in its colour reads, beside the writer of the variable below. */
export const deptColour = (slot: number) => `var(--credo-${deptName(slot)})`;

/**
 * Writes the roles (`tokens.ts`) and the frame's values, which Mantine has no slot for, as
 * `--credo-<name>` variables; and what follows the client's colour: the palette's nine department colours
 * (`--credo-dept-1` to `-9`), the locked avatar's ground, the account tile's letter and the text on a tint, the text on the filled parts, the header and the
 * menu (`--credo-on-filled`, `-on-header`, `-on-menu`), the header's flat ground, the header's and menu's gradients over the
 * shades `onBrand` picks, and each wash at its share of the ground's text. Where the filled parts'
 * shades move, Mantine's own `filled` and `filled-hover` of the brand follow (the parts that read
 * them by name: a button without a colour, the check), and its `text` stays at the main shade.
 */
export const credoVariables: CSSVariablesResolver = (theme) => {
  const shades = theme.colors['brand'];
  const [filled, header, menu] = (['filled', 'header', 'menu'] as const).map((surface) =>
    onBrand(shades, surface),
  );
  const moved = filled.span.join() !== beforeOf(shades, 'filled').span.join();
  const follows: Record<string, string> = {
    'on-filled': filled.colour,
    'on-header': header.colour,
    'on-menu': menu.colour,
    'header-ground': `var(--mantine-color-brand-${groundOf(header.span, TOKENS.primaryShade)})`,
    'header-gradient': gradientOf(ANGLES.header, header.span),
    'menu-gradient': gradientOf(ANGLES.menu, menu.span),
  };
  for (const [role, share] of Object.entries(HEADER_WASHES))
    follows[role] = wash(header.colour, share);
  for (const [role, share] of Object.entries(MENU_WASHES)) follows[role] = wash(menu.colour, share);
  const light: Record<string, string> = moved
    ? {
        '--mantine-color-brand-filled': `var(--mantine-color-brand-${filled.span[0]})`,
        '--mantine-color-brand-filled-hover': `var(--mantine-color-brand-${filled.span[1]})`,
      }
    : {};
  // Mantine's `light` variant reads shade 9 on shade 1; a light colour's shade 9 stays light, so
  // where it falls under 4.5:1 there the words take the text on a tint.
  if (contrast(shades[9], shades[1]) < MIN_LIGHT_RATIO)
    light['--mantine-color-brand-light-color'] = onTint(shades[TOKENS.primaryShade]);
  // Brand-coloured text on white follows the rule: Mantine's links, its brand text and outline from
  // the main shade, the frame's brand text from 7 (`--credo-brand-text`).
  const link = onWhite(shades, TOKENS.primaryShade).value;
  follows['brand-text'] = onWhite(shades, BRAND_TEXT_FROM).value;
  // The palette's own colours (`brandPalette.ts`), made from the company's colour (shade 7).
  const colour = shades[TOKENS.primaryShade];
  const palette = buildPalette(colour);
  palette.departments.forEach((made, at) => {
    follows[deptName(at + 1)] = made;
  });
  follows['avatar-off'] = palette.avatarOff;
  // Text on either tint, the account's letter too: the colour itself where it reads there, else darkened until it does.
  follows['on-brand-tint'] = onTint(colour);
  return {
    variables: Object.fromEntries(
      Object.entries({ ...STARTS, ...FRAME_VALUES, ...follows }).map(([name, value]) => [
        `--credo-${name}`,
        value,
      ]),
    ),
    light: {
      ...light,
      '--mantine-color-anchor': link,
      '--mantine-color-dimmed': 'var(--credo-text-muted)',
      '--mantine-color-brand-text': link,
      '--mantine-color-brand-outline': link,
      // A field's error: the danger of the palette, as Mantine's `error` reads it.
      '--mantine-color-error': 'var(--mantine-color-danger-filled)',
      '--mantine-color-success': 'var(--mantine-color-success-filled)',
    },
    dark: {},
  };
};
