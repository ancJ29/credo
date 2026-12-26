import { useElementSize } from '@mantine/hooks';
import { Children, type CSSProperties, type ReactNode } from 'react';
import { BOTTOM_BAR, WIDE_QUERY } from '../../design-system/tokens';
import { useBottomBar, useOwnFoot } from '../../footing';
import { useMatches } from '../../useMatches';

import classes from './BottomBar.module.css';

/** The bar's own least height: the padding above and below its presses (`BOTTOM_BAR.padding`), a press (`back`) and the hairline. The block in the page's flow is never shorter, so it holds the room the bar takes before the size observer has reported, and wherever it reports late. */
const { top, side, bottom } = BOTTOM_BAR.padding;
const LEAST_HEIGHT = top + BOTTOM_BAR.back + bottom + 1;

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
  useBottomBar(true);
  useOwnFoot(true);
  const { ref, height } = useElementSize();
  const { ref: noteRef, height: noteHeight } = useElementSize();
  return (
    <>
      {/* In the page's flow, as tall as the fixed bar, so the last block can scroll clear of it. */}
      <div
        aria-hidden
        style={{ height: Math.max(height, LEAST_HEIGHT) + (note ? noteHeight : 0) }}
      />
      <div
        ref={ref}
        className={held ? `${classes.bar} ${classes.held}` : classes.bar}
        data-testid="bottom-bar"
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
          <div key="note" ref={noteRef} className={classes.note}>
            {note}
          </div>
        ) : null}
        {Children.toArray(children)}
      </div>
    </>
  );
}
