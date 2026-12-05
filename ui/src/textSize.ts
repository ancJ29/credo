import { useContext, useLayoutEffect } from 'react';
import {
  drawTextSize,
  isSize,
  keepTextSize,
  TEXT_SIZES,
  useKeptTextSize,
  type TextSize,
} from './textScale';
import { usePhone } from './usePhone';
import { WindowRoot } from './useMatches';

export { TEXT_SIZES, type TextSize } from './textScale';

/** The person's text size and the way to change it. Read from the device and drawn on the root of the window the app is in before the paint, on a phone alone, as the root's font size (the type and Mantine's lengths are rem, so they grow) and `--credo-scale` (the app's own px lengths grow by it). A tablet and a PC are never touched, whatever is kept. */
export function useTextSize(): [TextSize, (size: TextSize) => void] {
  const size = useKeptTextSize();
  const phone = usePhone();
  const root = useContext(WindowRoot);
  useLayoutEffect(() => {
    const element = root?.() ?? document.documentElement;
    drawTextSize(element, size, phone);
  }, [phone, size, root]);
  return [size, keepTextSize];
}

/** The choices the text-size row draws, in the words of the language shown. */
export const textSizeChoices = (words: Record<TextSize, string>) =>
  (Object.keys(TEXT_SIZES) as TextSize[]).map((value) => ({ value, label: words[value] }));

/** Whether a value the row gives back is one of the sizes. */
export const asTextSize = (value: string): TextSize => (isSize(value) ? value : 'normal');
