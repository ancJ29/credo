import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useShownInHand } from './useShownInHand';

/** A row on the page, `tops` where it stands before and after the other row's numbers go. */
const rowIn = (parent: Element, ...tops: number[]) => {
  const row = parent.appendChild(document.createElement('div'));
  let asked = 0;
  row.getBoundingClientRect = () => ({ top: tops[Math.min(asked++, tops.length - 1)] }) as DOMRect;
  return row;
};
const scrolledBox = (top: number) => {
  const box = document.body.appendChild(document.createElement('div'));
  box.style.overflowY = 'auto';
  Object.defineProperty(box, 'scrollTop', { value: top });
  const scrollBy = vi.fn();
  box.scrollBy = scrollBy;
  return { box, scrollBy };
};

describe('the rows that show their ready numbers', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const inHand = () => {
    const { result } = renderHook(() => useShownInHand());
    const use = (id: string, from: Element) => act(() => result.current.use(id, from));
    return { result, use };
  };

  it('is the row last used, what scrolls moving so that the press stays under the finger', () => {
    const { box, scrollBy } = scrolledBox(300);
    const { result, use } = inHand();
    use('a', rowIn(box, 100));
    expect(result.current.shown).toEqual(['a']);
    // pressed again, or nothing moved: no scroll
    use('a', rowIn(box, 100));
    use('b', rowIn(box, 100, 100));
    expect(scrollBy).not.toHaveBeenCalled();
    use('c', rowIn(box, 500, 460));
    expect(scrollBy).toHaveBeenCalledWith(0, -40);
    expect(result.current.shown).toEqual(['c']);
    act(() => result.current.clear());
    expect(result.current.shown).toEqual([]);
  });

  it('keeps the row used before where the page cannot scroll that far back', () => {
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    vi.stubGlobal('scrollY', 10);
    // a box that holds nothing above its top is not what scrolls: the page is
    const { box } = scrolledBox(0);
    const { result, use } = inHand();
    use('a', rowIn(box, 100));
    use('b', rowIn(box, 500, 460));
    expect(result.current.shown).toEqual(['a', 'b']);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
