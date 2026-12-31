import { extraIsValid } from './extra';
import { customerPlaces } from './lists';
import type { PhotoPlace, PhotoSource } from './photo';
import { metresBetween, type Point, pointOf, samePlace } from './point';

/** The most a fix may say it is off, in metres: a phone outdoors says 5 to 20, in an alley up to about 50, a
 * cell-tower fix hundreds. */
export const PIN_ACCURACY_M = 50;
/** The most a fix's clock may differ from the picture's. */
export const PIN_FIX_MS = 2 * 60_000;
/** A photo this near the shop, or nearer, was taken back at the shop. */
export const PIN_SHOP_M = 100;
/** The most two good photos of one delivery may be apart. */
export const PIN_APART_M = 100;

/** What the rule reads of a photo's record. */
export type PinPhoto = {
  source?: PhotoSource | undefined;
  takenAt: number;
  place?: PhotoPlace | undefined;
};

type Extra = Record<string, unknown>;
/** The key of a customer's `extra` that lists the points delivery photos gave: a place is "from a photo" while
 * its point is in it, so a moved pin is no longer one. */
const PHOTO_PINS = 'photoPins';

/** Whether this point of the customer's came from a delivery photo. */
export const fromPhoto = (extra: Extra, point: Point | undefined) => {
  const pins = extra[PHOTO_PINS];
  return (
    point !== undefined &&
    Array.isArray(pins) &&
    pins.some((pin: unknown) => {
      const held = pointOf(Object(pin) as { lat?: unknown; lng?: unknown });
      return held?.lat === point.lat && held.lng === point.lng;
    })
  );
};

/** The point the photos of one delivery say it was made at: that of the most exact good photo, none where no
 * photo is good or where two good ones are far apart. */
export function photoPoint(photos: readonly PinPhoto[], shop: Point): Point | undefined {
  const good = photos.flatMap(({ source, takenAt, place }) =>
    source === 'camera' &&
    place !== undefined &&
    place.accuracy <= PIN_ACCURACY_M &&
    Math.abs(takenAt - place.at) <= PIN_FIX_MS &&
    metresBetween(place, shop) > PIN_SHOP_M
      ? [place]
      : [],
  );
  if (good.some((one) => good.some((other) => metresBetween(one, other) > PIN_APART_M))) {
    return undefined;
  }
  const [best] = good.sort((a, b) => a.accuracy - b.accuracy);
  return best && { lat: best.lat, lng: best.lng };
}

/** Whether a place is one somebody gave: a point or a map link (a point would silently win over the link). */
const given = (held: { lat?: unknown; lng?: unknown; mapUrl?: unknown }) =>
  pointOf(held) !== undefined || (typeof held.mapUrl === 'string' && held.mapUrl !== '');

/** Whether a note's address is one nobody has given a place: words, and no point or link. */
export const noteUnplaced = (extra: Extra) =>
  typeof extra['address'] === 'string' && extra['address'].trim() !== '' && !given(extra);

/** The customer's places (the main one and the book) that a photo of this note may pin: those with the note's
 * words, none where the note or any of them holds a point or a link. */
export function placesToPin(customer: Extra, note: Extra) {
  if (!noteUnplaced(note)) return [];
  const address = note['address'] as string;
  const same = customerPlaces({ extra: customer }).filter((place) => samePlace(place, { address }));
  return same.some(given) ? [] : same;
}

/** The customer's `extra` with the point written on each place the note's photo may pin and listed as a
 * photo's; null where there is no such place or the bag would pass its bound. A listed point no place holds any
 * more goes. */
export function pinnedByPhoto(customer: Extra, note: Extra, point: Point): Extra | null {
  const places = placesToPin(customer, note);
  if (places.length === 0) return null;
  const ids = new Set(places.map((place) => place.id));
  const book = customer['addresses'];
  const next: Extra = {
    ...customer,
    // the main address is the one with no id
    ...(ids.has(undefined) ? point : {}),
    ...(Array.isArray(book)
      ? {
          addresses: book.map((entry: unknown) => {
            const { id } = Object(entry) as { id?: string };
            return id !== undefined && ids.has(id) ? { ...(entry as object), ...point } : entry;
          }),
        }
      : {}),
  };
  const held = customerPlaces({ extra: next }).flatMap((place) => pointOf(place) ?? []);
  next[PHOTO_PINS] = held.filter(
    (one, at) =>
      (fromPhoto(customer, one) || (one.lat === point.lat && one.lng === point.lng)) &&
      held.findIndex((other) => other.lat === one.lat && other.lng === one.lng) === at,
  );
  return extraIsValid(next) ? next : null;
}
