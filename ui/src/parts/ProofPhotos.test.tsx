import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { ProofPhotos } from './ProofPhotos';

const words = DICTIONARIES.en.orders;

describe('the proof of a delivery', () => {
  const proof = (reply: {
    photos: { url: string; taken?: { by: string; at: number; source: 'camera' | 'file' } }[];
  }) => {
    const page = {
      api: { getDeliveryPhoto: vi.fn().mockResolvedValue(reply) },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    return draw(<ProofPhotos page={page} id="d1" />);
  };
  const URL = 'https://photos.example/a?sig=1';

  it('says who took it and when', async () => {
    atWidth('wide');
    proof({
      photos: [{ url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'camera' } }],
    });

    expect(await screen.findByText(/Taken by Minh/)).toBeTruthy();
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
});
