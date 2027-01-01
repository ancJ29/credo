import { useElementSize } from '@mantine/hooks';
import { type CSSProperties, type ReactNode, useCallback, useEffect, useState } from 'react';
import { PHONE_QUERY, WIDTHS } from '../../design-system/tokens';
import { useOwnFoot } from '../../footing';
import { useMatches } from '../../useMatches';
import { ActionRow } from '../atoms/ActionRow';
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

/** What a person types in. */
const BOXES = 'input, textarea, select, [contenteditable="true"]';

// Scrolls the page by how far `box` lies under `foot`: nothing where it is in sight. The space it keeps is the foot's own, read from where the foot stands now, its height and the keyboard's lift both in it.
export function clearOf(box: Element, foot: Element) {
  const under = box.getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
  if (under > 0) window.scrollBy({ top: under });
}

/** Keeps the box being typed in clear of the pinned foot: as the focus moves into a box of the page, and as the keyboard opens or the foot's height changes. A page only read is never scrolled. */
function useBoxClear(foot: HTMLElement | null, on: boolean, covered: number, height: number) {
  useEffect(() => {
    if (!on || !foot) return undefined;
    const typing = () => {
      const box = document.activeElement;
      return box?.matches(BOXES) && !foot.contains(box) ? { box, foot } : null;
    };
    const reveal = () => {
      const at = typing();
      if (at) clearOf(at.box, at.foot);
    };
    reveal();
    let frame = 0;
    const focused = () => {
      cancelAnimationFrame(frame);
      // after the browser's own scroll to the box
      frame = requestAnimationFrame(reveal);
    };
    document.addEventListener('focusin', focused);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', focused);
    };
  }, [foot, on, covered, height]);
}

/** How long after a foot's press a second tap where that press was takes nothing, and how near counts as the same place:
 * the press under the thumb may be another by then (the next step's, or the last press of a window that just opened). */
const HOLD_MS = 500;
const HOLD_PX = 48;

/** Holds off the second tap of a double tap on a foot's press. It listens on the window, ahead of the app, since the
 * press that would take it may stand outside the foot, and the foot may be gone. A press made with no pointer (a key, the
 * code's own) has no `detail` and is neither held nor holds. */
function holdSecondTap(first: globalThis.MouseEvent) {
  if (first.detail === 0 || !(first.target as Element).closest('button, a')) return;
  const { clientX, clientY } = first;
  const from = first.timeStamp;
  const off = () => window.removeEventListener('click', hold, true);
  const hold = (event: globalThis.MouseEvent) => {
    const since = event.timeStamp - from;
    // a clock that went back is no later tap of this press
    if (since < 0 || since >= HOLD_MS) return off();
    if (
      event.detail === 0 ||
      Math.hypot(event.clientX - clientX, event.clientY - clientY) > HOLD_PX
    )
      return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', hold, true);
  setTimeout(off, HOLD_MS);
}

/** See its gallery entry. */
export function PageFoot({
  message,
  main,
  quiet,
  pinned = false,
  overBar = false,
  label,
}: {
  message?: ReactNode;
  main: ReactNode;
  quiet?: ReactNode;
  /** Pinned at every width, from a tablet's over the page's column and clear of the side menu. */
  pinned?: boolean;
  /** On a phone pinned over the company's bar, which stays. */
  overBar?: boolean;
  /** Names the presses as one group, for a reader of the screen. */
  label?: string;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const covered = useCovered(phone);
  useOwnFoot(phone && !overBar);
  const { ref: measure, height } = useElementSize();
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      measure(node);
      setFoot(node);
    },
    [measure],
  );
  useBoxClear(foot, phone, covered, height);
  // A phone's two presses: the second at the left, the main one at the right, equal halves; one a line, the main on top,
  // where a name does not fit its half (the stylesheet's).
  const acts =
    phone && quiet ? (
      <div className={classes.pair} role={label && 'group'} aria-label={label}>
        <div>{quiet}</div>
        <div>{main}</div>
      </div>
    ) : (
      <ActionRow>
        {phone ? main : quiet}
        {phone ? quiet : main}
      </ActionRow>
    );
  const grouped =
    label && !(phone && quiet) ? (
      <div role="group" aria-label={label}>
        {acts}
      </div>
    ) : (
      acts
    );
  const lines = (
    <>
      {message}
      {grouped}
    </>
  );
  if (!phone && !pinned) return <div className={classes.foot}>{lines}</div>;
  return (
    <>
      {/* In the page's flow, as tall as the pinned foot, so the last box can scroll clear of it. */}
      <div aria-hidden style={{ height }} />
      <div
        ref={ref}
        className={[
          classes.foot,
          classes.pinned,
          !phone && classes.besideMenu,
          phone && overBar && classes.overBar,
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ '--lift': `${covered}px` } as CSSProperties}
        data-testid="page-foot"
        onClickCapture={phone ? (event) => holdSecondTap(event.nativeEvent) : undefined}
      >
        {phone ? (
          lines
        ) : (
          <div className={classes.foot} style={{ maxWidth: WIDTHS.column, paddingBlock: 0 }}>
            {lines}
          </div>
        )}
      </div>
    </>
  );
}
