import { useMemo, useSyncExternalStore } from 'react';

/** Whether a media query matches for the window an element is drawn in, which a frame (the gallery’s phone, a walk’s width) makes another window than the page’s own: false until the element is there, then kept as the window’s width changes. A window with no `matchMedia` (a test’s frame) is asked through the page’s. */
export function useMatches(node: Element | null, query: string): boolean {
  const list = useMemo(() => {
    if (node === null) return null;
    const view = node.ownerDocument.defaultView!;
    return (typeof view.matchMedia === 'function' ? view : window).matchMedia(query);
  }, [node, query]);
  return useSyncExternalStore(
    (notify) => {
      list?.addEventListener('change', notify);
      return () => list?.removeEventListener('change', notify);
    },
    () => list?.matches ?? false,
  );
}
