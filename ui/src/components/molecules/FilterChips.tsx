import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import classes from './FilterChips.module.css';

/** A list’s filter chips in one sideways row, 8 px apart, named as a group for a reader of the screen. Where the chips run past the row’s edge the row scrolls and its end fades, so a chip nobody sees is not hidden; the fade goes once the last chip is in view. */
export function FilterChips({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const { scrollLeft, clientWidth, scrollWidth } = row.current!;
    setMore(scrollLeft + clientWidth < scrollWidth - 1);
  }, []);
  useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    return () => watch.disconnect();
  }, [measure, children]);
  return (
    <div className={classes.wrap}>
      <div ref={row} className={classes.row} role="group" aria-label={label} onScroll={measure}>
        {children}
      </div>
      {more && <div className={classes.fade} data-testid="chips-fade" aria-hidden />}
    </div>
  );
}
