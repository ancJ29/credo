import { useState } from 'react';
import { flushSync } from 'react-dom';

/** What scrolls under an element: the nearest box that does, else the page's window. */
function scrollerOf(from: Element) {
  const view = from.ownerDocument.defaultView!;
  for (let one = from.parentElement; one; one = one.parentElement) {
    if (/auto|scroll/.test(view.getComputedStyle(one).overflowY) && one.scrollTop > 0) return one;
  }
  return view;
}

/**
 * Which rows show their ready numbers: the one last used. The numbers of the row used before go, and what scrolls
 * moves by what they held so that what was pressed stays where it is; where it cannot scroll that far, they stay.
 */
export function useShownInHand() {
  const [shown, setShown] = useState<string[]>([]);
  const use = (id: string, from: Element) => {
    if (shown.length === 1 && shown[0] === id) return;
    // nothing to take away: no press moves, and no render is forced inside a focus made by an effect
    if (shown.length === 0) return setShown([id]);
    const top = from.getBoundingClientRect().top;
    flushSync(() => setShown([id]));
    const moved = from.getBoundingClientRect().top - top;
    if (moved === 0) return;
    const scroller = scrollerOf(from);
    const at = 'scrollY' in scroller ? scroller.scrollY : scroller.scrollTop;
    if (at + moved >= 0) scroller.scrollBy(0, moved);
    else setShown([...shown, id]);
  };
  return { shown, use, clear: () => setShown([]) };
}
