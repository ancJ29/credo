import { createElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { PullMark } from './components/atoms/PullMark';

/** How far the finger must travel down, in px, for a release to refresh. */
const PULL_REFRESHES = 64;
/** The most the mark is drawn pulled, in px; the mark follows half the finger’s travel. */
const PULL_DRAWN_MAX = 96;

/** A pull from the top of the page that refreshes: a finger that goes down while the page is at its top and is let go more than 64 px lower calls `onPull` once. While it is down the mark’s offset is half the finger’s travel, at most 96. A finger that went down below the top, inside a dialog or a sheet (`[role="dialog"]`), or a page that scrolled meanwhile, never pulls. While it is on, the page holds `overscroll-behavior-y: contain` on its root, so the browser’s own pull does not reload the whole page over it. Returns the offset to draw. */
export function usePull(onPull: () => void, on: boolean): number {
  const [offset, setOffset] = useState(0);
  const call = useRef(onPull);
  useEffect(() => {
    call.current = onPull;
  });
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const was = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = 'contain';
    let from: number | null = null;
    let travel = 0;
    const start = (event: TouchEvent) => {
      // A drag inside a sheet or a dialog scrolls or pulls that, not the list behind it.
      const inDialog =
        event.target instanceof Element && event.target.closest('[role="dialog"]') !== null;
      from =
        event.touches.length === 1 && window.scrollY <= 0 && !inDialog
          ? event.touches[0].clientY
          : null;
      travel = 0;
    };
    const move = (event: TouchEvent) => {
      if (from === null) return;
      if (window.scrollY > 0) {
        from = null;
        setOffset(0);
        return;
      }
      travel = Math.max(0, event.touches[0].clientY - from);
      setOffset(Math.min(travel / 2, PULL_DRAWN_MAX));
    };
    const cancel = () => {
      from = null;
      setOffset(0);
    };
    const end = () => {
      const pulled = from !== null && travel > PULL_REFRESHES;
      cancel();
      if (pulled) call.current();
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', cancel);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
      root.style.overscrollBehaviorY = was;
    };
  }, [on]);
  return offset;
}

/** A pull that checks something, and the mark to draw for it: a pull from the top (as `usePull` reads it, while `on`) calls `check` and the mark stays, steady, until the promise ends; the mark follows the finger while it pulls, and is nothing at rest. `label` names the mark for a reader of the screen. Draw the node above what the pull refreshes. */
export function usePullMark(check: () => Promise<unknown>, on: boolean, label: string): ReactNode {
  const [checking, setChecking] = useState(false);
  const offset = usePull(() => {
    setChecking(true);
    void check().finally(() => setChecking(false));
  }, on);
  return createElement(PullMark, { offset, checking, label });
}
