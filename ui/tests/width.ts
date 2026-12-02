import { PHONE_QUERY, PRESS_QUERY, TABLET_QUERY, WIDE_QUERY } from '../src/design-system/tokens';

/** The screen a test draws at: a PC (the table, the default), a tablet (one row a record) or a phone (one card a record). */
export type Width = 'wide' | 'rows' | 'phone';

let current: Width = 'wide';
const listeners = new Set<() => void>();

/** Tells `fn` whenever a test changes the width, as a window tells its media query lists; returns the way to stop. */
export const onWidthChange = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Draws what follows at this width: the media queries the lists and sheets read answer for it. Lists already drawn hear it as a window's turning (wrap a change made after the draw in `act`). It lasts until the test ends. */
export const atWidth = (width: Width) => {
  current = width;
  listeners.forEach((fn) => fn());
};

/** The setup's end of each test: back to a PC. */
export const backToWide = () => {
  current = 'wide';
  listeners.clear();
};

/** Whether a media query matches at the width a test chose. */
export const matchesNow = (query: string) =>
  (query === PHONE_QUERY && current === 'phone') ||
  (query === WIDE_QUERY && current === 'wide') ||
  (query === TABLET_QUERY && current === 'rows') ||
  (query === PRESS_QUERY && current !== 'wide');
