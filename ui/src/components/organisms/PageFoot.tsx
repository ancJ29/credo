import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { PHONE_QUERY, WIDTHS } from '../../design-system/tokens';
import { useOwnFoot } from '../../footing';
import { holdSecondTap } from '../holdSecondTap';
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

/** The pinned foot's height, the room the page keeps under it. Read as each draw ends, before the paint, as the bottom
 * bar's is: a size observer's report alone comes a frame later, and a picture or a scroll met the old room. The observer
 * is for a height that changes with no draw of the foot (a face that loads, a turn of the phone, a line that wraps). */
function useHeight() {
  const node = useRef<HTMLDivElement | null>(null);
  // the same node as state, so that the observer and the box kept clear follow a foot that comes or goes
  const [foot, setFoot] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(0);
  const ref = useCallback((next: HTMLDivElement | null) => {
    node.current = next;
    setFoot(next);
  }, []);
  const measure = useCallback(
    () => setHeight(node.current?.getBoundingClientRect().height ?? 0),
    [],
  );
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    if (!foot) return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(foot);
    return () => watch.disconnect();
  }, [foot, measure]);
  return { ref, foot, height };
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

/** A phone's two presses in equal halves, each in a box of its own (`PageFoot.module.css`'s `pair`): the main one written
 * second, at the right; `mainFirst`, written first, at the left. Where a name does not fit its half, one a line, the main
 * one on top. */
export function PressPair({
  mainFirst,
  ...rest
}: { mainFirst?: boolean } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={mainFirst ? `${classes.pair} ${classes.mainFirst}` : classes.pair} {...rest} />
  );
}

/** See its gallery entry. */
export function PageFoot({
  message,
  main,
  quiet,
  pinned = false,
  overBar = false,
  unheld = false,
  label,
}: {
  message?: ReactNode;
  main: ReactNode;
  quiet?: ReactNode;
  /** Pinned at every width, from a tablet's over the page's column and clear of the side menu. */
  pinned?: boolean;
  /** On a phone pinned over the company's bar, which stays. */
  overBar?: boolean;
  /** Its presses are meant again and again at one place ("Hoàn tác"): a second tap is not held off. */
  unheld?: boolean;
  /** Names the presses as one group, for a reader of the screen. */
  label?: string;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const covered = useCovered(phone);
  useOwnFoot(phone && !overBar);
  const { ref, foot, height } = useHeight();
  useBoxClear(foot, phone, covered, height);
  // A phone's presses, one or two: the second at the left, the main one at the right, equal halves; one a line, the main
  // on top, where a name does not fit its half; one alone the whole width, its name broken where it is long (the
  // stylesheet's).
  const acts = phone ? (
    <PressPair role={label && 'group'} aria-label={label}>
      {quiet && <div>{quiet}</div>}
      <div>{main}</div>
    </PressPair>
  ) : (
    <ActionRow>
      {quiet}
      {main}
    </ActionRow>
  );
  const grouped =
    label && !phone ? (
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
        onClickCapture={phone && !unheld ? (event) => holdSecondTap(event.nativeEvent) : undefined}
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
