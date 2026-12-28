import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';

/** The root element of the window the app is drawn in, which `Providers` gives (a gallery frame’s, a walk’s width); none is the page’s own. */
export const WindowRoot = createContext<(() => HTMLElement) | null>(null);

/** Whether a media query matches for the window an element is drawn in, which a frame (the gallery’s phone, a walk’s width) makes another window than the page’s own. Until the element is there, or where none is given, it reads the root of the window the app is drawn in (`WindowRoot`), so the first draw is right, then it is kept as the window’s width changes. A window with no `matchMedia` (a test’s frame) is asked through the page’s. */
export function useMatches(node: Element | null, query: string): boolean {
  const root = useContext(WindowRoot);
  const asked = node ?? root?.() ?? document.documentElement;
  const list = useMemo(() => {
    const view = asked.ownerDocument.defaultView!;
    return (typeof view.matchMedia === 'function' ? view : window).matchMedia(query);
  }, [asked, query]);
  return useSyncExternalStore(
    (notify) => {
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => list.matches,
  );
}

/** A window that answers every query yes, for a gallery plate to draw what only a turned or a narrow screen draws (`TurnUpright`): a plate cannot be turned. One object, so a part asks the same list at every draw. */
const EVERY = {
  ownerDocument: {
    defaultView: {
      matchMedia: () => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    },
  },
} as unknown as HTMLElement;
export const everyMatch = () => EVERY;
