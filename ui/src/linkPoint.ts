/**
 * A point read from what a person pastes into the box of a map link (`MapBox`): a Google Maps link that holds its place,
 * or two numbers copied off a map.
 */
import { mapUrlIsValid, type Point } from '@credo/shared';

/** Where a point of a customer can be. */
const VIETNAM = { south: 8, north: 23.5, west: 102, east: 110 };
const DEGREES = '(-?\\d{1,3}(?:\\.\\d+)?)';

const inVietnam = (lat: number, lng: number): Point | undefined =>
  lat >= VIETNAM.south && lat <= VIETNAM.north && lng >= VIETNAM.west && lng <= VIETNAM.east
    ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
    : undefined;

/** The point a Google Maps link holds: the place's own (`!3d…!4d…`) before the one asked (`q`, `query`, `ll`) and the
 * one the view stood on (`@…`). None for a link that holds none (a short one) or one outside Vietnam. */
export function pointInLink(text: string): Point | undefined {
  const url = text.trim();
  if (!mapUrlIsValid(url)) return undefined;
  const place = [...url.matchAll(new RegExp(`!3d${DEGREES}!4d${DEGREES}`, 'g'))].at(-1);
  const params = new URL(url).searchParams;
  const pair = new RegExp(`^(?:loc:)?\\s*${DEGREES}\\s*,\\s*${DEGREES}$`);
  const asked = ['q', 'query', 'll']
    .map((name) => pair.exec(params.get(name) ?? ''))
    .find((match) => match !== null);
  const view = new RegExp(`@${DEGREES},${DEGREES}`).exec(url);
  const [, lat, lng] = place ?? asked ?? view ?? [];
  return lat === undefined ? undefined : inVietnam(Number(lat), Number(lng));
}

/** The Google Maps link to two numbers copied off a map ("10.8668, 106.6798", with N and E or a semicolon), none for
 * any other text. */
export function linkOfNumbers(text: string): string | undefined {
  const match =
    /^\(?\s*(\d{1,2}\.\d+)\s*°?\s*N?\s*(?:[,;]\s*|\s+)(\d{1,3}\.\d+)\s*°?\s*E?\s*\)?$/i.exec(
      text.trim(),
    );
  return match ? `https://maps.google.com/?q=${match[1]},${match[2]}` : undefined;
}
