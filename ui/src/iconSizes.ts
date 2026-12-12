import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { ICON_SIZES, PHONE_ICON_SIZES, PHONE_QUERY } from './design-system/tokens';
import { useTextScale } from './textScale';
import { useMatches } from './useMatches';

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
