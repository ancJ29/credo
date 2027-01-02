import { useEffect, useState } from 'react';
import { photoStoreOf } from '../orderPhotos';
import { type PageProps, useLoad } from '../page';
import type { Square } from './PhotoSquares';

/** Whose message the photos are read from: an order's, or a delivery note's. */
export type PhotosOf = { order: string } | { note: string };

/**
 * The pictures of a message's photos: `local` those the device still holds (not arrived yet), `urls` the addresses of
 * those that arrived, read as the page opens and kept nowhere; one past the time the company keeps photos arrived and
 * has none. `of` none, or no ids, asks nothing.
 */
export function useMessagePhotos(page: PageProps, of: PhotosOf | null, ids: readonly string[]) {
  const named = ids.join();
  const loaded = useLoad(
    ['order-photos', of, named],
    () => {
      // asked only where there is somebody's to ask (`enabled`)
      const from = of!;
      return 'order' in from
        ? page.api.getOrderPhotos(from.order)
        : page.api.getNotePhotos(from.note);
    },
    page,
    { fresh: true, enabled: of !== null && named !== '' },
  );
  /** What the device holds, and the ids it has been asked about. */
  const [held, setHeld] = useState<{ asked: string; found: Record<string, string> }>({
    asked: '',
    found: {},
  });
  /** Moved on to read the device again, after a send. */
  const [read, setRead] = useState(0);
  const [store] = useState(() => photoStoreOf(page));
  const arrived = loaded.data?.photos.length;
  useEffect(() => {
    let gone = false;
    void store.read(named === '' ? [] : named.split(',')).then((found) => {
      if (!gone) setHeld({ asked: named, found });
    });
    return () => {
      gone = true;
    };
  }, [store, named, read, arrived]);
  const local = held.found;
  const answered = loaded.data?.photos ?? [];
  const urls: Record<string, string> = Object.fromEntries(
    answered.flatMap(({ id, url }) => (url === undefined ? [] : [[id, url]])),
  );
  /** Those the server says are too old to be shown. */
  const old = new Set(answered.filter((photo) => photo.old).map(({ id }) => id));
  /** The server has not said it arrived: one still on this device is then to be sent. */
  const lacks = (id: string) => !urls[id] && !old.has(id);
  const asks = of !== null && named !== '';
  /** The addresses are being read. */
  const reading = asks && loaded.status === 'loading' && !loaded.paused;
  /** They could not be: the read failed, or the device is offline. */
  const failed =
    asks && (loaded.status === 'failed' || (loaded.status === 'loading' && loaded.paused));
  const looked = new Set(held.asked.split(','));
  const again = () => {
    // with addresses in hand they stay drawn while they are read again, so an opened photo stays open; the device
    // is read once they are in, so that a photo just sent is never in neither
    if (loaded.data) void loaded.check().then(() => setRead((n) => n + 1));
    else {
      setRead((n) => n + 1);
      loaded.reload();
    }
  };
  /** One photo as a square draws it, `src` where it has a picture. */
  const squareOf = (id: string, src = local[id] ?? urls[id]): Square => {
    // one too old is opened by nobody, a copy still on this device or not
    if (old.has(id)) return { id, state: 'old' };
    if (src !== undefined) return { id, src };
    if (reading || !looked.has(id)) return { id, state: 'reading' };
    return failed ? { id, state: 'failed' } : { id };
  };
  return { local, urls, lacks, reading, failed, again, squareOf };
}
