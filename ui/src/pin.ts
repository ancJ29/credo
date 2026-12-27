import { type Pin, pointOf } from '@credo/shared';
import type { PageProps } from './page';

/** The pin a form starts from: the point held beside an address, as confirmed for that address; none without both. */
export const pinOf = (held: {
  address?: unknown;
  lat?: unknown;
  lng?: unknown;
}): Pin | undefined => {
  const point = pointOf(held);
  const address = typeof held.address === 'string' ? held.address : '';
  return point && address.trim() !== '' ? { ...point, address } : undefined;
};

/** What a form's "Ghim trên bản đồ" works with: the device's map and the shop's point. None where the company has set no
 * shop's place, or the page is shown without a map: the form then draws no press. */
export const pinOn = ({ maps, shop }: Pick<PageProps, 'maps' | 'shop'>) =>
  maps && shop ? { maps, near: shop } : undefined;
export type PinOn = { maps: NonNullable<PageProps['maps']>; near?: PageProps['shop'] };
