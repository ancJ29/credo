import type { EmployeeDoc, StaffCopy } from '@credo/shared';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import type { PageProps } from './page';
import { makeQueryClient } from './queries';
import {
  clearStaffCopies,
  dropStaffCopy,
  CHECK_EVERY_MS,
  type KeyValue,
  persistStaffCopy,
  putStaffDoc,
  STAFF_KEY,
  type StaffData,
  staffPersister,
  TAB_CHECK_MS,
  useStaffCopy,
} from './staffCopy';

const SETUP = { departments: [], positions: [], extra: {} };
const doc = (n: number, over: object = {}): EmployeeDoc => ({
  employee: {
    id: `7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d3${n}`,
    code: `EMP-${n}`,
    name: `Person ${n}`,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
    ...over,
  },
  version: `e${n}`,
  signIn: { name: `EMP-${n}`, ready: true },
});
const VERSION = 'a'.repeat(64);
const whole = (version: string, ...people: EmployeeDoc[]): StaffCopy => ({
  changed: true,
  version,
  data: { setup: SETUP, people },
});
const same = (version: string): StaffCopy => ({ changed: false, version });

/** A map as the browser's store: what the persister writes, as text. */
function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

function setup(answers: (version: string) => Promise<StaffCopy>) {
  const client = makeQueryClient();
  const staffCopy = vi.fn(answers);
  const page = {
    api: { staffCopy },
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
  } as unknown as PageProps;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const open = () => renderHook(() => useStaffCopy(page), { wrapper });
  return { client, staffCopy, page, open };
}

const held = (client: ReturnType<typeof makeQueryClient>) =>
  client.getQueryData<StaffData>(STAFF_KEY);

afterEach(() => {
  vi.useRealTimers();
});

describe('the staff copy as one load', () => {
  it('A first visit sends no version and draws the setup and the people with the version they came at', async () => {
    const { open, staffCopy } = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    const { result } = open();
    expect(result.current).toMatchObject({ status: 'loading', data: null, checkedAt: null });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(staffCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(result.current.data).toEqual({ version: VERSION, setup: SETUP, people: [doc(1)] });
    expect(result.current.checkFailed).toBe(false);
  });

  it('A check sends the version held, keeps the data on "no change" and renews the time of the check', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const next = vi.fn((version: string) =>
      Promise.resolve(version === '' ? whole(VERSION, doc(1)) : same(VERSION)),
    );
    const { open, client } = setup(next);
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const first = result.current;
    vi.setSystemTime(Date.now() + 5 * 60_000);

    act(() => result.current.refresh());
    await waitFor(() => expect(next).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(result.current.checkedAt).toBeGreaterThan(first.checkedAt as number),
    );

    expect(next).toHaveBeenLastCalledWith(VERSION);
    expect(result.current.data).toBe(first.data);
    expect(held(client)).toBe(first.data);
  });

  it('A page that opens within a minute of the last check draws the copy and asks nothing; one older asks', async () => {
    const { open, client, staffCopy } = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    open().unmount();
    await waitFor(() => expect(held(client)).toBeDefined());
    staffCopy.mockClear();

    open().unmount();
    expect(staffCopy).not.toHaveBeenCalled();

    client.setQueryData(STAFF_KEY, held(client), {
      updatedAt: Date.now() - CHECK_EVERY_MS - 1000,
    });
    open();
    await waitFor(() => expect(staffCopy).toHaveBeenCalledOnce());
  });

  it('A tab shown again checks only when the last check is ten minutes old or more', async () => {
    const { open, client, staffCopy } = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    staffCopy.mockClear();
    const shown = async () => {
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));
      await new Promise((resolve) => setTimeout(resolve, 20));
    };

    client.setQueryData(STAFF_KEY, held(client), {
      updatedAt: Date.now() - TAB_CHECK_MS + 60_000,
    });
    await shown();
    expect(staffCopy).not.toHaveBeenCalled();

    client.setQueryData(STAFF_KEY, held(client), { updatedAt: Date.now() - TAB_CHECK_MS });
    await shown();
    await waitFor(() => expect(staffCopy).toHaveBeenCalledOnce());
  });

  it('A failed check keeps the copy and says so; a 401 signs out; a 403 drops the copy and asks who the person is', async () => {
    let next: () => Promise<StaffCopy> = () => Promise.resolve(whole(VERSION, doc(1)));
    const { open, page } = setup(() => next());
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));

    next = () => Promise.reject(new ApiError(503));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(result.current.status).toBe('ready');
    expect(result.current.data?.people).toHaveLength(1);

    next = () => Promise.reject(new ApiError(401));
    act(() => result.current.refresh());
    await waitFor(() => expect(page.onSignedOut).toHaveBeenCalledOnce());

    next = () => Promise.reject(new ApiError(403));
    act(() => result.current.refresh());
    await waitFor(() => expect(page.onForbidden).toHaveBeenCalledOnce());
    await waitFor(() => expect(result.current).toMatchObject({ status: 'failed', data: null }));
  });

  it('A first read that fails is failed, and reload reads it again from nothing', async () => {
    let next: () => Promise<StaffCopy> = () => Promise.reject(new ApiError(503));
    const { open } = setup(() => next());
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.checkFailed).toBe(false);

    next = () => Promise.resolve(whole(VERSION, doc(1)));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});

describe('a write the page made, put into the copy', () => {
  it('Puts the doc in code order, replacing the person or adding them, keeping the version and the time of the check', async () => {
    const { open, client } = setup(() => Promise.resolve(whole(VERSION, doc(1), doc(3))));
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const checked = result.current.checkedAt;

    act(() => putStaffDoc(client, doc(2)));
    act(() => putStaffDoc(client, { ...doc(3), version: 'e4' }));

    expect(held(client)?.people.map((one) => [one.employee.code, one.version])).toEqual([
      ['EMP-1', 'e1'],
      ['EMP-2', 'e2'],
      ['EMP-3', 'e4'],
    ]);
    expect(held(client)?.version).toBe(VERSION);
    expect(client.getQueryState(STAFF_KEY)?.dataUpdatedAt).toBe(checked);
  });

  it('Has nowhere to put a doc when no copy is held', () => {
    const { client } = setup(() => Promise.resolve(whole(VERSION)));
    putStaffDoc(client, doc(1));
    expect(held(client)).toBeUndefined();
  });

  it('A check that began before the write does not undo it, and leaves the version blank so the next check brings everything', async () => {
    let finish: (copy: StaffCopy) => void = () => undefined;
    let first = true;
    const { open, client, staffCopy } = setup(() => {
      if (first) {
        first = false;
        return Promise.resolve(whole(VERSION, doc(1)));
      }
      return new Promise((resolve) => (finish = resolve));
    });
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.refresh());
    await waitFor(() => expect(staffCopy).toHaveBeenCalledTimes(2));
    act(() => putStaffDoc(client, doc(2)));
    await act(() => {
      finish(whole('b'.repeat(64), doc(1)));
      return Promise.resolve();
    });

    await waitFor(() => expect(held(client)?.version).toBe(''));
    expect(held(client)?.people.map((one) => one.employee.code)).toEqual(['EMP-1', 'EMP-2']);

    act(() => result.current.refresh());
    await waitFor(() => expect(staffCopy).toHaveBeenCalledTimes(3));
    expect(staffCopy).toHaveBeenLastCalledWith('');
  });
});

describe('the copy kept in the browser', () => {
  const persistent = (kv: KeyValue, handle = 'handle.secret') => {
    const made = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    persistStaffCopy(made.client, staffPersister(kv, 'acme', handle));
    return made;
  };

  it('Keeps the staff query under the company, a short hash of the session and staff, never the handle, and draws it again without a read', async () => {
    const kv = memory();
    const first = persistent(kv);
    const { result } = first.open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(kv.held.size).toBe(1));
    const [key, stored] = [...kv.held.entries()][0];
    expect(key).toMatch(/^staff\/acme\/[0-9a-f]{16}\/staff$/);
    expect(key + stored).not.toContain('secret');

    // a new visit of the browser: a new client over the same store
    const again = persistent(kv);
    const restored = again.open();
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    expect(restored.result.current.data?.people).toHaveLength(1);
    expect(again.staffCopy).not.toHaveBeenCalled();
  });

  it('A restored copy older than a minute is checked beside the drawing of it', async () => {
    const kv = memory();
    const first = persistent(kv);
    first.open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    const [key, stored] = [...kv.held.entries()][0];
    const old = JSON.parse(stored) as { state: { dataUpdatedAt: number } };
    old.state.dataUpdatedAt = Date.now() - 2 * CHECK_EVERY_MS;
    kv.held.set(key, JSON.stringify(old));

    const again = persistent(kv);
    const restored = again.open();
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    await waitFor(() => expect(again.staffCopy).toHaveBeenCalledOnce());
    expect(again.staffCopy).toHaveBeenCalledWith(VERSION);
  });

  it('Counts a copy of another format, with data the schema refuses or with no version as no copy', async () => {
    const kv = memory();
    const first = persistent(kv);
    first.open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    const [key, stored] = [...kv.held.entries()][0];
    const parsed = JSON.parse(stored) as {
      buster: string;
      state: { data: Record<string, unknown> };
    };
    const variants = [
      { ...parsed, buster: '0' },
      { ...parsed, state: { ...parsed.state, data: { ...parsed.state.data, people: [{}] } } },
      { ...parsed, state: { ...parsed.state, data: { ...parsed.state.data, version: 7 } } },
    ];
    for (const variant of variants) {
      kv.held.set(key, JSON.stringify(variant));
      const again = persistent(kv);
      again.open();
      await waitFor(() => expect(again.staffCopy).toHaveBeenCalledWith(''));
    }
  });

  it('A write the page made is kept too, and every copy goes at sign-out or sign-in', async () => {
    const kv = memory();
    const { open, client } = persistent(kv);
    await kv.set('other/key', 'stays');
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(kv.held.size).toBe(2));

    act(() => putStaffDoc(client, doc(2)));
    await waitFor(() => expect([...kv.held.values()].join()).toContain('EMP-2'));

    await clearStaffCopies(kv);
    await clearStaffCopies(undefined);
    expect([...kv.held.keys()]).toEqual(['other/key']);
  });

  it('A copy emptied by a write elsewhere is gone from memory and from the browser, with or without one kept', async () => {
    const kv = memory();
    const { open, client } = persistent(kv);
    const { result, unmount } = open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    // the page that wrote is not the list: no list is open to read it again
    unmount();

    await act(() => dropStaffCopy(client));

    expect(kv.held.size).toBe(0);
    expect(held(client)).toBeUndefined();

    const plain = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    plain.client.setQueryData(STAFF_KEY, { version: VERSION, setup: SETUP, people: [] });
    await dropStaffCopy(plain.client);
    expect(held(plain.client)).toBeUndefined();
  });

  it('A 403 drops the stored copy as well', async () => {
    const kv = memory();
    const { open, staffCopy } = persistent(kv);
    const { result } = open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    staffCopy.mockImplementation(() => Promise.reject(new ApiError(403)));

    act(() => result.current.refresh());

    await waitFor(() => expect(kv.held.size).toBe(0));
  });
});
