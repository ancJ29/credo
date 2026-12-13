import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { useRecordEdit } from './useRecordEdit';

type Doc = { version: string; name: string };
const one: Doc = { version: 'v1', name: 'A' };
const next: Doc = { version: 'v2', name: 'B' };

const setup = (doc: Doc | null = one, options?: { editing?: boolean; refusedOn400?: boolean }) => {
  const page = { onSignedOut: vi.fn(), onForbidden: vi.fn() };
  const hook = renderHook(
    ({ now }: { now: Doc | null }) => useRecordEdit<Doc>(page, now, options),
    { initialProps: { now: doc } },
  );
  return { page, hook };
};

describe('a record page’s edit', () => {
  it('starts reading, or already editing where it is asked to, and draws from the record as it stood', () => {
    expect(setup().hook.result.current.editing).toBe(false);
    const { hook } = setup(one, { editing: true });
    expect(hook.result.current.editing).toBe(true);
    expect(hook.result.current.drawn).toBe(one);
    // a newer record under the open form is not drawn from until the form starts afresh
    hook.rerender({ now: next });
    expect(hook.result.current.drawn).toBe(one);
  });

  it('has nothing drawn before the record is read', () => {
    const { hook } = setup(null);
    expect(hook.result.current.drawn).toBeNull();
    hook.rerender({ now: one });
    expect(hook.result.current.drawn).toBe(one);
  });

  it('starting or stopping the edit clears the outcome, keeps nothing open and draws the form afresh', async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'saved', doc: next }), {
        put: vi.fn(),
        sections: ['note'],
      });
    });
    const key = hook.result.current.formKey;
    expect(hook.result.current.keptOpen).toEqual(['note']);
    expect(hook.result.current.outcome).toBe('saved');
    act(() => hook.result.current.edit(true));
    expect(hook.result.current.editing).toBe(true);
    expect(hook.result.current.outcome).toBeNull();
    expect(hook.result.current.keptOpen).toEqual([]);
    expect(hook.result.current.formKey).toBe(key + 1);
  });

  it('a save done puts the record, keeps its sections open, ends the edit and says saved', async () => {
    const { hook } = setup(one, { editing: true });
    const put = vi.fn();
    const key = hook.result.current.formKey;
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'saved', doc: next }), {
        put,
        sections: ['contacts'],
      });
    });
    expect(put).toHaveBeenCalledWith(next, { kind: 'saved', doc: next });
    expect(hook.result.current.keptOpen).toEqual(['contacts']);
    expect(hook.result.current.editing).toBe(false);
    expect(hook.result.current.outcome).toBe('saved');
    expect(hook.result.current.formKey).toBe(key + 1);
    expect(hook.result.current.saving).toBe(false);
  });

  it('a save with no sections keeps none open', async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'saved', doc: next }), {
        put: vi.fn(),
      });
    });
    expect(hook.result.current.keptOpen).toEqual([]);
  });

  it('a conflict is its outcome, puts nothing and hands onConflict the newer record its refusal carried, where it carried one; with no onConflict it is only the outcome; that record is `theirs` while the refusal stands', async () => {
    const { hook } = setup(one, { editing: true });
    const put = vi.fn();
    const onConflict = vi.fn();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'conflict' }), {
        put,
        onConflict,
      });
    });
    expect(hook.result.current.outcome).toBe('conflict');
    expect(onConflict).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(hook.result.current.editing).toBe(true);
    expect(hook.result.current.theirs).toBeNull();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'conflict', current: next }), {
        put,
        onConflict,
      });
    });
    expect(onConflict).toHaveBeenCalledExactlyOnceWith(next);
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'conflict', current: next }), {
        put,
      });
    });
    expect(hook.result.current.outcome).toBe('conflict');
    expect(hook.result.current.theirs).toEqual(next);
    act(() => hook.result.current.clear());
    expect(hook.result.current.theirs).toBeNull();
  });

  it('a failure keeps what was typed, a 403 is forbidden and a 400 is refused where asked', async () => {
    const { hook } = setup(one, { editing: true, refusedOn400: true });
    const formKey = hook.result.current.formKey;
    const fails = (status: number) => () => Promise.reject(new ApiError(status));
    const put = vi.fn();
    await act(async () => {
      await hook.result.current.save(fails(500), { put });
    });
    expect(hook.result.current.outcome).toBe('failed');
    expect(hook.result.current.detail).toBeNull();
    await act(async () => {
      await hook.result.current.save(
        () => Promise.reject(new ApiError(500, false, null, 'marked')),
        { put },
      );
    });
    expect(hook.result.current.detail).toBe('marked');
    expect(hook.result.current.formKey).toBe(formKey);
    expect(hook.result.current.editing).toBe(true);
    await act(async () => {
      await hook.result.current.save(fails(403), { put });
    });
    expect(hook.result.current.outcome).toBe('forbidden');
    expect(hook.result.current.formKey).toBe(formKey);
    expect(hook.result.current.editing).toBe(true);
    await act(async () => {
      await hook.result.current.save(fails(400), { put });
    });
    expect(hook.result.current.outcome).toBe('refused');
    expect(hook.result.current.formKey).toBe(formKey);
    expect(hook.result.current.editing).toBe(true);
    expect(put).not.toHaveBeenCalled();
  });

  it('a change of the person’s own redraws the record without drawing the form afresh', () => {
    const { hook } = setup();
    const key = hook.result.current.formKey;
    act(() => hook.result.current.redraw((was) => ({ ...was, name: 'C' })));
    expect(hook.result.current.drawn).toEqual({ version: 'v1', name: 'C' });
    expect(hook.result.current.formKey).toBe(key);
  });

  it('a restart draws afresh with the kept sections and, where given, the edit on or off', () => {
    const { hook } = setup(one, { editing: true });
    const key = hook.result.current.formKey;
    act(() => hook.result.current.restart({ kept: ['own'], editing: false }));
    expect(hook.result.current.formKey).toBe(key + 1);
    expect(hook.result.current.keptOpen).toEqual(['own']);
    expect(hook.result.current.editing).toBe(false);
    act(() => hook.result.current.restart());
    expect(hook.result.current.keptOpen).toEqual([]);
    expect(hook.result.current.editing).toBe(false);
  });

  it('closing what is kept open leaves the form as it is', async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'saved', doc: next }), {
        put: vi.fn(),
        sections: ['note'],
      });
    });
    const key = hook.result.current.formKey;
    act(() => hook.result.current.closeKept());
    expect(hook.result.current.keptOpen).toEqual([]);
    expect(hook.result.current.formKey).toBe(key);
  });

  it('a reload clears the outcome, then checks, then draws afresh', async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'conflict' }), {
        put: vi.fn(),
      });
    });
    const key = hook.result.current.formKey;
    let release: () => void = () => {};
    const check = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = hook.result.current.reload(check);
    });
    expect(hook.result.current.outcome).toBeNull();
    expect(hook.result.current.formKey).toBe(key);
    await act(async () => {
      release();
      await done;
    });
    expect(check).toHaveBeenCalledOnce();
    expect(hook.result.current.formKey).toBe(key + 1);
  });

  it('clear says nothing of the last save', async () => {
    const { hook } = setup();
    await act(async () => {
      await hook.result.current.save(() => Promise.resolve({ kind: 'saved', doc: next }), {
        put: vi.fn(),
      });
    });
    act(() => hook.result.current.clear());
    expect(hook.result.current.outcome).toBeNull();
  });
});
