import { photoAddressRequestOf } from '@credo/shared';
import { memoryKeyValue, orderPhotos, type OrderPhotoStore } from './heldPhotos';
import type { PageProps } from './page';
import { shrinkToOrderPhoto } from './photo';

/** The store of a page that was handed none: the photos last as long as the app. */
const unkept = orderPhotos(memoryKeyValue(), { company: '', person: '' });

/** Where this page keeps the photos not sent yet. */
export const photoStoreOf = (page: Pick<PageProps, 'orderPhotos'>): OrderPhotoStore =>
  page.orderPhotos ?? unkept;

/** What this page makes a chosen picture small with. */
export const shrinkOf = (page: Pick<PageProps, 'shrinkOrderPhoto'>) =>
  page.shrinkOrderPhoto ?? shrinkToOrderPhoto;

/** The pictures of an edit let go, those the order does not name, leave the device. */
export function letPhotosGo(
  page: Pick<PageProps, 'orderPhotos'>,
  added: readonly string[] = [],
  saved: readonly string[] = [],
) {
  for (const id of added) if (!saved.includes(id)) void photoStoreOf(page).remove(id);
}

/**
 * Sends the photos of an order's message that this device still holds: an address for each, the picture to it, then the
 * word that it arrived, and the device lets it go, unless it is to `keep` it: a correction's photo is named by no
 * order until the save, so only the device has a picture of it till then. A photo the device does not hold arrived already or was made on
 * another. It stops at the first failure and answers how many are still on the device; the order stays as it is.
 */
export async function sendOrderPhotos(
  page: Pick<PageProps, 'api' | 'orderPhotos'>,
  orderId: string,
  ids: readonly string[],
  { keep = false }: { keep?: boolean } = {},
): Promise<number> {
  const store = photoStoreOf(page);
  const held = await store.read(ids);
  const waiting = ids.filter((id) => held[id] !== undefined);
  for (const [at, id] of waiting.entries()) {
    try {
      const { type, bytes } = photoAddressRequestOf(held[id]);
      const asked = await page.api.askOrderPhotoAddress(orderId, { id, type, bytes });
      if (asked.kind === 'address') {
        await page.api.putPhoto(asked.url, held[id]);
        await page.api.orderPhotoSent(orderId, { id });
      }
      if (!keep) await store.remove(id);
    } catch {
      return waiting.length - at;
    }
  }
  return 0;
}
