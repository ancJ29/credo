/**
 * The widths a screen is drawn at, widest first, so the app's breakpoints answer to each. The one
 * place they are written: the visual report, the walks and the mock all import it, and a width
 * that is not one of these is a type error where it is used.
 */
export const WIDTHS = { pc: 1280, tablet: 768, phone: 390 } as const;
export type Width = (typeof WIDTHS)[keyof typeof WIDTHS];

/**
 * The breaks, in px, where the app's layout changes: the stylesheets and the TypeScript both read
 * them, so none is typed by hand twice. `tablet` and `pc` are two of the `WIDTHS` a screen is
 * drawn at; `medium` is where a detail page sets its cards in two columns, `wide` where a list
 * becomes a table and a press stops being 44 px.
 */
export const BREAKS = { tablet: WIDTHS.tablet, medium: 992, wide: 1200, pc: WIDTHS.pc } as const;
export type BreakName = keyof typeof BREAKS;

/** One em in px: what the breaks' queries are written in, and what a test's width check reads them
 * back with. */
export const EM = 16;
/** Below a break: one hundredth of an em short of it, so no width is in both a query and its pair. */
export const below = (name: BreakName) =>
  `(max-width: ${Number((BREAKS[name] / EM - 0.01).toFixed(2))}em)`;
/** From a break up. */
export const from = (name: BreakName) => `(min-width: ${BREAKS[name] / EM}em)`;

/**
 * The queries a stylesheet writes by name, `@media (--phone)`: the Vite plugin of `@credo/ui`
 * (`breakNames.mjs`) swaps each name for the query below before Vite reads the sheet. The
 * TypeScript's own queries (`PHONE_QUERY` and the others in `tokens.ts`) are built from the same.
 */
export const BREAK_QUERIES = {
  phone: below('tablet'),
  tablet: `${from('tablet')} and ${below('wide')}`,
  'from-tablet': from('tablet'),
  'from-medium': from('medium'),
  wide: from('wide'),
  'not-wide': below('wide'),
  'from-pc': from('pc'),
  'tablet-to-pc': `${from('tablet')} and ${below('pc')}`,
} as const;
