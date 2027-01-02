/**
 * What the app asks of the browser it runs in, read from what the browser says of itself. A screen asks what the
 * browser does (`asksToPaste`), not which one it is. Which browser it is never changes while a page is open: a screen
 * reads `BROWSER`, worked out once; widths and pointers, which do change, are `useMatches`'s.
 */

import { browserNameOf } from '@credo/shared';

type Agent = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>;

export type Browser = 'safari' | 'chrome' | 'edge' | 'firefox' | 'samsung' | 'other';

/** What a browser's own words say of it. */
export function browserOf({ userAgent, platform, maxTouchPoints }: Agent) {
  /** By the patterns a device is named with; Samsung's header also says "Chrome", so it is read first. */
  const name: Browser = userAgent.includes('SamsungBrowser/')
    ? 'samsung'
    : ((browserNameOf(userAgent)?.toLowerCase() as Browser | undefined) ?? 'other');
  /** An iPad on iPadOS 13 and later reports itself as a Mac, which a real Mac gives away by having no touch points. */
  const iPadAsMac = platform === 'MacIntel' && maxTouchPoints > 1;
  /** An iPhone or an iPad, whatever the browser's name: all of them run Safari's engine. */
  const apple = /iPhone|iPad|iPod/.test(userAgent) || iPadAsMac;
  return {
    name,
    apple,
    /** Not a phone, not a tablet. An Android tablet leaves out "Mobile" but says "Android". */
    computer: !iPadAsMac && !/Android|iPhone|iPad|iPod|Mobi|Tablet/i.test(userAgent),
    /** A read of the clipboard shows the browser's own small "Paste", which has to be pressed too. */
    asksToPaste: apple || name === 'safari' || name === 'firefox',
  };
}

/** This page's browser. */
export const BROWSER = browserOf(navigator);
