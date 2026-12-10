// Mantine's own rules first: the theme's classes below must come after them in any build, and
// where the theme is shared with a lazy chunk (the gallery) a bundler may hoist it ahead of the entry.
import '@mantine/core/styles.css';
// Dates' own rules come after the core's.
import '@mantine/dates/styles.css';
import { DateInput } from '@mantine/dates';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import {
  Badge,
  Button,
  Checkbox,
  CloseButton,
  createTheme,
  Divider,
  Input,
  type MantineColorsTuple,
  Menu,
  Modal,
  MultiSelect,
  NumberInput,
  PasswordInput,
  rem,
  Select,
  Switch,
  Table,
  Tabs,
  Title,
  defaultVariantColorsResolver,
  type VariantColorsResolver,
} from '@mantine/core';
import { gradientOf, onBrand, type Pick, beforeOf } from './onBrand';
import { NEUTRAL, paletteOfColour } from './palettes';
import fieldError from '../components/atoms/FieldError.module.css';
import classes from './theme.module.css';
import { RADII, SPACING, TOKENS, WEIGHTS } from './tokens';

// A typed day is read in the box's own format (day, month, year), which dayjs does only with this plugin.
dayjs.extend(customParseFormat);

/** A day typed into a date box, read strictly as day, month and year: 30/02/2026 is no day, and is not rolled into March. A space around it is trimmed, and a day padded in one part only (5/09/2026, 05/9/2026) is the day it says. */
const readDay = (typed: string) => {
  const day = dayjs(typed.trim(), ['DD/MM/YYYY', 'D/M/YYYY', 'D/MM/YYYY', 'DD/M/YYYY'], true);
  return day.isValid() ? day.format('YYYY-MM-DD') : null;
};

const FONT = '"Be Vietnam Pro", sans-serif';

/** The old app's own grey, green and red, in place of Mantine's. They stay fixed: no tenant sets them. */
const GRAY: MantineColorsTuple = [
  '#f9fafb',
  '#f3f4f6',
  '#e5e7eb',
  '#d1d5db',
  '#9ca3af',
  '#6b7280',
  '#4b5563',
  '#374151',
  '#1f2937',
  '#111827',
];
const GREEN: MantineColorsTuple = [
  '#f0fdf4',
  '#dcfce7',
  '#bbf7d0',
  '#86efac',
  '#4ade80',
  '#22c55e',
  '#16a34a',
  '#15803d',
  '#166534',
  '#14532d',
];
const RED: MantineColorsTuple = [
  '#fef2f2',
  '#fee2e2',
  '#fecaca',
  '#fca5a5',
  '#f87171',
  '#ef4444',
  '#dc2626',
  '#b91c1c',
  '#991b1b',
  '#7f1d1d',
];

/** Brown, which Mantine lacks: a value's tone (`VALUE_TONES` in `tokens.ts`) is picked from it among the other hues. */
const BROWN: MantineColorsTuple = [
  '#faf3ee',
  '#efe0d3',
  '#e0c4ab',
  '#cfa282',
  '#bf8660',
  '#a96d46',
  '#8f5636',
  '#744229',
  '#5b331f',
  '#432415',
];

/** Orange, Mantine's own up to shade 7 and deeper at 8 and 9, so a value's tone drawn on them reaches 4.5:1 with white (Mantine's own 8 and 9 reach 3.58 and 4.30). */
const ORANGE: MantineColorsTuple = [
  '#fff4e6',
  '#ffe8cc',
  '#ffd8a8',
  '#ffc078',
  '#ffa94d',
  '#ff922b',
  '#fd7e14',
  '#f76707',
  '#c2410c',
  '#9a3412',
];

/** The header's ground, the brand's gradient over the shades the rule picks (`--credo-header-gradient`, written by `credoVariables`): the header, the sign-in band and the buttons beside it. */
export const BRAND_GRADIENT = 'var(--credo-header-gradient)';

/** The signed-in header's ground, one flat colour: the shade of the header's span nearest the company's own (`--credo-header-ground`, written by `credoVariables`). The sign-in doors keep the sweep. */
export const HEADER_GROUND = 'var(--credo-header-ground)';

/** The side menu's ground, over the shades the rule picks (`--credo-menu-gradient`). */
export const MENU_GRADIENT = 'var(--credo-menu-gradient)';

type Rgb = [number, number, number];

const mix = (from: Rgb, to: Rgb, share: number) =>
  from.map((value, i) => Math.round(value + (to[i] - value) * share)) as Rgb;

const hexOf = (rgb: Rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

/** How far shades 0 to 6 sit toward white, and shades 8 and 9 toward black. */
const TOWARD_WHITE = [0.92, 0.82, 0.68, 0.5, 0.32, 0.16, 0.06];
const TOWARD_BLACK = [0.2, 0.38];

/**
 * Ten shades of a brand colour, the lightest first; shade 7 is the colour itself. A colour that is
 * a stock palette's shade 7, in any case, draws that palette's own ten (the old app's lookup); any
 * other is mixed.
 */
export function shadesOf(colour: string) {
  const stock = paletteOfColour(colour);
  if (stock) return [...stock.shades] as unknown as MantineColorsTuple;
  const base = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) as Rgb;
  return [
    ...TOWARD_WHITE.map((share) => hexOf(mix(base, [255, 255, 255], share))),
    hexOf(base),
    ...TOWARD_BLACK.map((share) => hexOf(mix(base, [0, 0, 0], share))),
  ] as unknown as MantineColorsTuple;
}

/** The pick's text as Mantine names it: its own white, or the dark grey itself. */
const textOf = (pick: Pick) => (pick.ink === 'white' ? 'var(--mantine-color-white)' : pick.colour);

/**
 * Mantine's filled and gradient parts of the brand, with the text the rule picks for the colour: the
 * filled parts' ground and hover at the shades it names, the gradient button over the header's.
 * Where the rule keeps white at the shades before the rule the result is Mantine's own.
 */
const variantColorResolver: VariantColorsResolver = (input) => {
  const base = defaultVariantColorsResolver(input);
  if (input.color !== 'brand') return base;
  const shades = input.theme.colors['brand'];
  const surface =
    input.variant === 'filled' ? 'filled' : input.variant === 'gradient' ? 'header' : null;
  if (!surface) return base;
  const pick = onBrand(shades, surface);
  const before = beforeOf(shades, surface);
  if (pick.ink === before.ink && pick.span.join() === before.span.join()) return base;
  if (surface === 'header')
    return {
      ...base,
      background: gradientOf(TOKENS.buttonGradient.deg, pick.span),
      color: textOf(pick),
    };
  return {
    ...base,
    background: `var(--mantine-color-brand-${pick.span[0]})`,
    hover: `var(--mantine-color-brand-${pick.span[1]})`,
    color: textOf(pick),
  };
};

/**
 * The old app's look, coloured by the tenant's brand: only `brand` follows the tenant; the greys,
 * the green, the red, the font, the radii, the shadows and the boxed fields are fixed. Also the
 * design system's own entries: the main shade, a small-cornered badge, a table row's pale hover, a
 * centred dialog with a large title, the gradient button and a labelled divider. Light only.
 * `nothingFound` is the word a drop-down's search shows when no option matches, in the language shown
 * (the theme sits outside the words, so the provider hands it in).
 */
export const themeOf = (colour: string, nothingFound = '') => {
  const shades = shadesOf(colour);
  const filled = onBrand(shades, 'filled');
  const before = beforeOf(shades, 'filled');
  const changes = filled.ink !== before.ink || filled.span.join() !== before.span.join();
  return createTheme({
    colors: {
      brand: shades,
      neutral: NEUTRAL,
      gray: GRAY,
      green: GREEN,
      red: RED,
      brown: BROWN,
      orange: ORANGE,
    },
    primaryColor: 'brand',
    // The main colour at shade 7, the company's colour itself.
    primaryShade: TOKENS.primaryShade,
    defaultGradient: TOKENS.buttonGradient,
    variantColorResolver,
    fontFamily: FONT,
    // A page's title is its level-2 heading, drawn at the old app's h3, semibold (600) and a touch tighter.
    headings: {
      fontFamily: FONT,
      fontWeight: String(WEIGHTS.emphasis),
      sizes: {
        h1: { fontSize: rem(28), lineHeight: '1.3', fontWeight: String(WEIGHTS.title) },
        h2: { fontSize: rem(22), lineHeight: '1.4', fontWeight: String(WEIGHTS.title) },
      },
    },
    defaultRadius: 'md',
    radius: RADII,
    spacing: SPACING,
    shadows: {
      xs: '0 1px 2px rgba(0, 0, 0, 0.05)',
      sm: '0 1px 3px rgba(0, 0, 0, 0.1)',
      md: '0 4px 6px rgba(0, 0, 0, 0.1)',
      lg: '0 10px 15px rgba(0, 0, 0, 0.1)',
      xl: '0 20px 25px rgba(0, 0, 0, 0.15)',
    },
    cursorType: 'pointer',
    components: {
      // A tick box is square, so it reads as one of several choices; the round control is a radio's.
      // Mantine's Checkbox sets its own radius, past the theme's default one.
      // The mark follows the filled parts' text; their ground follows by the variables (`credoVariables`).
      Checkbox: Checkbox.extend({
        defaultProps: {
          radius: 'xs',
          iconColor: filled.ink === 'dark' ? filled.colour : undefined,
        },
        // Its label is a press of 44 px below 1200 (rule 26), the tick centred in it.
        classNames: { label: classes.pressLabel, body: classes.pressBody },
      }),
      // A menu's item is a press of 44 px below 1200 (rule 26), its words centred in it.
      Menu: Menu.extend({ classNames: { item: classes.pressItem } }),
      PasswordInput: PasswordInput.extend({
        classNames: { root: classes.passwordRoot, visibilityToggle: classes.eye },
      }),
      // A press is 44 px or more below 1200, a phone and a tablet (rule 26): a button, a text box and the close of a dialog or a sheet.
      Button: Button.extend({ classNames: { root: classes.press } }),
      CloseButton: CloseButton.extend({ classNames: { root: classes.press } }),
      Switch: Switch.extend({ classNames: { body: classes.switchBody } }),
      Input: Input.extend({ classNames: { input: classes.pressInput } }),
      // A number box is typed below 1200: its arrows, two presses of 20 px, are not drawn there (rule 26).
      NumberInput: NumberInput.extend({ classNames: { controls: classes.numberControls } }),
      // A drop-down box is Mantine's Select (one value) or MultiSelect (a list), never the browser's own: the chosen option
      // carries a check on its right, an option is 44 px or more below 1200 (rule 26), a chosen option is never pressed off
      // (an empty value is an option of its own, or `clearable`), and a search with no match says so.
      // A list of the company's own values (departments, positions, a choice's options) is `searchable` at its use.
      Select: Select.extend({
        classNames: { option: classes.pressOption },
        defaultProps: {
          allowDeselect: false,
          checkIconPosition: 'right',
          nothingFoundMessage: nothingFound,
        },
      }),
      // A date box is Mantine's DateInput, never the browser's own (S25): typed or picked as day, month and year, the calendar's
      // month names in the language shown (`DatesProvider`); its value is the day as `YYYY-MM-DD`, as the app keeps it.
      DateInput: DateInput.extend({
        defaultProps: {
          valueFormat: 'DD/MM/YYYY',
          dateParser: readDay,
          clearable: true,
          fixOnBlur: true,
        },
      }),
      MultiSelect: MultiSelect.extend({
        classNames: { option: classes.pressOption },
        defaultProps: { checkIconPosition: 'right', nothingFoundMessage: nothingFound },
      }),
      // A hint sits below its input, so a row of fields shares one input line whichever carry a hint.
      InputWrapper: Input.Wrapper.extend({
        defaultProps: { inputWrapperOrder: ['label', 'input', 'description', 'error'] },
        styles: { label: { fontWeight: WEIGHTS.emphasis } },
        // An error is a small alert icon before red words, from one stylesheet for every field.
        classNames: { error: fieldError.error },
      }),
      // A plain badge reads its text from Mantine's stylesheet, white; named filled, it reads the rule.
      Badge: Badge.extend({
        defaultProps: { radius: TOKENS.badgeRadius, variant: changes ? 'filled' : undefined },
      }),
      Divider: Divider.extend({
        defaultProps: { labelPosition: 'center' },
        styles: { label: TOKENS.dividerLabel },
      }),
      // Every tab's label is semibold; the open one's reads in the brand's text colour (`theme.module.css`).
      Tabs: Tabs.extend({ classNames: { tab: classes.tab } }),
      // Every title a touch tighter than its letters' own spacing (-0.01em, the prototype's).
      Title: Title.extend({ styles: { root: { letterSpacing: TOKENS.titleSpacing } } }),
      Table: Table.extend({ defaultProps: { highlightOnHoverColor: TOKENS.rowHover } }),
      Modal: Modal.extend({
        defaultProps: { centered: true },
        styles: { header: TOKENS.dialogHeader, title: TOKENS.dialogTitle },
      }),
    },
  });
};
