import { fromPhoto, type Pin, pinnedAt, type Point, pointOf, samePlace } from '@credo/shared';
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

/** The point of a form's pin as a save takes it. Where the company pins, the place chosen stands whatever the address
 * says; elsewhere, where no press is drawn to take it off, it goes with the text it was confirmed for. */
export const savedPoint = (
  pins: unknown,
  pin: Pin | undefined,
  address: string,
): Point | undefined => (pins ? pin && pointOf(pin) : pinnedAt(pin, address));

/** The pin a customer's address holds as its words stand: a point a delivery photo gave goes with the words it was
 * taken for, and comes back with them; a point a person chose stays over any words. */
export const heldPin = (
  extra: Record<string, unknown>,
  pin: Pin | undefined,
  address: string,
): Pin | undefined =>
  pin && fromPhoto(extra, pointOf(pin)) && !samePlace(pin, { address }) ? undefined : pin;

/** A place chosen beside an address that holds no words: the save waits for them. */
export const pinAlone = (address: string, pin: Pin | undefined) =>
  address.trim() === '' && pin !== undefined && pointOf(pin) !== undefined;

/** What a form's "Ghim trên bản đồ" works with: the device's map, the shop's point and the lookup of a point's words. None where the company has set no
 * shop's place, or the page is shown without a map: the form then draws no press. */
export const pinOn = ({
  maps,
  shop,
  placeWords,
}: Pick<PageProps, 'maps' | 'shop' | 'placeWords'>) =>
  maps && shop ? { maps, near: shop, words: placeWords } : undefined;
export type PinOn = {
  maps: NonNullable<PageProps['maps']>;
  near?: PageProps['shop'];
  words?: PageProps['placeWords'];
};
