import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { MessagePhotos } from './MessagePhotos';

const words = DICTIONARIES.vi.orders;
const user = userEvent.setup({ delay: null });
const URL = 'https://photos.example/a?sig=1';
const [OLD, NEW] = ['01ARZ3NDEKTSV4RRFFQ69G5FAA', '01ARZ3NDEKTSV4RRFFQ69G5FAB'] as const;

describe('the photos of what a customer sent, where they are read', () => {
  const shown = (photos: object[], gone = false) => {
    const getOrderPhotos = vi.fn(() => Promise.resolve({ photos }));
    const pictureIsGone = vi.fn(() => Promise.resolve(gone));
    // the device still holds a copy of the old one
    const held = { [OLD]: 'data:image/jpeg;base64,AAAA' };
    const page = {
      api: { getOrderPhotos, pictureIsGone },
      orderPhotos: { read: () => Promise.resolve(held), put: vi.fn(), remove: vi.fn() },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    atWidth('wide');
    draw(<MessagePhotos page={page} of={{ order: 'o1' }} ids={[OLD, NEW]} send="o1" />, 'vi');
    return getOrderPhotos;
  };

  it('says one too old is, and neither draws the copy on this device, nor calls it unsent, nor offers to send it', async () => {
    shown([
      { id: OLD, old: true },
      { id: NEW, url: URL },
    ]);

    expect(await screen.findByText(words.photoOld)).toBeTruthy();
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(1));
    expect(document.querySelector('img')?.getAttribute('src')).toBe(URL);
    expect(screen.queryByText(words.photoWaiting)).toBeNull();
    expect(screen.queryByText(words.photoGone)).toBeNull();
    expect(screen.queryByRole('button', { name: words.photosSendAgain })).toBeNull();
    // the one press opens the other photo
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('says there is no photo where the store has none, with no press that reads it again', async () => {
    shown(
      [
        { id: OLD, old: true },
        { id: NEW, url: URL },
      ],
      true,
    );

    await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
    fireEvent.error(document.querySelector('img')!);
    expect(await screen.findByText(words.photoNone)).toBeTruthy();
    expect(screen.queryByText(words.proofMissing)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says once under the squares that a picture did not load, and reads the addresses again at the press', async () => {
    const read = shown([
      { id: OLD, url: `${URL}2` },
      { id: NEW, url: URL },
    ]);

    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    for (const picture of document.querySelectorAll('img')) fireEvent.error(picture);
    expect(await screen.findByText(words.proofMissing)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('img', { name: /^Ảnh \d$/ })).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.common.retry }));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    expect(screen.queryByText(words.proofMissing)).toBeNull();
  });

  it.each([true, false])(
    'opens a photo whole, which says of its own picture that there is none (%s) or that it did not load',
    async (gone) => {
      const read = shown([{ id: NEW, url: URL }], gone);
      await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
      await user.click(document.querySelector('img')!.closest('button')!);
      const window_ = await screen.findByRole('dialog');
      fireEvent.error(window_.querySelector('img')!);
      if (gone) {
        expect(await within(window_).findByText(words.photoNone)).toBeTruthy();
        expect(window_.querySelector('img')).toBeNull();
      } else {
        await user.click(
          await within(window_).findByRole('button', { name: DICTIONARIES.vi.common.retry }),
        );
        await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
        expect(window_.querySelector('img')).not.toBeNull();
      }
    },
  );
});
