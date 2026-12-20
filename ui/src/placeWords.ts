/**
 * The place of a delivery's photo in words: the phone's own call to OpenStreetMap's public reverse lookup (Nominatim).
 * Its usage policy is read at https://operations.osmfoundation.org/policies/nominatim/ and met here: the page's origin
 * identifies the application (a browser cannot set its User-Agent, and the call sets no referrer policy of its own),
 * at most one call a second and one at a time, an answer kept and never asked for again at the same door, the credit
 * "© OpenStreetMap" drawn on the photo, one reverse lookup a shot and never a bulk or a grid. The address is this one
 * constant, so a switch to another service, which the service may ask for, is this line and a release.
 */
import type { Language, PhotoPlace } from '@credo/shared';
import { MAX_PLACE_WORDS } from '@credo/shared';
import type { PlaceWords } from './photoTypes';

/** Where the lookup goes. */
export const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
/** How long one call may take. */
export const LOOKUP_MS = 4000;
/** The least time between two calls, as the policy asks (one a second). */
export const LOOKUP_GAP_MS = 1000;
/** How many answers are kept: a second shot within about 11 metres of one is answered from here. */
export const CACHE_SIZE = 50;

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

/** What a lookup is made of: the browser's `fetch`, its clock and a wait; each is a stand-in in a test. */
export type LookupParts = {
  fetcher: (url: string, init: { credentials: 'omit'; signal: AbortSignal }) => Promise<Response>;
  now: () => number;
  wait: (ms: number) => Promise<void>;
};

/** A lookup with its own cache and its own queue: one call at a time, at least `LOOKUP_GAP_MS` apart, a failure of any
 * kind (offline, refused, a 429, a malformed answer, too slow) giving none and never an error. */
export function placeWordsWith({ fetcher, now, wait }: LookupParts): PlaceWords {
  const kept = new Map<string, string | null>();
  let queue: Promise<unknown> = Promise.resolve();
  let last = -Infinity;

  async function call(place: PhotoPlace, language: Language, key: string) {
    const gap = last + LOOKUP_GAP_MS - now();
    if (gap > 0) await wait(gap);
    last = now();
    const url = `${NOMINATIM_REVERSE}?format=jsonv2&lat=${place.lat}&lon=${place.lng}&zoom=18&addressdetails=1&accept-language=${language}`;
    try {
      const response = await fetcher(url, {
        credentials: 'omit',
        signal: AbortSignal.timeout(LOOKUP_MS),
      });
      if (!response.ok) return null;
      const words = wordsOf(await response.json());
      kept.set(key, words);
      if (kept.size > CACHE_SIZE) kept.delete(kept.keys().next().value!);
      return words;
    } catch {
      return null;
    }
  }

  return (place, language) => {
    const key = `${language}:${place.lat.toFixed(4)},${place.lng.toFixed(4)}`;
    const next = queue.then(() => (kept.has(key) ? kept.get(key)! : call(place, language, key)));
    queue = next;
    return next;
  };
}

/** The browser's own lookup. */
export const lookUpPlace: PlaceWords = placeWordsWith({
  fetcher: (url, init) => fetch(url, init),
  now: () => Date.now(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
