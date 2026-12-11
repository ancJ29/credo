import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ICON_SIZES, PHONE_ICON_SIZES, PHONE_QUERY } from './design-system/tokens';
import { drawTextSize, keptTextSize, scaleOf, useKeptTextSize } from './textScale';

/** The root element of the window the app is drawn in, which `Providers` gives (a gallery frame’s, a walk’s width); none is the page’s own. */
export const WindowRoot = createContext<(() => HTMLElement) | null>(null);

/** Whether the `ActionRow` a button stands in is on a phone, where its buttons take the row's full width (and so the phone's 48 px): the row gives it, a button outside a row has none. */
export const InRowOnPhone = createContext(false);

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

/** The scale the text size draws on the window the app is in: 1.15 or 1.3 on a phone at a larger size, else 1. */
export function useTextScale(): number {
  const phone = useMatches(null, PHONE_QUERY);
  const size = useKeptTextSize();
  return phone ? scaleOf(size) : 1;
}

type IconSizes = { [Place in keyof typeof ICON_SIZES]: number };

/** The icon sizes of the place the app is drawn in: the phone's table below `sm`, grown by the text size's scale, else the first. A screen names the place (`useIconSizes().button`), never a number; the `mark` is a logo and stays. */
export function useIconSizes(): IconSizes {
  const phone = useMatches(null, PHONE_QUERY);
  const scale = useTextScale();
  if (!phone) return ICON_SIZES;
  if (scale === 1) return PHONE_ICON_SIZES;
  return Object.fromEntries(
    Object.entries(PHONE_ICON_SIZES).map(([place, size]) => [
      place,
      place === 'mark' ? size : Math.round(size * scale),
    ]),
  ) as IconSizes;
}

/** Gives back the way to draw an icon element a screen passes in: on a phone at the phone's size for its place (grown by the scale), elsewhere as it is. The place is the first table's that has the element's size; a size in none stays. */
export function useSizedIcon(): (icon: ReactNode) => ReactNode {
  const phone = useMatches(null, PHONE_QUERY);
  const icons = useIconSizes();
  return (icon) => {
    if (!phone || !isValidElement(icon)) return icon;
    const { size } = (icon as ReactElement<{ size?: unknown }>).props;
    const place = (Object.keys(ICON_SIZES) as (keyof typeof ICON_SIZES)[]).find(
      (key) => ICON_SIZES[key] === size,
    );
    return place
      ? cloneElement(icon as ReactElement<{ size: number }>, { size: icons[place] })
      : icon;
  };
}

/** The first draw of a load, before React's: the kept size on the page's root, by the page's own width, so the boot screen and the sign-in draw at the size too. */
export function startTextSize(page: Window = window) {
  drawTextSize(page.document.documentElement, keptTextSize(), page.matchMedia(PHONE_QUERY).matches);
}

// How far down a pull on a sheet's handle closes the sheet, in px.
const PULL_CLOSES = 48;

/** The pointer handlers of a bottom sheet's grab strip: a pull of it down past `PULL_CLOSES` closes the sheet, once, and a short pull, a pull up, a pull let go or a cancelled one does nothing. Shared by the handle atom and the act sheet. */
export function useSheetPull(onClose: () => void) {
  const from = useRef<number | null>(null);
  return {
    onPointerDown: (event: PointerEvent) => {
      from.current = event.clientY;
    },
    onPointerMove: (event: PointerEvent) => {
      if (from.current !== null && event.clientY - from.current > PULL_CLOSES) {
        from.current = null;
        onClose();
      }
    },
    onPointerUp: () => {
      from.current = null;
    },
    onPointerCancel: () => {
      from.current = null;
    },
  };
}
