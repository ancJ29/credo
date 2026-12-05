import { useContext, useLayoutEffect, useState } from 'react';
import { usePhone } from './usePhone';
import { WindowRoot } from './useMatches';

/** The text sizes a phone offers, as the share of the root font size each draws: the default first. */
export const TEXT_SIZES = { normal: 100, large: 115, larger: 130 } as const;
export type TextSize = keyof typeof TEXT_SIZES;

/** The one key the device keeps the choice under. */
export const TEXT_SIZE_KEY = 'credo.textSize';

const isSize = (kept: string | null): kept is TextSize =>
  kept !== null && Object.hasOwn(TEXT_SIZES, kept);

/** The size kept on this device; none kept, or a storage that is denied, gives the default. */
export function keptTextSize(): TextSize {
  try {
    const kept = window.localStorage.getItem(TEXT_SIZE_KEY);
    return isSize(kept) ? kept : 'normal';
  } catch {
    return 'normal';
  }
}

/** Keeps the choice; a storage that refuses is not an error: the choice lasts this visit only. */
function keepTextSize(size: TextSize) {
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // the choice lasts this visit only
  }
}

/** The custom property the zoom is also kept in, so a height that is the window's (`100dvh`) is divided by it where the zoom would draw it too tall. */
export const ZOOM_VAR = '--credo-zoom';

/** The person's text size and the way to change it. Read from the device at the first draw, and drawn on the root of the window the app is in before the first paint, on a phone alone, as a CSS `zoom`: the type, the spacing, the heights and the icons all grow in one step, Mantine's portals (sheets, drawers, menus) sit inside the root so they grow too, and the breakpoints are media queries, which answer to the browser's own size and do not move. A tablet and a PC are never touched, whatever is kept. */
export function useTextSize(): [TextSize, (size: TextSize) => void] {
  const [size, setSize] = useState(keptTextSize);
  const phone = usePhone();
  const root = useContext(WindowRoot);
  useLayoutEffect(() => {
    const element = root?.() ?? document.documentElement;
    if (phone && size !== 'normal') {
      const zoom = String(TEXT_SIZES[size] / 100);
      element.style.zoom = zoom;
      element.style.setProperty(ZOOM_VAR, zoom);
    }
    return () => {
      element.style.zoom = '';
      element.style.removeProperty(ZOOM_VAR);
    };
  }, [phone, size, root]);
  return [
    size,
    (next) => {
      keepTextSize(next);
      setSize(next);
    },
  ];
}

/** The choices the text-size row draws, in the words of the language shown. */
export const textSizeChoices = (words: Record<TextSize, string>) =>
  (Object.keys(TEXT_SIZES) as TextSize[]).map((value) => ({ value, label: words[value] }));

/** Whether a value the row gives back is one of the sizes. */
export const asTextSize = (value: string): TextSize => (isSize(value) ? value : 'normal');
