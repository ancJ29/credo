/**
 * A point in words, for a delivery's photo and for the address written beside a place chosen on the map: the phone's own call to OpenStreetMap's public reverse lookup (Nominatim).
 * Its usage policy is read at https://operations.osmfoundation.org/policies/nominatim/ and met here: the page's origin
 * identifies the application (a browser cannot set its User-Agent, and the call sets no referrer policy of its own),
 * at most one call a second and one at a time and an answer kept and never asked for again at the same door (both by
 * `lookups.ts`, the queue this shares with an address's lookup), the credit
 * "© OpenStreetMap" drawn on the photo and on the map the point was chosen on, one reverse lookup a shot, one at the
 * press that takes a place beside an empty address box, and never a bulk or a grid. The address is this one
 * constant, so a switch to another service, which the service may ask for, is this line and a release.
 */
import { MAX_PLACE_WORDS } from '@credo/shared';
import { askNominatim, type Ask, type LookupParts, lookupsWith } from './lookups';
import type { PlaceWords } from './photoTypes';

export { CACHE_SIZE, LOOKUP_GAP_MS, type LookupParts } from './lookups';

/** Where the lookup goes. */
export const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
/** The first of an address's parts that holds words. */
const firstOf = (address: Record<string, unknown>, keys: readonly string[]) => {
  for (const key of keys) {
    const value = address[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
};

/** The words of an answer: the house number and road, the ward, the district and the city or province, joined by ", ",
 * each once, no postcode and no country; none where the answer holds none of them. At most `MAX_PLACE_WORDS` characters. */
export function wordsOf(answer: unknown): string | null {
  const address = (answer as { address?: unknown } | null)?.address;
  if (typeof address !== 'object' || address === null) return null;
  const parts = address as Record<string, unknown>;
  const road = firstOf(parts, ['road']);
  const number = firstOf(parts, ['house_number']);
  const street = road === null ? null : number === null ? road : `${number} ${road}`;
  const found = [
    street,
    firstOf(parts, ['quarter', 'suburb', 'neighbourhood', 'village', 'hamlet']),
    firstOf(parts, ['city_district', 'county', 'town']),
    firstOf(parts, ['city', 'state']),
  ].filter((part): part is string => part !== null);
  const words = [...new Set(found)].join(', ');
  return words === '' ? null : words.slice(0, MAX_PLACE_WORDS);
}

/** The lookup of a place's words over a queue and a cache (`lookups.ts`). */
const wordsBy =
  (ask: Ask): PlaceWords =>
  (place, language) =>
    ask(
      // a second shot within about 11 metres of one is answered from the cache
      `words:${language}:${place.lat.toFixed(4)},${place.lng.toFixed(4)}`,
      `${NOMINATIM_REVERSE}?format=jsonv2&lat=${place.lat}&lon=${place.lng}&zoom=18&addressdetails=1&accept-language=${language}`,
      wordsOf,
    );

/** A lookup with its own cache and its own queue, of the parts given. */
export const placeWordsWith = (parts: LookupParts): PlaceWords => wordsBy(lookupsWith(parts));

/** The browser's own lookup, in the app's one queue. */
export const lookUpPlace: PlaceWords = wordsBy(askNominatim);
