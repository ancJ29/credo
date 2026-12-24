import { useElementSize } from '@mantine/hooks';
import { Children, type CSSProperties, type ReactNode } from 'react';
import { BOTTOM_BAR, WIDE_QUERY } from '../../design-system/tokens';
import { useBottomBar, useOwnFoot } from '../../footing';
import { useMatches } from '../../useMatches';

import classes from './BottomBar.module.css';

/** The bar's own least height: the padding above and below its presses (`BOTTOM_BAR.padding`), a press (`back`) and the hairline. The block in the page's flow is never shorter, so it holds the room the bar takes before the size observer has reported, and wherever it reports late. */
const { top, side, bottom } = BOTTOM_BAR.padding;
const LEAST_HEIGHT = top + BOTTOM_BAR.back + bottom + 1;

/** The fixed bar at the foot of a page that has a main action (a "Tạo phiếu giao" window, the driver's note, the day's close): white, a line above it, over the page's content. Its children are laid out in one row, the first (a back press, 52 px square) at its own size and the last, the main press, filling the rest. While it is drawn the floating back, section and home buttons are not (the shell is told), and the phone's bottom bar is left out; a block as tall as the bar is drawn in the page's flow, so nothing hides behind it. Pages without a bar keep the floating buttons. Given `column` (the width of the page's content column), at a PC (1200 and up) its presses are held to that width, centred under the content; a phone and a tablet are as without it. */
export function BottomBar({ children, column }: { children: ReactNode; column?: number }) {
  const wide = useMatches(null, WIDE_QUERY);
  const held = column !== undefined && wide;
  useBottomBar(true);
  useOwnFoot(true);
  const { ref, height } = useElementSize();
  return (
    <>
      {/* In the page's flow, as tall as the fixed bar, so the last block can scroll clear of it. */}
      <div aria-hidden style={{ height: Math.max(height, LEAST_HEIGHT) }} />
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
        {Children.toArray(children)}
      </div>
    </>
  );
}
