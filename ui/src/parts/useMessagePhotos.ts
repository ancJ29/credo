import { useEffect, useState } from 'react';
import { photoStoreOf } from '../orderPhotos';
import { type PageProps, useLoad } from '../page';

/** Whose message the photos are read from: an order's, or a delivery note's. */
export type PhotosOf = { order: string } | { note: string };

/**
 * The pictures of a message's photos: `local` those the device still holds (not arrived yet), `urls` the addresses of
 * those that arrived, read as the page opens and kept nowhere. `of` none, or no ids, asks nothing.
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
  const [local, setLocal] = useState<Record<string, string>>({});
  /** Moved on to read the device again, after a send. */
  const [read, setRead] = useState(0);
  const [store] = useState(() => photoStoreOf(page));
  const arrived = loaded.data?.photos.length;
  useEffect(() => {
    let gone = false;
    void store.read(named === '' ? [] : named.split(',')).then((found) => {
      if (!gone) setLocal(found);
    });
    return () => {
      gone = true;
    };
  }, [store, named, read, arrived]);
  return {
    local,
    urls: Object.fromEntries(loaded.data?.photos.map(({ id, url }) => [id, url]) ?? []),
    /** The addresses are being read. */
    reading: of !== null && named !== '' && loaded.status === 'loading',
    failed: loaded.status === 'failed',
    again: () => {
      setRead((n) => n + 1);
      // with addresses in hand they stay drawn while they are read again, so an opened photo stays open
      if (loaded.data) void loaded.check();
      else loaded.reload();
    },
  };
}
