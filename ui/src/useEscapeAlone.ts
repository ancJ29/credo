import { useEffect } from 'react';

/** The sheet Escape closes. Its listener is added as the app loads, so it runs before the listener of every window
 * opened later: the sheet closes alone, never the window under it. */
let escape: (() => void) | null = null;
if (typeof window !== 'undefined')
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || escape === null) return;
      event.stopImmediatePropagation();
      escape();
    },
    true,
  );

/** Has Escape close this sheet alone, for as long as the caller is drawn. */
export function useEscapeAlone(onClose: () => void) {
  useEffect(() => {
    escape = onClose;
    return () => {
      escape = null;
    };
  }, [onClose]);
}
