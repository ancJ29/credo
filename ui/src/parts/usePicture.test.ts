import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePicture } from './usePicture';

const URL = 'https://photos.example/a';

describe('the state of a stored photo’s picture', () => {
  const hooked = (pictureIsGone: (url: string) => Promise<boolean>) =>
    renderHook(() => usePicture({ pictureIsGone })).result;

  it('is old with no address, and drawn with one until it fails', () => {
    const picture = hooked(vi.fn());
    expect(picture.current.stateOf(undefined)).toBe('old');
    expect(picture.current.stateOf(URL)).toBe('shown');
  });

  it('is gone only where the store says so, and not loaded otherwise; each address is its own', async () => {
    const gone = vi.fn((url: string) => Promise.resolve(url === URL));
    const picture = hooked(gone);
    await act(() => {
      picture.current.onError(URL);
      picture.current.onError(`${URL}2`);
      return Promise.resolve();
    });
    expect(picture.current.stateOf(URL)).toBe('none');
    expect(picture.current.stateOf(`${URL}2`)).toBe('failed');
    expect(picture.current.stateOf(`${URL}3`)).toBe('shown');
  });

  it('forgets at a retry, and an answer to the try before it says nothing', async () => {
    let answer: (gone: boolean) => void = () => undefined;
    const picture = hooked(() => new Promise((resolve) => (answer = resolve)));
    act(() => picture.current.onError(URL));
    expect(picture.current.stateOf(URL)).toBe('asking');
    act(() => picture.current.retry());
    await act(() => {
      answer(true);
      return Promise.resolve();
    });
    expect(picture.current.stateOf(URL)).toBe('shown');
  });
});
