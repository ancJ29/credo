import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { type Read, refusal, useLoad, useLoads } from './page';

describe('a refusal on a page', () => {
  const props = () => ({
    api: {} as never,
    user: { name: 'x', root: false, permissions: {} },
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
  });

  it('A 401 signs the person out and a 403 reads who they are again; any other failure is the page’s own', () => {
    const out = props();
    refusal(new ApiError(401), out);
    expect(out.onSignedOut).toHaveBeenCalledOnce();
    expect(out.onForbidden).not.toHaveBeenCalled();

    const forbidden = props();
    refusal(new ApiError(403), forbidden);
    expect(forbidden.onForbidden).toHaveBeenCalledOnce();
    expect(forbidden.onSignedOut).not.toHaveBeenCalled();

    const other = props();
    refusal(new ApiError(503), other);
    refusal(new TypeError('boom'), other);
    expect(other.onSignedOut).not.toHaveBeenCalled();
    expect(other.onForbidden).not.toHaveBeenCalled();
  });
});

describe('a refusal names its kind', () => {
  it('Returns signedOut on a 401, forbidden on a 403 and failed otherwise', () => {
    const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
    expect(refusal(new ApiError(401), page)).toBe('signedOut');
    expect(refusal(new ApiError(403), page)).toBe('forbidden');
    expect(refusal(new ApiError(503), page)).toBe('failed');
    expect(refusal(new TypeError('boom'), page)).toBe('failed');
  });
});

describe('a refusal on a page with no 403 to answer', () => {
  it('A 403 is the page’s own failure there, and a 401 still signs out', () => {
    const onSignedOut = vi.fn();
    expect(() => refusal(new ApiError(403), { onSignedOut })).not.toThrow();
    expect(onSignedOut).not.toHaveBeenCalled();
    refusal(new ApiError(401), { onSignedOut });
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});

describe('a read that is read again', () => {
  const setup = (load: () => Promise<string>) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
    const hook = renderHook(() => useLoad(['k'], load, page), { wrapper });
    return { client, hook, page };
  };

  it('A second read that fails keeps the first data and says the check failed', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockRejectedValue(new ApiError(503));
    const { client, hook } = setup(load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    expect(hook.result.current.checkFailed).toBe(false);

    await act(() => client.refetchQueries({ queryKey: ['k'] }));
    await waitFor(() => expect(hook.result.current.checkFailed).toBe(true));
    expect(hook.result.current.status).toBe('ready');
    expect(hook.result.current.data).toBe('first');
  });

  it('A first read that fails fails', async () => {
    const bad = setup(vi.fn().mockRejectedValue(new ApiError(503)));
    await waitFor(() => expect(bad.hook.result.current.status).toBe('failed'));
    expect(bad.hook.result.current.checkFailed).toBe(false);
  });

  it.each([401, 403])(
    'a refused second read (%i) fails too, and signs out or asks who one is',
    async (status) => {
      const load = vi.fn().mockResolvedValueOnce('first').mockRejectedValue(new ApiError(status));
      const { client, hook, page } = setup(load);
      await waitFor(() => expect(hook.result.current.status).toBe('ready'));
      await act(() => client.refetchQueries({ queryKey: ['k'] }));
      await waitFor(() => expect(hook.result.current.status).toBe('failed'));
      expect(hook.result.current.data).toBeNull();
      expect(status === 401 ? page.onSignedOut : page.onForbidden).toHaveBeenCalledOnce();
    },
  );

  it('put keeps a record under the read’s own key', async () => {
    const { client, hook } = setup(vi.fn().mockResolvedValue('first'));
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    await act(async () => {
      hook.result.current.put('written');
      await Promise.resolve();
    });
    expect(client.getQueryData(['k'])).toBe('written');
    await waitFor(() => expect(hook.result.current.data).toBe('written'));
  });

  it('put wins over a read asked before it that answers after it', async () => {
    let answer: (value: string) => void = () => {};
    const load = vi
      .fn()
      .mockResolvedValueOnce('waiting')
      .mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)));
    const { client, hook } = setup(load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    const again = act(() => client.refetchQueries({ queryKey: ['k'] }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));

    await act(async () => {
      hook.result.current.put('sent');
      await Promise.resolve();
    });
    await act(async () => {
      answer('waiting');
      await Promise.resolve();
    });
    await again;
    expect(client.getQueryData(['k'])).toBe('sent');
    await waitFor(() => expect(hook.result.current.data).toBe('sent'));
  });

  it('check reads again with the data kept and answers with what it read, or null when it failed: the first stays while it runs, the new one after, and a failed one keeps the old and says so', async () => {
    let answer: (value: string) => void = () => {};
    const load = vi
      .fn()
      .mockResolvedValueOnce('first')
      .mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)))
      .mockRejectedValue(new ApiError(503));
    const { hook } = setup(load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));

    let again: Promise<Read<string>> = Promise.resolve(null);
    act(() => {
      again = hook.result.current.check();
    });
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(hook.result.current.status).toBe('ready');
    expect(hook.result.current.data).toBe('first');

    await act(async () => {
      answer('second');
      expect(await again).toEqual({ data: 'second' });
    });
    await waitFor(() => expect(hook.result.current.data).toBe('second'));
    expect(hook.result.current.checkFailed).toBe(false);

    await act(async () => expect(await hook.result.current.check()).toBeNull());
    await waitFor(() => expect(hook.result.current.checkFailed).toBe(true));
    expect(hook.result.current.status).toBe('ready');
    expect(hook.result.current.data).toBe('second');
  });

  it('reload reads again as a first visit', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValue('second');
    const { hook } = setup(load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    expect(hook.result.current.data).toBe('first');
    act(() => hook.result.current.reload());
    await waitFor(() => expect(hook.result.current.data).toBe('second'));
  });
});

describe('reads of one kind read together', () => {
  const setup = (keys: string[], load: (index: number) => Promise<string>) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
    const hook = renderHook(
      () =>
        useLoads(
          keys.map((key) => ['k', key]),
          load,
          page,
        ),
      { wrapper },
    );
    return { client, hook, page };
  };

  it('Is loading with no data until the first is read, then ready with each read held', async () => {
    let answer: (value: string) => void = () => {};
    const { hook } = setup(['a', 'b'], (index) =>
      index === 0 ? new Promise<string>((resolve) => (answer = resolve)) : Promise.resolve('b'),
    );
    await waitFor(() => expect(hook.result.current.settled).toBe(false));
    expect(hook.result.current.status).toBe('loading');
    expect(hook.result.current.data).toBeNull();
    await act(async () => {
      answer('a');
      await Promise.resolve();
    });
    await waitFor(() => expect(hook.result.current.settled).toBe(true));
    expect(hook.result.current.status).toBe('ready');
    expect(hook.result.current.data).toEqual(['a', 'b']);
  });

  it('With no read it stays loading', () => {
    const { hook } = setup([], () => Promise.resolve('x'));
    expect(hook.result.current.status).toBe('loading');
  });

  it('A read that fails with nothing held fails the whole', async () => {
    const { hook } = setup(['a', 'b'], (index) =>
      index === 0 ? Promise.resolve('a') : Promise.reject(new ApiError(503)),
    );
    await waitFor(() => expect(hook.result.current.status).toBe('failed'));
    expect(hook.result.current.checkFailed).toBe(false);
  });

  it('A read that fails again with its data held keeps it and says the check failed; a refusal fails the whole', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce('a')
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValue('a');
    const { client, hook, page } = setup(['a'], load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    await act(() => client.refetchQueries({ queryKey: ['k'] }));
    await waitFor(() => expect(hook.result.current.checkFailed).toBe(true));
    expect(hook.result.current.status).toBe('ready');
    expect(hook.result.current.data).toEqual(['a']);

    load.mockRejectedValue(new ApiError(403));
    await act(() => client.refetchQueries({ queryKey: ['k'] }));
    await waitFor(() => expect(hook.result.current.status).toBe('failed'));
    expect(page.onForbidden).toHaveBeenCalledOnce();
  });

  it('reload empties every read and reads them again', async () => {
    const load = vi.fn().mockResolvedValue('a');
    const { hook } = setup(['a', 'b'], load);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    act(() => hook.result.current.reload());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(4));
  });
});
