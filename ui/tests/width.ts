import { PHONE_QUERY, WIDE_QUERY } from '../src/design-system/tokens';

/** The screen a test draws at: a PC (the table, the default), a tablet (one row a record) or a phone (one card a record). */
export type Width = 'wide' | 'rows' | 'phone';

let current: Width = 'wide';

/** Draws what follows at this width: the media queries the lists and sheets read answer for it. It lasts until the test ends. */
export const atWidth = (width: Width) => {
  current = width;
};

/** The setup's end of each test: back to a PC. */
export const backToWide = () => {
  current = 'wide';
};

/** Whether a media query matches at the width a test chose. */
export const matchesNow = (query: string) =>
  (query === PHONE_QUERY && current === 'phone') || (query === WIDE_QUERY && current === 'wide');
