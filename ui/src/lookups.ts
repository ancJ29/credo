/**
 * The app's one way to OpenStreetMap's public Nominatim, which a photo's words (`placeWords.ts`) and an address's point
 * (`findPlace.ts`) both ask through. Its usage policy is read at https://operations.osmfoundation.org/policies/nominatim/
 * and met here for both: at most one call a second and one at a time for the whole page, never two at once between
 * them, an answer kept and never asked for again, and a failure that gives none rather than a try again.
 */

/** How long one call may take. */
const LOOKUP_MS = 4000;
/** The least time between two calls, as the policy asks (one a second). */
export const LOOKUP_GAP_MS = 1000;
/** How many answers are kept, of every kind together. */
export const CACHE_SIZE = 50;

/** What a lookup is made of: the browser's `fetch`, its clock and a wait; each is a stand-in in a test. */
export type LookupParts = {
  fetcher: (url: string, init: { credentials: 'omit'; signal: AbortSignal }) => Promise<Response>;
  now: () => number;
  wait: (ms: number) => Promise<void>;
};

/** One question: answered from what is kept under `key`, else asked at `url` and read by `read`; none where the call
 * fails in any way (offline, refused, a 429, a malformed answer, too slow), and never an error. */
export type Ask = <T>(
  key: string,
  url: string,
  read: (answer: unknown) => T | null,
) => Promise<T | null>;

/** A queue and a cache of its own. */
export function lookupsWith({ fetcher, now, wait }: LookupParts): Ask {
  const kept = new Map<string, unknown>();
  let queue: Promise<unknown> = Promise.resolve();
  let last = -Infinity;

  async function call<T>(key: string, url: string, read: (answer: unknown) => T | null) {
    const gap = last + LOOKUP_GAP_MS - now();
    if (gap > 0) await wait(gap);
    last = now();
    try {
      const response = await fetcher(url, {
        credentials: 'omit',
        signal: AbortSignal.timeout(LOOKUP_MS),
      });
      if (!response.ok) return null;
      const answer = read(await response.json());
      kept.set(key, answer);
      if (kept.size > CACHE_SIZE) kept.delete(kept.keys().next().value!);
      return answer;
    } catch {
      return null;
    }
  }

  return <T>(key: string, url: string, read: (answer: unknown) => T | null) => {
    const next = queue.then(() =>
      kept.has(key) ? (kept.get(key) as T | null) : call(key, url, read),
    );
    queue = next;
    return next;
  };
}

/** The browser's own parts. */
export const BROWSER_LOOKUP: LookupParts = {
  fetcher: (url, init) => fetch(url, init),
  now: () => Date.now(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** The page's one queue: every lookup of the app goes through it. */
export const askNominatim = lookupsWith(BROWSER_LOOKUP);
