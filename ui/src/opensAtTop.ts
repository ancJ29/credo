import { useLayoutEffect, useRef } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/** A page opened by a press (a new path, pushed or put in place of the one before) opens at its top; the frame calls it.
 * The browser's back and forward keep the scroll it gives, and the same path with another tab, filter or screen over it
 * does not move. A layout effect, so that what a page scrolls to by itself once drawn (a message, a box) still wins. */
export function useOpensAtTop() {
  const { pathname } = useLocation();
  const how = useNavigationType();
  const was = useRef(pathname);
  useLayoutEffect(() => {
    if (was.current === pathname) return;
    was.current = pathname;
    if (how !== NavigationType.Pop) window.scrollTo(0, 0);
  }, [pathname, how]);
}
