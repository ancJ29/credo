import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ICON_SIZES, PHONE_ICON_SIZES, PHONE_QUERY } from './design-system/tokens';

/** The root element of the window the app is drawn in, which `Providers` gives (a gallery frame’s, a walk’s width); none is the page’s own. */
export const WindowRoot = createContext<(() => HTMLElement) | null>(null);

/** Whether a media query matches for the window an element is drawn in, which a frame (the gallery’s phone, a walk’s width) makes another window than the page’s own. Until the element is there, or where none is given, it reads the root of the window the app is drawn in (`WindowRoot`), so the first draw is right, then it is kept as the window’s width changes. A window with no `matchMedia` (a test’s frame) is asked through the page’s. */
export function useMatches(node: Element | null, query: string): boolean {
  const root = useContext(WindowRoot);
  const asked = node ?? root?.() ?? document.documentElement;
  const list = useMemo(() => {
    const view = asked.ownerDocument.defaultView!;
    return (typeof view.matchMedia === 'function' ? view : window).matchMedia(query);
  }, [asked, query]);
  return useSyncExternalStore(
    (notify) => {
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => list.matches,
  );
}

/** The icon sizes of the place the app is drawn in: the phone's table below `sm`, else the first. A screen names the place (`useIconSizes().button`), never a number. */
export const useIconSizes = (): typeof ICON_SIZES | Omit<typeof PHONE_ICON_SIZES, 'tab'> =>
  useMatches(null, PHONE_QUERY) ? PHONE_ICON_SIZES : ICON_SIZES;

/** The phone's size for an icon drawn at a size of the first table (an icon a screen passes in as an element, to an act, a menu or a sheet); a size not in the table stays. */
const phoneSize = (size: number): number => {
  const place = (Object.keys(ICON_SIZES) as (keyof typeof ICON_SIZES)[]).find(
    (key) => ICON_SIZES[key] === size,
  );
  return place ? PHONE_ICON_SIZES[place] : size;
};

/** Gives back the way to draw an icon element a screen passes in: on a phone at the phone's size for its place, elsewhere as it is. */
export function useSizedIcon(): (icon: ReactNode) => ReactNode {
  const phone = useMatches(null, PHONE_QUERY);
  return (icon) => {
    if (!phone || !isValidElement(icon)) return icon;
    const { size } = (icon as ReactElement<{ size?: unknown }>).props;
    return typeof size === 'number'
      ? cloneElement(icon as ReactElement<{ size: number }>, { size: phoneSize(size) })
      : icon;
  };
}
