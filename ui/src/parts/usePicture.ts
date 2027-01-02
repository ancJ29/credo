import { useState } from 'react';
import type { Api } from '../api';

/** What is known of a stored photo's picture: drawn; past the time its company keeps photos (`old`); not in the
 * store (`none`); not loaded for any other reason (`failed`); or, for the moment, being asked which of the two. */
export type PictureState = 'shown' | 'old' | 'none' | 'failed' | 'asking';

/**
 * A stored photo's state, read by both parts that draw one, each picture known by its address. No address is the
 * server's word that the photo is too old, never the phone's clock. A picture that did not draw is asked about once:
 * `none` only where the store answers that it has none. `retry` forgets what did not load, so it is tried again.
 */
export function usePicture(api: Pick<Api, 'pictureIsGone'>) {
  const [broken, setBroken] = useState<Record<string, 'asking' | 'none' | 'failed'>>({});
  const stateOf = (url: string | undefined): PictureState =>
    url === undefined ? 'old' : (broken[url] ?? 'shown');
  const onError = (url: string) => {
    setBroken((held) => ({ ...held, [url]: 'asking' }));
    void api.pictureIsGone(url).then((gone) =>
      setBroken((held) =>
        // forgotten meanwhile by a retry: the answer is of the try before
        held[url] === 'asking' ? { ...held, [url]: gone ? 'none' : 'failed' } : held,
      ),
    );
  };
  const retry = () => setBroken({});
  return { stateOf, onError, retry };
}
