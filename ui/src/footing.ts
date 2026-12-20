import { createContext, useContext, useLayoutEffect } from 'react';

/** What the frame lends a page that pins a foot of its own: a call that says "a foot of mine is drawn", and gives back the call that says it is gone. */
export const FootingContext = createContext<(() => () => void) | null>(null);

/** Tells the frame, while `on`, that the page's own foot is drawn, so a phone's bar is left out under it. Told before the first paint (a layout effect), so the bar is never drawn beside the foot even for one frame, and taken back as the foot goes. Nothing where no frame lends it (a part drawn alone). */
export function useOwnFoot(on: boolean) {
  const register = useContext(FootingContext);
  useLayoutEffect(() => (on ? register?.() : undefined), [on, register]);
}

/** What a page's shell lends its children: a call that says "a bottom bar is drawn", and gives back the call that says it is gone. */
export const BottomBarContext = createContext<(() => () => void) | null>(null);

/** Tells the page's shell, while `on`, that a bottom bar is drawn, so the floating back, section and home buttons are left out under it. Told before the first paint, and taken back as the bar goes. Nothing where no shell lends it (a bar drawn alone, the gallery). */
export function useBottomBar(on: boolean) {
  const register = useContext(BottomBarContext);
  useLayoutEffect(() => (on ? register?.() : undefined), [on, register]);
}
