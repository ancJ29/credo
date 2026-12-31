/**
 * The point of a written address: OpenStreetMap's public lookup (Nominatim), from the person's own browser. Its usage
 * policy (https://operations.osmfoundation.org/policies/nominatim/) is read before this lookup is changed, and met so:
 * by a person's own press alone (the pin's window opened on a typed address, then Enter or the search's press) and
 * never while typing or moving the map, at most three calls a press (the street and today's province;
 * the ward or district as written, where the address names one; then the whole address), stopping at the first sure
 * answer, and a door is sure only near that ward or district where the map knows it; the address alone is
 * sent, from its street on, never a name or a phone (`addressAsked.ts`); one call a second, one at a time and an answer
 * kept (`lookups.ts`); the page's origin identifies the application; the map the answer is shown on carries the credit.
 * The address of the service is this one constant, so a switch to another, which the service may ask for, is this line
 * and a release.
 */
import { addressAsked } from './addressAsked';
import { type Ask, askNominatim } from './lookups';
import type { Maps } from './page';
import { doorsAt, type Found, type Hit, hitsIn, nearest, oneDoor } from './placeHits';

/** Where the lookup goes. */
const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';
/** How far around the shop an answer is preferred, in degrees each way; a preference, never a bound. */
const AROUND = 0.5;

const found = ({ point, words }: Hit, at: Found['at']): Found => ({ point, words, at });

/** The lookup over a queue and a cache. A door is said only where the answer holds the very number typed. */
export const findPlaceBy =
  (ask: Ask): Maps['find'] =>
  async (address, near, language) => {
    const asked = addressAsked(address);
    if (!asked) return null;
    const around = near
      ? `&viewbox=${near.lng - AROUND},${near.lat + AROUND},${near.lng + AROUND},${near.lat - AROUND}`
      : '';
    // none where the call failed
    const call = (words: string) =>
      ask(
        `find:${language}:${around}:${words.toLowerCase()}`,
        `${NOMINATIM_SEARCH}?format=jsonv2&addressdetails=1&limit=5&countrycodes=vn&accept-language=${language}${around}&q=${encodeURIComponent(words)}`,
        hitsIn,
      );

    const first = await call(asked.street);
    // offline or refused: no more is asked
    if (first === null) return null;
    // asked before any door is said: the same street and number stand in more than one district
    const area = asked.area === undefined ? undefined : (await call(asked.area))?.[0];
    // with an area the map knows, a door counts only near it; without one, only where the answers mean one place
    const doorOf = (hits: readonly Hit[]) => {
      const doors = doorsAt(hits, asked.number);
      return area ? nearest(doors, area.point) : oneDoor(doors);
    };
    const sure = doorOf(first);
    if (sure) return found(sure, 'door');

    let whole: readonly Hit[] = [];
    // with no number typed no door can be sure, so the whole is asked only where nothing was found
    if (asked.number !== undefined || first.length === 0) {
      whole = (await call(asked.whole)) ?? [];
      const door = doorOf(whole);
      if (door) return found(door, 'door');
    }

    const hits = [...first, ...whole];
    const streets = hits.filter((hit) => hit.street);
    const street = area ? nearest(streets, area.point) : streets[0];
    if (street) return found(street, 'street');
    const wide = area ?? hits[0];
    return wide ? found(wide, 'area') : null;
  };

/** The browser's own lookup, in the app's one queue. */
export const findPlace = findPlaceBy(askNominatim);
