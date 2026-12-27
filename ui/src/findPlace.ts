/**
 * The point of a written address: OpenStreetMap's public lookup (Nominatim), from the person's own browser. Its usage
 * policy (https://operations.osmfoundation.org/policies/nominatim/) is read before this lookup is changed, and met so:
 * by a person's own press alone and never while typing, at most two a press (the address, then its last parts alone
 * where it is not found); the address alone is sent, never a name or a phone; one
 * call a second, one at a time and an answer kept (`lookups.ts`); the page's origin identifies the application; the
 * map the answer is shown on carries the credit. The address of the service is this one constant, so a switch to
 * another, which the service may ask for, is this line and a release.
 */
import { type Point, pointOf } from '@credo/shared';
import { type Ask, askNominatim } from './lookups';
import type { Maps } from './page';

/** Where the lookup goes. */
export const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';
/** How far around the shop an answer is preferred, in degrees each way; a preference, never a bound. */
const AROUND = 0.5;

/** The point of the first answer, none where there is none (the lookup gives its degrees as text). */
export function foundIn(answer: unknown): Point | null {
  const first = Object(Array.isArray(answer) ? answer[0] : undefined) as Record<string, unknown>;
  const degrees = (text: unknown) =>
    typeof text === 'string' && text.trim() !== '' ? Number(text) : undefined;
  return pointOf({ lat: degrees(first['lat']), lng: degrees(first['lon']) }) ?? null;
}

/** The lookup over a queue and a cache. */
export const findPlaceBy =
  (ask: Ask): Maps['find'] =>
  (address, near, language) => {
    const words = address.trim().replace(/\s+/g, ' ');
    const around = near
      ? `&viewbox=${near.lng - AROUND},${near.lat + AROUND},${near.lng + AROUND},${near.lat - AROUND}`
      : '';
    return ask(
      `find:${language}:${around}:${words.toLowerCase()}`,
      `${NOMINATIM_SEARCH}?format=jsonv2&limit=1&countrycodes=vn&accept-language=${language}${around}&q=${encodeURIComponent(words)}`,
      foundIn,
    );
  };

/** The browser's own lookup, in the app's one queue. */
export const findPlace = findPlaceBy(askNominatim);
