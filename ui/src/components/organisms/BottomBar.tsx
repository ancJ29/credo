import {
  Children,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { BOTTOM_BAR, PHONE_QUERY, WIDE_QUERY } from '../../design-system/tokens';
import { useBottomBar, useOwnFoot } from '../../footing';
import { holdSecondTap } from '../../holdSecondTap';
import { useMatches } from '../../useMatches';

import classes from './BottomBar.module.css';

/** The bar's own least height: the padding above and below its presses (`BOTTOM_BAR.padding`), a press (`back`) and the hairline. The block in the page's flow is never shorter, so it holds the room the bar takes where nothing is laid out. */
const { top, side, bottom } = BOTTOM_BAR.padding;
const LEAST_HEIGHT = top + BOTTOM_BAR.back + bottom + 1;

const tall = (part: HTMLElement | null) => part?.getBoundingClientRect().height ?? 0;

/** The room the fixed bar and its note take at the page's foot. It is read as each draw ends, before the paint, so a note
 * drawn now has its room now: a size observer's report alone comes later, and a picture or a scroll met the old room.
 * The observer is for a height that changes with no draw of the bar (a face that loads, a line that wraps). */
function useRoom(noted: boolean) {
  const bar = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(LEAST_HEIGHT);
  const measure = useCallback(
    () => setRoom(Math.max(tall(bar.current), LEAST_HEIGHT) + tall(note.current)),
    [],
  );
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(measure);
    watch.observe(bar.current!);
    if (noted) watch.observe(note.current!);
    return () => watch.disconnect();
  }, [noted, measure]);
  return { bar, note, room };
}

/** See its gallery entry. */
export function BottomBar({
  children,
  column,
  note,
}: {
  children: ReactNode;
  column?: number;
  /** What must stay in view over the presses, a strip of the bar's own; none draws the presses alone. */
  note?: ReactNode;
}) {
  const wide = useMatches(null, WIDE_QUERY);
  const held = column !== undefined && wide;
  const phone = useMatches(null, PHONE_QUERY);
  useBottomBar(true);
  useOwnFoot(true);
  const { bar, note: noteBox, room } = useRoom(Boolean(note));
  return (
    <>
      {/* In the page's flow, as tall as the fixed bar, so the last block can scroll clear of it. */}
      <div aria-hidden style={{ height: room }} />
      <div
        ref={bar}
        className={held ? `${classes.bar} ${classes.held}` : classes.bar}
        data-testid="bottom-bar"
        onClickCapture={phone ? (event) => holdSecondTap(event.nativeEvent) : undefined}
        style={
          {
            '--bar-bg': BOTTOM_BAR.bg,
            '--bar-line': BOTTOM_BAR.line,
            '--bar-pad': `${top}px ${side}px ${bottom}px`,
            '--bar-gap': `${BOTTOM_BAR.gap}px`,
            '--bar-back': `${BOTTOM_BAR.back}px`,
            ...(held ? { '--bar-column': `${column}px` } : {}),
          } as CSSProperties
        }
      >
        {note ? (
          <div key="note" ref={noteBox} className={classes.note}>
            {note}
          </div>
        ) : null}
        {Children.toArray(children)}
      </div>
    </>
  );
}
