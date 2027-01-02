import { photoDayOf, photoTooOld, photoYearsOf, vietnamDay } from '@credo/shared';
import { photoAddress, type PhotoStore } from '../photo-store';
import type { TenantStorage } from './records';
import { readSettings } from './settings';

/**
 * Where each stored photo of a company is read from, in the order given, what else is said of it kept: a signed
 * address, or `old` and no address for one past the time the company keeps photos. Its day is the one in its
 * object's key, else the day its record came; one with neither is never old. The company's time is read once, and
 * only where there is a photo. `store` may be none only where there is no photo.
 */
export async function photoSources<P extends { name: string; receivedAt?: number | undefined }>(
  storage: TenantStorage,
  store: PhotoStore | null,
  photos: readonly P[],
  { today, now }: { today: string; now: number },
) {
  if (photos.length === 0) return [];
  const config = (await readSettings(storage))?.part('config')?.record;
  const years = config && photoYearsOf(config);
  return photos.map(({ name, receivedAt, ...said }) => {
    const day =
      photoDayOf(name) ?? (receivedAt === undefined ? null : vietnamDay(receivedAt));
    return {
      ...said,
      ...(photoTooOld(day, today, years)
        ? { old: true as const }
        : { url: photoAddress(store!, name, now) }),
    };
  });
}
