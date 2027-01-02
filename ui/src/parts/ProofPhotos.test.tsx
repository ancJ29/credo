import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { ProofPhotos } from './ProofPhotos';

const words = DICTIONARIES.en.orders;
const user = userEvent.setup({ delay: null });

describe('the proof of a delivery', () => {
  const proof = (
    reply: {
      photos: {
        url?: string;
        old?: true;
        taken?: {
          by: string;
          at: number;
          source: 'camera' | 'file';
          place?: { lat: number; lng: number };
        };
      }[];
    },
    grid?: boolean,
    pictureIsGone = vi.fn(() => Promise.resolve(false)),
  ) => {
    const getDeliveryPhoto = vi.fn().mockResolvedValue(reply);
    const page = {
      api: { getDeliveryPhoto, pictureIsGone },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const { client } = draw(<ProofPhotos page={page} id="d1" grid={grid} />);
    return Object.assign(getDeliveryPhoto, { client });
  };
  const URL = 'https://photos.example/a?sig=1';

  it('says who took it and when', async () => {
    atWidth('wide');
    proof({
      photos: [{ url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'camera' } }],
    });

    expect(await screen.findByText(/Taken by Minh/)).toBeTruthy();
  });

  it('leads to the map at the point it was taken, and offers no way where it has no place', async () => {
    atWidth('phone');
    const taken = { by: 'Minh', at: 1_766_000_000_000, source: 'camera' as const };
    proof(
      {
        photos: [
          { url: URL, taken: { ...taken, place: { lat: 10.7769, lng: 106.7009 } } },
          { url: `${URL}2`, taken },
        ],
      },
      true,
    );

    const link = await screen.findByRole('link', { name: DICTIONARIES.en.places.view });
    expect(link.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=10.7769,106.7009',
    );
    // the picture is a press of its own, so the link stands outside it
    expect(link.closest('button')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('is drawn on a phone too, saying it was sent from a file', async () => {
    atWidth('phone');
    proof({ photos: [{ url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'file' } }] });

    expect(await screen.findByText(/Sent from a file by Minh/)).toBeTruthy();
  });

  it('is the photo alone, and says nothing of who where that is not known', async () => {
    atWidth('wide');
    proof({ photos: [{ url: URL }] });

    await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
    expect(screen.queryByText(words.proofTitle)).toBeNull();
    expect(screen.queryByText(/Taken by/)).toBeNull();
  });

  it('stacks several photos in the order kept, each with its own line, and one that never arrived says so in its own place', async () => {
    atWidth('wide');
    const second = 'https://photos.example/b?sig=1';
    proof({
      photos: [
        { url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'camera' } },
        { url: second, taken: { by: 'Minh', at: 1_766_000_060_000, source: 'file' } },
      ],
    });

    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    expect([...document.querySelectorAll('img')].map((one) => one.getAttribute('src'))).toEqual([
      URL,
      second,
    ]);
    expect(screen.getByText(/Taken by Minh/)).toBeTruthy();
    expect(screen.getByText(/Sent from a file by Minh/)).toBeTruthy();
    fireEvent.error(document.querySelectorAll('img')[1]);
    expect(await screen.findByText(words.proofMissing)).toBeTruthy();
    expect(document.querySelectorAll('img')).toHaveLength(1);
    expect(screen.getByText(/Taken by Minh/)).toBeTruthy();
  });

  it('of a grid opens one photo whole in a window, which closes back to the grid', async () => {
    atWidth('wide');
    proof({ photos: [{ url: URL }, { url: `${URL}2` }] }, true);

    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    await user.click(document.querySelector('img')!.closest('button')!);
    const window_ = await screen.findByRole('dialog', { name: words.proofAlt });
    expect(window_.querySelector('img')?.getAttribute('src')).toBe(URL);
    await user.click(within(window_).getByRole('button', { name: DICTIONARIES.en.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.querySelectorAll('img')).toHaveLength(2);
  });

  it('that did not load reads the addresses again at “Retry”', async () => {
    atWidth('wide');
    const read = proof({ photos: [{ url: URL }] });

    await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
    fireEvent.error(document.querySelector('img')!);
    await user.click(await screen.findByRole('button', { name: DICTIONARIES.en.common.retry }));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(document.querySelector('img')).not.toBeNull();
  });

  it('is nothing at all for a delivery marked with no photo', async () => {
    atWidth('wide');
    const read = proof({ photos: [] }, true);

    await waitFor(() => expect(read.client.getQueryData(['delivery-photo', 'd1'])).toBeDefined());
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(words.proofMissing)).toBeNull();
  });

  it('says one too old is, keeps who took it and the way to the map, and opens nothing', async () => {
    atWidth('wide');
    const taken = {
      by: 'Minh',
      at: 1_766_000_000_000,
      source: 'camera' as const,
      place: { lat: 10.7769, lng: 106.7009 },
    };
    proof({ photos: [{ old: true, taken }, { url: URL }] }, true);

    expect(await screen.findByText(words.photoOld)).toBeTruthy();
    expect(screen.getByText(/Taken by Minh/)).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.places.view })).toBeTruthy();
    expect(document.querySelectorAll('img')).toHaveLength(1);
    // the one press is the other picture's own
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('says there is no photo where the store has none, with no press that reads it again', async () => {
    atWidth('phone');
    const gone = vi.fn(() => Promise.resolve(true));
    proof({ photos: [{ url: URL }] }, false, gone);

    await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
    fireEvent.error(document.querySelector('img')!);
    expect(await screen.findByText(words.photoNone)).toBeTruthy();
    expect(gone).toHaveBeenCalledWith(URL);
    expect(screen.queryByText(words.proofMissing)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
