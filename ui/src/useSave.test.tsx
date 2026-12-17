import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { PasskeyNotGiven } from './passkeys';
import { useSave } from './useSave';

const setup = (options?: { refusedOn400?: boolean; refusedOn409?: boolean }) => {
  const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
  const hook = renderHook(() => useSave<{ n: number }>(page, options));
  return { page, hook };
};

describe('a save is one state', () => {
  it('is busy through the call and hands the done answer back', async () => {
    const { hook } = setup();
    let release: (value: { kind: 'done' }) => void = () => {};
    const pending = new Promise<{ kind: 'done' }>((resolve) => (release = resolve));
    let answer: Promise<unknown> = Promise.resolve();
    act(() => {
      answer = hook.result.current.run(() => pending);
    });
    expect(hook.result.current.busy).toBe(true);
    expect(hook.result.current.outcome).toBeNull();
    await act(async () => {
      release({ kind: 'done' });
      expect(await answer).toEqual({ kind: 'done' });
    });
    expect(hook.result.current.busy).toBe(false);
    expect(hook.result.current.outcome).toBeNull();
  });

  it('a conflict carries what is current, or nothing where the write does not know it', async () => {
    const { hook } = setup();
    await act(async () => {
      expect(
        await hook.result.current.run(() =>
          Promise.resolve({ kind: 'conflict', current: { n: 2 } }),
        ),
      ).toBeNull();
    });
    expect(hook.result.current.outcome).toEqual({ kind: 'conflict', current: { n: 2 } });
    await act(async () => {
      await hook.result.current.run(() => Promise.resolve({ kind: 'conflict' }));
    });
    expect(hook.result.current.outcome).toEqual({ kind: 'conflict', current: null });
    act(() => hook.result.current.clear());
    expect(hook.result.current.outcome).toBeNull();
  });

  it('a 401 signs out, a 403 is forbidden, a 400 is refused only where asked, any other throw failed', async () => {
    const { hook, page } = setup();
    const fail = async (status: number | null) => {
      await act(async () => {
        expect(
          await hook.result.current.run(() => Promise.reject(new ApiError(status))),
        ).toBeNull();
      });
      return hook.result.current.outcome;
    };
    expect(await fail(401)).toEqual({ kind: 'failed', detail: null });
    expect(page.onSignedOut).toHaveBeenCalledOnce();
    expect(await fail(403)).toEqual({ kind: 'forbidden' });
    expect(page.onForbidden).toHaveBeenCalledOnce();
    expect(await fail(400)).toEqual({ kind: 'failed', detail: null });
    expect(await fail(500)).toEqual({ kind: 'failed', detail: null });
    expect(hook.result.current.busy).toBe(false);

    const asked = setup({ refusedOn400: true });
    await act(async () => {
      await asked.hook.result.current.run(() => Promise.reject(new ApiError(400)));
    });
    expect(asked.hook.result.current.outcome).toEqual({ kind: 'refused' });
    await act(async () => {
      await asked.hook.result.current.run(() => Promise.reject(new Error('x')));
    });
    expect(asked.hook.result.current.outcome).toEqual({ kind: 'failed', detail: null });
    // what the BFF marked on its refusal travels with the failure, for a page that says more than "failed"
    await act(async () => {
      await asked.hook.result.current.run(() =>
        Promise.reject(new ApiError(500, false, null, 'marked')),
      );
    });
    expect(asked.hook.result.current.outcome).toEqual({ kind: 'failed', detail: 'marked' });
  });

  it('a 409 is refused only where the screen asks, as the route refusing before it changed anything', async () => {
    const plain = setup();
    await act(async () => {
      await plain.hook.result.current.run(() => Promise.reject(new ApiError(409)));
    });
    expect(plain.hook.result.current.outcome).toEqual({ kind: 'failed', detail: null });
    const asked = setup({ refusedOn409: true });
    await act(async () => {
      await asked.hook.result.current.run(() => Promise.reject(new ApiError(409)));
    });
    expect(asked.hook.result.current.outcome).toEqual({ kind: 'refused' });
  });

  it('a failure says why where it is a passkey not given or a record gone, and keeps what the BFF marked', async () => {
    const { hook } = setup();
    const why = async (error: Error) => {
      await act(async () => {
        await hook.result.current.run(() => Promise.reject(error));
      });
      return hook.result.current.outcome;
    };
    expect(await why(new PasskeyNotGiven())).toEqual({ kind: 'failed', why: 'notGiven' });
    expect(await why(new ApiError(404))).toEqual({ kind: 'failed', detail: null, why: 'gone' });
    expect(await why(new ApiError(404, false, null, 'customer'))).toEqual({
      kind: 'failed',
      detail: 'customer',
      why: 'gone',
    });
    expect(await why(new ApiError(500))).toEqual({ kind: 'failed', detail: null });
  });

  it('a conflict hands its newer record to the page, and nothing else does', async () => {
    const { hook } = setup();
    const met = vi.fn();
    await act(async () => {
      await hook.result.current.run(() => Promise.resolve({ kind: 'done' }), met);
      await hook.result.current.run(() => Promise.reject(new ApiError(500)), met);
    });
    expect(met).not.toHaveBeenCalled();
    await act(async () => {
      await hook.result.current.run(
        () => Promise.resolve({ kind: 'conflict', current: { n: 2 } }),
        met,
      );
      await hook.result.current.run(() => Promise.resolve({ kind: 'conflict' }), met);
    });
    expect(met.mock.calls).toEqual([[{ n: 2 }], [null]]);
  });
});
