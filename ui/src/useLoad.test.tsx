import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { useLoad } from './page';
import { makeQueryClient } from './queries';

const setup = () => {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
  return { client, wrapper, page };
};

describe('a page reads through the query client', () => {
  it('A first visit is loading, then ready with the data', async () => {
    const { wrapper, page } = setup();
    const { result } = renderHook(() => useLoad(['x'], () => Promise.resolve('one'), page), {
      wrapper,
    });
    expect(result.current).toMatchObject({ status: 'loading', data: null });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toBe('one');
  });

  it('A visit again draws the last data at once while it reads again', async () => {
    const { wrapper, page } = setup();
    let n = 0;
    const load = () => Promise.resolve(`read ${++n}`);
    const first = renderHook(() => useLoad(['x'], load, page), { wrapper });
    await waitFor(() => expect(first.result.current.data).toBe('read 1'));
    first.unmount();

    const again = renderHook(() => useLoad(['x'], load, page), { wrapper });
    expect(again.result.current).toMatchObject({ status: 'ready', data: 'read 1' });
    await waitFor(() => expect(again.result.current.data).toBe('read 2'));
  });

  it('A failed read is failed once, with no retry, and a 401 signs out once', async () => {
    const { wrapper, page } = setup();
    const load = vi.fn(() => Promise.reject(new ApiError(401)));
    const { result } = renderHook(() => useLoad(['x'], load, page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.data).toBeNull();
    expect(load).toHaveBeenCalledOnce();
    expect(page.onSignedOut).toHaveBeenCalledOnce();
  });

  it('Reload empties the read and runs it again, as a first visit', async () => {
    const { wrapper, page } = setup();
    let n = 0;
    const { result } = renderHook(() => useLoad(['x'], () => Promise.resolve(++n), page), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe(2));
  });

  it('A fresh read is not kept once its page has left', async () => {
    const { client, wrapper, page } = setup();
    const first = renderHook(
      () => useLoad(['x'], () => Promise.resolve('one'), page, { fresh: true }),
      { wrapper },
    );
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    first.unmount();
    await waitFor(() => expect(client.getQueryData(['x'])).toBeUndefined());
  });
});
