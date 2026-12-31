import {
  CAMERA_QUERY,
  HOVER_QUERY,
  PHONE_EITHER_WAY_QUERY,
  PHONE_QUERY,
  PRESS_QUERY,
  SIDEWAYS_QUERY,
  TABLET_QUERY,
  WIDE_QUERY,
} from '../src/design-system/tokens';

/** The screen a test draws at: a PC (the table, the default), a tablet (one row a record), a phone (one card a record) or a phone held sideways (wider than `sm`, still a phone's device). */
export type Width = 'wide' | 'rows' | 'phone' | 'sideways';

let current: Width = 'wide';
const listeners = new Set<() => void>();

/** Tells `fn` whenever a test changes the width, as a window tells its media query lists; returns the way to stop. */
export const onWidthChange = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

let hiding = false;
let hovers = true;

/** Hides what Mantine's `visibleFrom` and `hiddenFrom` hide by a media query, by their own classes, at the width a test chose (jsdom reads no media query): from `sm` (48em) a phone is below, from `lg` (75em) a phone and a tablet are. Only where a test turned it on (`hideByWidthNow`). */
const hideByWidth = () => {
  if (!hiding) return;
  const id = 'width-hides';
  const sheet =
    document.getElementById(id) ?? document.head.appendChild(document.createElement('style'));
  sheet.id = id;
  const below = (from: 'sm' | 'lg') => (from === 'sm' ? current === 'phone' : current !== 'wide');
  sheet.textContent = (['sm', 'lg'] as const)
    .map((from) => `.mantine-${below(from) ? 'visible' : 'hidden'}-from-${from} { display: none; }`)
    .join('\n');
};

/** Turns the hiding on for the rest of the test, as a screen that draws both forms of an act (a head's words and its icon) needs to be read as one. A test file calls it in its `beforeEach`; the setup's end of each test turns it off. */
export const hideByWidthNow = () => {
  hiding = true;
  hideByWidth();
};

/** Draws what follows at this width: the media queries the lists and sheets read answer for it. Lists already drawn hear it as a window's turning (wrap a change made after the draw in `act`). It lasts until the test ends. */
export const atWidth = (width: Width) => {
  current = width;
  hideByWidth();
  listeners.forEach((fn) => fn());
};

/** Draws what follows on a device that cannot hover (a tablet held by touch), at whatever width the test chose. It lasts until the test ends. */
export const withoutHover = () => {
  hovers = false;
  listeners.forEach((fn) => fn());
};

/** The setup's end of each test: back to a PC that hovers, and the hiding off. */
export const backToWide = () => {
  current = 'wide';
  hovers = true;
  if (hiding) {
    hiding = false;
    if (typeof document !== 'undefined') document.getElementById('width-hides')?.remove();
  }
  listeners.clear();
};

/** Whether a media query matches at the width a test chose. */
export const matchesNow = (query: string) =>
  (query === HOVER_QUERY && hovers && current !== 'phone') ||
  (query === PHONE_QUERY && current === 'phone') ||
  (query === WIDE_QUERY && current === 'wide') ||
  (query === TABLET_QUERY && current === 'rows') ||
  (query === CAMERA_QUERY && (current === 'phone' || current === 'sideways')) ||
  (query === PRESS_QUERY && current !== 'wide') ||
  (query === SIDEWAYS_QUERY && current === 'sideways') ||
  (query === PHONE_EITHER_WAY_QUERY && (current === 'phone' || current === 'sideways'));
