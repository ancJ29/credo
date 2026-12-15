import { useElementSize } from '@mantine/hooks';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import { PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PageFoot.module.css';

/** How far the keyboard covers the bottom of the screen: the layout viewport's height less the visible one's and its top, never below none. A browser with no visual viewport (and a test's window) has none covered. */
export const coveredBy = (viewport: VisualViewport | null, height: number) =>
  viewport ? Math.max(0, Math.round(height - viewport.height - viewport.offsetTop)) : 0;

/** The keyboard's cover, kept as the visual viewport resizes or scrolls (an iPhone shrinks it, and a fixed foot alone hides behind the keys). */
function useCovered(on: boolean) {
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!on || !viewport) return undefined;
    const read = () => setCovered(coveredBy(viewport, window.innerHeight));
    read();
    viewport.addEventListener('resize', read);
    viewport.addEventListener('scroll', read);
    return () => {
      viewport.removeEventListener('resize', read);
      viewport.removeEventListener('scroll', read);
    };
  }, [on]);
  return covered;
}

/** The foot of a page that has no bar of its own under it: the message, the one main act and the quiet one after it, in a column. From a tablet's width it is the page's last block; on a phone it is pinned to the foot of the screen, over the keyboard when one is open, and the page is padded by its height so no box is covered. */
export function PageFoot({ children }: { children: ReactNode }) {
  const phone = useMatches(null, PHONE_QUERY);
  const covered = useCovered(phone);
  const { ref, height } = useElementSize();
  if (!phone) return <div className={classes.foot}>{children}</div>;
  return (
    <>
      {/* In the page's flow, as tall as the pinned foot, so the last box can scroll clear of it. */}
      <div aria-hidden style={{ height }} />
      <div
        ref={ref}
        className={`${classes.foot} ${classes.pinned}`}
        style={{ '--lift': `${covered}px` } as CSSProperties}
        data-testid="page-foot"
      >
        {children}
      </div>
    </>
  );
}
