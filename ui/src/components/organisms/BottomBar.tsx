import { useElementSize } from '@mantine/hooks';
import { Children, type CSSProperties, type ReactNode } from 'react';
import { BOTTOM_BAR } from '../../design-system/tokens';
import { useBottomBar, useOwnFoot } from '../../footing';

import classes from './BottomBar.module.css';

/** The fixed bar at the foot of a page that has a main action (a "Tạo phiếu giao" window, the driver's note, the day's close): white, a line above it, over the page's content. Its children are laid out in one row, the first (a back press, 52 px square) at its own size and the last, the main press, filling the rest. While it is drawn the floating back, section and home buttons are not (the shell is told), and the phone's bottom bar is left out; a block as tall as the bar is drawn in the page's flow, so nothing hides behind it. Pages without a bar keep the floating buttons. */
export function BottomBar({ children }: { children: ReactNode }) {
  useBottomBar(true);
  useOwnFoot(true);
  const { ref, height } = useElementSize();
  return (
    <>
      {/* In the page's flow, as tall as the fixed bar, so the last block can scroll clear of it. */}
      <div aria-hidden style={{ height }} />
      <div
        ref={ref}
        className={classes.bar}
        data-testid="bottom-bar"
        style={
          {
            '--bar-bg': BOTTOM_BAR.bg,
            '--bar-line': BOTTOM_BAR.line,
            '--bar-pad': BOTTOM_BAR.padding,
            '--bar-gap': `${BOTTOM_BAR.gap}px`,
            '--bar-back': `${BOTTOM_BAR.back}px`,
          } as CSSProperties
        }
      >
        {Children.toArray(children)}
      </div>
    </>
  );
}
