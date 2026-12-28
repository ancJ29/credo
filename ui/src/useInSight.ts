import { useEffect, useState } from 'react';

/** The part of the screen in sight, which an iPhone's keyboard shrinks without resizing the page; none where the browser does not say. */
export function useInSight(view: Window) {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const viewport = view.visualViewport;
    if (!viewport) return undefined;
    const read = () => setBox({ height: viewport.height, top: viewport.offsetTop });
    read();
    viewport.addEventListener('resize', read);
    viewport.addEventListener('scroll', read);
    return () => {
      viewport.removeEventListener('resize', read);
      viewport.removeEventListener('scroll', read);
    };
  }, [view]);
  return box;
}
