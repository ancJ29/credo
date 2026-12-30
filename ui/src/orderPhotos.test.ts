import { describe, expect, it, vi } from 'vitest';
import { memoryKeyValue, orderPhotos } from './heldPhotos';
import { photoStoreOf, sendOrderPhotos, shrinkOf } from './orderPhotos';
import { shrinkToOrderPhoto } from './photo';

const PICTURE = 'data:image/jpeg;base64,AAAA';

/** A page with three photos held, and a call that answers as told. */
async function page() {
  const store = orderPhotos(memoryKeyValue(), { company: 'demo', person: 'lan' });
  for (const id of ['a', 'b', 'c']) await store.put(id, PICTURE);
  const api = {
    askOrderPhotoAddress: vi.fn(() => Promise.resolve({ kind: 'address', url: 'u' })),
    putPhoto: vi.fn(() => Promise.resolve()),
    orderPhotoSent: vi.fn(() => Promise.resolve()),
  };
  return { store, api, page: { api: api as never, orderPhotos: store } };
}

describe('an order’s photos, sent', () => {
  it('goes through those the device holds, one that arrived already sent no more, and lets each go', async () => {
    const { store, api, page: held } = await page();
    api.askOrderPhotoAddress.mockResolvedValueOnce({ kind: 'arrived' } as never);
    expect(await sendOrderPhotos(held, 'o', ['a', 'b', 'other'])).toBe(0);
    expect(api.askOrderPhotoAddress).toHaveBeenCalledTimes(2);
    expect(api.putPhoto).toHaveBeenCalledOnce();
    expect(await store.read(['a', 'b', 'c'])).toEqual({ c: PICTURE });
  });

  it('stops at the first that fails and says how many are still held', async () => {
    const { store, api, page: held } = await page();
    api.putPhoto.mockResolvedValueOnce().mockRejectedValueOnce(new Error('no network'));
    expect(await sendOrderPhotos(held, 'o', ['a', 'b', 'c'])).toBe(2);
    expect(Object.keys(await store.read(['a', 'b', 'c']))).toEqual(['b', 'c']);
  });

  it('keeps them as long as the app, and makes them small by the app’s own rule, on a page handed neither', () => {
    expect(photoStoreOf({})).toBe(photoStoreOf({}));
    expect(shrinkOf({})).toBe(shrinkToOrderPhoto);
  });
});
