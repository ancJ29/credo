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

/** jsdom reads no media query, so what Mantine's `visibleFrom` and `hiddenFrom` hide by one is hidden here by its own classes, at the width a test chose: from `sm` (48em) a phone is below, from `lg` (75em) a phone and a tablet are. */
const hideByWidth = () => {
  const id = 'width-hides';
  const sheet =
    document.getElementById(id) ?? document.head.appendChild(document.createElement('style'));
  sheet.id = id;
  const below = (from: 'sm' | 'lg') => (from === 'sm' ? current === 'phone' : current !== 'wide');
  sheet.textContent = (['sm', 'lg'] as const)
    .map((from) => `.mantine-${below(from) ? 'visible' : 'hidden'}-from-${from} { display: none; }`)
    .join('\n');
};

/** Draws what follows at this width: the media queries the lists and sheets read answer for it. Lists already drawn hear it as a window's turning (wrap a change made after the draw in `act`). It lasts until the test ends. */
export const atWidth = (width: Width) => {
  current = width;
  hideByWidth();
  listeners.forEach((fn) => fn());
};

if (typeof document !== 'undefined') hideByWidth();

/** The setup's end of each test: back to a PC. */
export const backToWide = () => {
  current = 'wide';
  hideByWidth();
  listeners.clear();
};

/** Whether a media query matches at the width a test chose. */
export const matchesNow = (query: string) =>
  (query === PHONE_QUERY && current === 'phone') ||
  (query === WIDE_QUERY && current === 'wide') ||
  (query === TABLET_QUERY && current === 'rows') ||
  (query === PRESS_QUERY && current !== 'wide');
