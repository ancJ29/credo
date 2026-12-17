import { useSyncExternalStore } from 'react';
import { PHONE_QUERY } from './design-system/tokens';
import { useMatches } from './useMatches';

/** The text sizes a phone offers, as the share of the root font size and of the app's own lengths each draws: the default first. */
export const TEXT_SIZES = { normal: 100, large: 115, larger: 130 } as const;
export type TextSize = keyof typeof TEXT_SIZES;

/** The one key the device keeps the choice under. */
export const TEXT_SIZE_KEY = 'credo.textSize';

/** The custom property on the window's root that holds the scale (a `TEXT_SIZES` value over 100), set on a phone at a size above the default and absent otherwise. The text grows by the root's font size; a length the app writes in px grows by this: `calc(12px * var(--credo-scale, 1))`. */
export const SCALE_VAR = '--credo-scale';

export const isSize = (kept: string | null): kept is TextSize =>
  kept !== null && Object.hasOwn(TEXT_SIZES, kept);

/** The choice a storage that refused could not keep: it lasts this visit. */
let visit: TextSize | null = null;
const listeners = new Set<() => void>();

/** The size kept on this device; none kept, or a storage that is denied, gives this visit's choice or the default. */
export function keptTextSize(): TextSize {
  try {
    const kept = window.localStorage.getItem(TEXT_SIZE_KEY);
    if (isSize(kept)) return kept;
  } catch {
    // a denied storage: this visit's choice
  }
  return visit ?? 'normal';
}

/** Keeps the choice and tells every window that draws it; a storage that refuses is not an error: the choice lasts this visit only. */
export function keepTextSize(size: TextSize) {
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size);
    visit = null;
  } catch {
    visit = size;
  }
  listeners.forEach((notify) => notify());
}

/** The chosen size as a read that follows a change. */
export function useKeptTextSize(): TextSize {
  return useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, keptTextSize);
}

/** The scale a size draws: its `TEXT_SIZES` value over 100. */
export const scaleOf = (size: TextSize): number => TEXT_SIZES[size] / 100;

/** Draws a size on the root of a window: on a phone above the default, the root's font size and the scale; otherwise neither, so a tablet and a PC are never touched, whatever is kept. */
export function drawTextSize(element: HTMLElement, size: TextSize, phone: boolean) {
  if (phone && size !== 'normal') {
    element.style.fontSize = `${TEXT_SIZES[size]}%`;
    element.style.setProperty(SCALE_VAR, String(scaleOf(size)));
  } else {
    element.style.fontSize = '';
    element.style.removeProperty(SCALE_VAR);
  }
}

/** The scale the text size draws on the window the app is in: `scaleOf` the kept size on a phone, else 1. */
export function useTextScale(): number {
  const phone = useMatches(null, PHONE_QUERY);
  const size = useKeptTextSize();
  return phone ? scaleOf(size) : 1;
}

/** The first draw of a load, before React's: the kept size on the page's root, by the page's own width, so the boot screen and the sign-in draw at the size too. */
export function startTextSize(page: Window = window) {
  drawTextSize(page.document.documentElement, keptTextSize(), page.matchMedia(PHONE_QUERY).matches);
}
