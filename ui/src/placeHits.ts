/**
 * The answers of the map's lookup, read and chosen among (`findPlace.ts`): pure work on what Nominatim gave.
 */
import { type Point, pointOf } from '@credo/shared';

/** The place of an address: the point, the map's own words for it, and how close it is: the door, the street (or one of
 * several doors), or only its ward or district. */
export type Found = { point: Point; words: string; at: 'door' | 'street' | 'area' };

/** Doors this close to one another are one place. */
const ONE_PLACE_M = 1000;
/** The farthest a door may be from the middle of the ward or district written. */
const AREA_M = 10_000;
/** The least `place_rank` of a street; a ward, a district and a town rank below it. */
const STREET_RANK = 26;

export type Hit = {
  point: Point;
  words: string;
  /** The house numbers the answer holds itself. */
  numbers: readonly string[];
  /** A street, a house or a named place, not an area. */
  street: boolean;
};

const degrees = (text: unknown) =>
  typeof text === 'string' && text.trim() !== '' ? Number(text) : undefined;
const numberKey = (text: string) => text.replace(/\s+/g, '').toLowerCase();

/** The answers that hold a point, in the order given. */
export function hitsIn(answer: unknown): Hit[] {
  if (!Array.isArray(answer)) return [];
  return answer.flatMap((one: unknown) => {
    const held = Object(one) as Record<string, unknown>;
    const point = pointOf({ lat: degrees(held['lat']), lng: degrees(held['lon']) });
    if (!point) return [];
    const name = typeof held['display_name'] === 'string' ? held['display_name'] : '';
    const number = (Object(held['address']) as Record<string, unknown>)['house_number'];
    return [
      {
        point,
        words: name
          .split(', ')
          .filter((part) => part !== 'Việt Nam' && !/^\d{5,6}$/.test(part))
          .join(', '),
        numbers: typeof number === 'string' ? number.split(/[;,]/).map(numberKey) : [],
        street: held['category'] === 'highway' || Number(held['place_rank']) >= STREET_RANK,
      },
    ];
  });
}

/** Metres between two points, flat: enough for a town. */
function metres(a: Point, b: Point) {
  const degree = 111_320;
  return Math.hypot(
    (a.lat - b.lat) * degree,
    (a.lng - b.lng) * degree * Math.cos((a.lat * Math.PI) / 180),
  );
}

/** The doors that hold the very number typed; none where none was typed. */
export const doorsAt = (hits: readonly Hit[], number: string | undefined) =>
  number === undefined ? [] : hits.filter((hit) => hit.numbers.includes(numberKey(number)));

/** The one door the answers mean: the first, where all stand together. */
export const oneDoor = ([first, ...others]: readonly Hit[]) =>
  first && others.every((other) => metres(first.point, other.point) <= ONE_PLACE_M)
    ? first
    : undefined;

/** The nearest of the answers to the middle of an area, none beyond `AREA_M`. */
export function nearest(hits: readonly Hit[], area: Point): Hit | undefined {
  const close = hits.filter((hit) => metres(hit.point, area) <= AREA_M);
  return close.sort((a, b) => metres(a.point, area) - metres(b.point, area))[0];
}
