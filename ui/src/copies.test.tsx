import {
  addDays,
  type CopiesReply,
  CUSTOMER_KIND,
  type CustomerDoc,
  dayCopy,
  type DeliveriesCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  type EmployeeDoc,
  HELD_COPIES_MAX,
  type HeldCopies,
  type ProductDoc,
  type SchemaForm,
  type StaffCopy,
  type UserView,
  stamped,
} from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_RECONCILIATIONS, demoId } from '@credo/shared/demo';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { online } from '../tests/network';
import { turns } from '../tests/turn';
import { type Api, ApiError } from './api';
import type { PageProps } from './page';
import { makeQueryClient } from './queries';
import {
  clearCopies,
  dropCopy,
  endCopies,
  CHECK_EVERY_MS,
  type KeyValue,
  ordersHeld,
  persistCopies,
  RENEW_AFTER_MS,
  dropDoc,
  putDoc,
  putPerson,
  scrambledStore,
  COPIES,
  type CopyData,
  copyPersisters,
  DAYS_KEPT,
  useCopies,
  useCopiesAsk,
  useCopy,
  usePersonalKept,
  useSought,
} from './copies';

const SETUP = { departments: [], positions: [], extra: {} };
const doc = (n: number, over: object = {}): EmployeeDoc => ({
  employee: {
    id: demoId(n),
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
const TODAY = '2026-12-14';
const whole = (version: string, ...people: EmployeeDoc[]): StaffCopy => ({
  changed: true,
  version,
  data: { setup: SETUP, people },
});
const same = (version: string): StaffCopy => ({ changed: false, version });
const USER = { name: 'Mai', root: true, permissions: {} };
/** What the ask answers: the copies that moved, and who the person is. */
const told = (moved: CopiesReply['moved'] = {}) => ({ moved, user: USER });

/** A promise the test ends by hand. */
function deferred<T>() {
  return Promise.withResolvers<T>();
}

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
    today: () => TODAY,
  } as unknown as PageProps;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const open = () => renderHook(() => useCopy('staff', page), { wrapper });
  return { client, staffCopy, page, open };
}

const held = (client: ReturnType<typeof makeQueryClient>) =>
  client.getQueryData<CopyData['staff']>(COPIES.staff.key);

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

    client.setQueryData(COPIES.staff.key, held(client), {
      updatedAt: Date.now() - CHECK_EVERY_MS - 1000,
    });
    open();
    await waitFor(() => expect(staffCopy).toHaveBeenCalledOnce());
  });

  it('A failed check keeps the copy and says so; a 401 signs out; a 403 asks who the person is, the copy kept, since a right taken away is what is drawn and not what is held', async () => {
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
    expect(result.current).toMatchObject({ status: 'ready', checkFailed: true });
    expect(result.current.data?.people).toHaveLength(1);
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

describe('the orders held', () => {
  it('are none for a day still being read', async () => {
    const client = makeQueryClient();
    void client.prefetchQuery({
      queryKey: [...COPIES.orders.key, TODAY],
      queryFn: () => new Promise<never>(() => {}),
    });
    expect(ordersHeld(client)).toEqual([]);
    await client.cancelQueries();
  });
});

describe('a write the page made, put into the copy', () => {
  it('A person’s change moves the list’s part of the version alone, where the copy holds the list the write found; held at any other, the version goes blank', async () => {
    const [before, after, rest] = [demoId(81), demoId(82), `${demoId(83)}....dev`];
    const { open, client } = setup(() => Promise.resolve(whole(`${before}.${rest}`, doc(1))));
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => putPerson(client, { ...doc(1, { name: 'A' }), copy: { before, after } }));
    expect(held(client)).toMatchObject({
      version: `${after}.${rest}`,
      people: [{ employee: { name: 'A' }, version: 'e1', signIn: { ready: true } }],
    });
    expect(held(client)?.people[0]).not.toHaveProperty('copy');

    act(() => putPerson(client, { ...doc(1), copy: { before, after: demoId(84) } }));
    expect(held(client)?.version).toBe('');
  });

  it('Puts the doc in code order, replacing the person or adding them, keeping the time of the check; its answer says no version, so the copy’s is blank and the next check brings everything', async () => {
    const { open, client } = setup(() => Promise.resolve(whole(VERSION, doc(1), doc(3))));
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const checked = result.current.checkedAt;

    act(() => putDoc(client, 'staff', doc(2)));
    act(() => putDoc(client, 'staff', { ...doc(3), version: 'e4' }));

    expect(held(client)?.people.map((one) => [one.employee.code, one.version])).toEqual([
      ['EMP-1', 'e1'],
      ['EMP-2', 'e2'],
      ['EMP-3', 'e4'],
    ]);
    expect(held(client)?.version).toBe('');
    expect(client.getQueryState(COPIES.staff.key)?.dataUpdatedAt).toBe(checked);
  });

  it('Drops a person the page deleted, the same way, and has nothing to drop from when no copy is held', async () => {
    const { open, client } = setup(() => Promise.resolve(whole(VERSION, doc(1), doc(2))));
    dropDoc(client, 'staff', doc(1).employee.id);
    expect(held(client)).toBeUndefined();
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const checked = result.current.checkedAt;

    act(() => dropDoc(client, 'staff', doc(1).employee.id));

    expect(held(client)?.people.map((one) => one.employee.code)).toEqual(['EMP-2']);
    expect(held(client)?.version).toBe('');
    expect(client.getQueryState(COPIES.staff.key)?.dataUpdatedAt).toBe(checked);
  });

  it('Has nowhere to put a doc when no copy is held', () => {
    const { client } = setup(() => Promise.resolve(whole(VERSION)));
    putDoc(client, 'staff', doc(1));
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
    act(() => putDoc(client, 'staff', doc(2)));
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

describe('a write the page made while the first read was still out', () => {
  it('Leaves the copy for the read to fill, with the version blank so the next check brings everything; the app is never left with no list', async () => {
    let finish: (copy: StaffCopy) => void = () => undefined;
    const { open, client, staffCopy } = setup(() => new Promise((resolve) => (finish = resolve)));
    const { result } = open();
    await waitFor(() => expect(staffCopy).toHaveBeenCalledOnce());

    act(() => putDoc(client, 'staff', doc(2)));
    expect(held(client)).toBeUndefined();
    await act(() => {
      finish(whole(VERSION, doc(1)));
      return Promise.resolve();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(held(client)?.people.map((one) => one.employee.code)).toEqual(['EMP-1']);
    expect(held(client)?.version).toBe('');
  });

  it('The same for a list: a customer saved while the customers’ first read is out leaves the list read, not a copy with no list', async () => {
    const client = makeQueryClient();
    let finish: (copy: Awaited<ReturnType<Api['customersCopy']>>) => void = () => undefined;
    const customersCopy = vi.fn(
      () => new Promise<Awaited<ReturnType<Api['customersCopy']>>>((resolve) => (finish = resolve)),
    );
    const page = {
      api: { customersCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useCopy('customers', page), { wrapper });
    await waitFor(() => expect(customersCopy).toHaveBeenCalledOnce());
    const one = { v: 'c1', record: { id: demoId(1), code: 'KH-1', name: 'A', extra: {} } };

    act(() => putDoc(client, 'customers', one));
    await act(() => {
      finish({ changed: true, version: VERSION, data: { records: [one] } });
      return Promise.resolve();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toEqual({ version: '', records: [one] });
  });

  it('A customer saved while the staff copy is being checked leaves the staff version alone', async () => {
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

    act(() =>
      putDoc(client, 'customers', {
        v: 'c1',
        record: { id: demoId(1), code: 'KH-1', name: 'A', extra: {} },
      }),
    );
    await act(() => {
      finish(whole('b'.repeat(64), doc(1), doc(2)));
      return Promise.resolve();
    });

    await waitFor(() => expect(held(client)?.version).toBe('b'.repeat(64)));
    expect(held(client)?.people).toHaveLength(2);
  });
});

describe('a sign-out while a check is out', () => {
  const during = async () => {
    const kv = memory();
    let finish: (copy: StaffCopy) => void = () => undefined;
    const made = setup(() => new Promise((resolve) => (finish = resolve)));
    persistCopies(made.client, copyPersisters(kv, 'acme', 'handle.secret'));
    made.open();
    await waitFor(() => expect(made.staffCopy).toHaveBeenCalledOnce());
    return { ...made, kv, answer: () => finish(whole(VERSION, doc(1))) };
  };
  const later = () => turns(5);

  it('Leaves nothing in the browser when the copies were ended and cleared and the check then comes back', async () => {
    const { client, kv, answer } = await during();

    endCopies(client);
    await clearCopies(kv);
    answer();
    await later();

    expect(kv.held.size).toBe(0);
  });

  it('Keeps nothing from a session replaced by another’s persisters', async () => {
    const { client, kv, answer } = await during();

    persistCopies(client, copyPersisters(kv, 'acme', 'other.handle'));
    answer();
    await later();

    expect(kv.held.size).toBe(0);
  });
});

describe('the copy kept in the browser', () => {
  const persistent = (kv: KeyValue, handle = 'handle.secret') => {
    const made = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    persistCopies(made.client, copyPersisters(kv, 'acme', handle));
    return made;
  };

  it('Keeps the staff query under the company, a short hash of the session and staff, never the handle, and draws it again without a read', async () => {
    const kv = memory();
    const first = persistent(kv);
    const { result } = first.open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(kv.held.size).toBe(1));
    const [key, stored] = [...kv.held.entries()][0];
    expect(key).toMatch(/^copy\/acme\/[0-9a-f]{16}\/staff$/);
    expect(key + stored).not.toContain('secret');

    // a new visit of the browser: a new client over the same store
    const again = persistent(kv);
    const restored = again.open();
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    expect(restored.result.current.data?.people).toHaveLength(1);
    expect(again.staffCopy).not.toHaveBeenCalled();
  });

  it('A copy two days old is drawn at once with its age, and checked beside it: it is kept until replaced', async () => {
    const kv = memory();
    const first = persistent(kv);
    first.open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    const [key, stored] = [...kv.held.entries()][0];
    const old = JSON.parse(stored) as { state: { dataUpdatedAt: number } };
    old.state.dataUpdatedAt = Date.now() - 2 * 24 * 3_600_000;
    kv.held.set(key, JSON.stringify(old));

    const again = persistent(kv);
    const restored = again.open();
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));

    expect(restored.result.current.data?.people).toHaveLength(1);
    // the check beside it sends the version the old copy held, where a dropped copy sends none
    await waitFor(() => expect(again.staffCopy).toHaveBeenCalledExactlyOnceWith(VERSION));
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
      { ...parsed, buster: '1' },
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

    act(() => putDoc(client, 'staff', doc(2)));
    await waitFor(() => expect([...kv.held.values()].join()).toContain('EMP-2'));

    await clearCopies(kv);
    await clearCopies(undefined);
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

    await act(() => dropCopy(client, 'staff'));

    expect(kv.held.size).toBe(0);
    expect(held(client)).toBeUndefined();

    const plain = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    plain.client.setQueryData(COPIES.staff.key, { version: VERSION, setup: SETUP, people: [] });
    await dropCopy(plain.client, 'staff');
    expect(held(plain.client)).toBeUndefined();
  });
});

describe('the customers’ and the products’ copies are the staff copy’s own piece, one for each kind', () => {
  const customer = (n: number, over: object = {}): CustomerDoc => ({
    v: `c${n}`,
    record: { id: demoId(n), code: `KH-${n}`, name: `Customer ${n}`, extra: {}, ...over },
  });
  const product = (n: number): ProductDoc => ({
    v: `p${n}`,
    record: {
      id: demoId(100 + n),
      code: `SP-${n}`,
      name: `Product ${n}`,
      unit: 'bao',
      price: 1000,
      stocked: true,
      extra: {},
    },
  });
  const lists = () => {
    const client = makeQueryClient();
    const customersCopy = vi.fn(
      (version: string): Promise<Awaited<ReturnType<Api['customersCopy']>>> =>
        Promise.resolve(
          version === VERSION
            ? { changed: false, version }
            : {
                changed: true,
                version: VERSION,
                data: { numbering: { 'KH-': 2 }, records: [customer(2), customer(1)] },
              },
        ),
    );
    const productsCopy = vi.fn((): Promise<Awaited<ReturnType<Api['productsCopy']>>> =>
      Promise.resolve({ changed: true, version: VERSION, data: { records: [product(1)] } }),
    );
    const page = {
      api: { customersCopy, productsCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, customersCopy, productsCopy, page, wrapper };
  };

  const customersOf = (client: ReturnType<typeof makeQueryClient>) =>
    client.getQueryData<CopyData['customers']>(COPIES.customers.key);

  it('Reads each kind under its own key and holds it in code order, as no list is stored; a doc a write answered takes its place in it', async () => {
    const { client, page, wrapper, customersCopy } = lists();
    const { result } = renderHook(() => useCopy('customers', page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(customersCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(customersOf(client)).toEqual({
      version: VERSION,
      numbering: { 'KH-': 2 },
      records: [customer(1), customer(2)],
    });
    act(() => putDoc(client, 'customers', customer(3)));
    act(() => putDoc(client, 'customers', { ...customer(2), v: 'c9' }));
    expect(customersOf(client)?.records.map((one) => [one.record.code, one.v])).toEqual([
      ['KH-1', 'c1'],
      ['KH-2', 'c9'],
      ['KH-3', 'c3'],
    ]);
    // a copy not held has nothing to put a doc in
    act(() => putDoc(client, 'products', product(1)));
    expect(client.getQueryData(COPIES.products.key)).toBeUndefined();
  });

  it('Reads the lists’ own fields as a copy that is no list: held as the answer gave it, under its own key, with no record to put in order', async () => {
    const { client, page, wrapper } = lists();
    const data = { customers: [], products: [] };
    const listFieldsCopy = vi.fn((): Promise<Awaited<ReturnType<Api['listFieldsCopy']>>> =>
      Promise.resolve({ changed: true, version: VERSION, data }),
    );
    Object.assign(page.api, { listFieldsCopy });

    const { result } = renderHook(() => useCopy('list-fields', page), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(listFieldsCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(client.getQueryData(COPIES['list-fields'].key)).toEqual({ version: VERSION, ...data });
  });

  it('Reads the figures as a list of its own: held as the answer gave it, under its key, each record in the order of its id', async () => {
    const { client, page, wrapper } = lists();
    const doc = (id: string) => ({
      v: `v${id}`,
      record: { id, hand: 2_500, held: 0 },
    });
    const data = { records: [doc('b'), doc('a')] };
    const stockCopy = vi.fn((): Promise<Awaited<ReturnType<Api['stockCopy']>>> =>
      Promise.resolve({ changed: true, version: VERSION, data }),
    );
    Object.assign(page.api, { stockCopy });

    const { result } = renderHook(() => useCopy('stock', page), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(stockCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(client.getQueryData(COPIES.stock.key)).toEqual({
      version: VERSION,
      records: [doc('a'), doc('b')],
    });
    expect(COPIES.stock.recordOf(doc('a'))).toEqual(doc('a').record);
  });

  it('A write that found the list at the version held leaves the copy at the one it made, so the next check brings nothing; one that found another leaves it blank, so it brings everything', async () => {
    const { client, page, wrapper, customersCopy } = lists();
    const { result } = renderHook(() => useCopy('customers', page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => putDoc(client, 'customers', customer(3), { before: VERSION, after: 'v2' }));
    expect(customersOf(client)?.version).toBe('v2');
    act(() => dropDoc(client, 'customers', demoId(3), { before: 'v2', after: 'v3' }));
    expect(customersOf(client)?.version).toBe('v3');
    expect(customersOf(client)?.records).toEqual([customer(1), customer(2)]);

    // someone else wrote between: the copy lacks it
    act(() => putDoc(client, 'customers', customer(4), { before: 'v7', after: 'v8' }));
    expect(customersOf(client)?.version).toBe('');
    act(() => result.current.refresh());
    await waitFor(() => expect(customersCopy).toHaveBeenLastCalledWith(''));
  });

  it('A page with no age line checks at every open, whatever the age of the copy', async () => {
    const { client, page, wrapper, productsCopy } = lists();
    client.setQueryData(
      COPIES.products.key,
      { version: VERSION, records: [product(1)] },
      { updatedAt: Date.now() },
    );
    const quiet = renderHook(() => useCopy('products', page), { wrapper });
    await waitFor(() => expect(quiet.result.current.status).toBe('ready'));
    expect(productsCopy).not.toHaveBeenCalled();
    quiet.unmount();

    renderHook(() => useCopy('products', page, { every: true }), { wrapper });
    await waitFor(() => expect(productsCopy).toHaveBeenCalledOnce());
  });

  it('Keeps each kind in a place of its own, restores it without a read, and a copy dropped leaves the other kind', async () => {
    const kv = memory();
    const first = lists();
    persistCopies(first.client, copyPersisters(kv, 'acme', 'handle.secret'));
    const customers = renderHook(() => useCopy('customers', first.page), {
      wrapper: first.wrapper,
    });
    const products = renderHook(() => useCopy('products', first.page), { wrapper: first.wrapper });
    await waitFor(() => expect(customers.result.current.status).toBe('ready'));
    await waitFor(() => expect(products.result.current.status).toBe('ready'));
    await waitFor(() => expect(kv.held.size).toBe(2));
    expect([...kv.held.keys()].map((key) => key.split('/').at(-1)).sort()).toEqual([
      'customers',
      'products',
    ]);

    const again = lists();
    persistCopies(again.client, copyPersisters(kv, 'acme', 'handle.secret'));
    const restored = renderHook(() => useCopy('customers', again.page), {
      wrapper: again.wrapper,
    });
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    expect(restored.result.current.data?.records).toHaveLength(2);

    // the page that wrote is not the list: no list is open to read it again
    products.unmount();
    await act(() => dropCopy(first.client, 'products'));
    expect(first.client.getQueryData(COPIES.products.key)).toBeUndefined();
    expect(first.client.getQueryData(COPIES.customers.key)).toBeDefined();
    expect([...kv.held.keys()].map((key) => key.split('/').at(-1))).toEqual(['customers']);
  });
});

describe('the app’s one ask each minute, for every copy it holds', () => {
  const [A, B] = ['a'.repeat(64), 'b'.repeat(64)];
  const customer: CustomerDoc = {
    v: 'c1',
    record: stamped(CUSTOMER_KIND, {
      id: demoId(1),
      code: 'KH-1',
      name: 'Customer 1',
      extra: {},
    }),
  };
  /** The page in or out of view, as the browser says it. */
  const inView = (visible: boolean) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (visible ? 'visible' : 'hidden'),
    });
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
  };
  /** So long passes, and a moment more for what it started to be drawn. */
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
  const MINUTE = CHECK_EVERY_MS;

  /** The app with the staff's and the customers' pages drawn, each copy held at the version A. */
  async function app() {
    vi.useFakeTimers();
    const client = makeQueryClient();
    const checkCopies = vi.fn((_held: HeldCopies) => Promise.resolve(told()));
    const staffCopy = vi.fn((_version: string) => Promise.resolve(whole(A, doc(1))));
    const customersCopy = vi.fn(
      (_version: string): Promise<Awaited<ReturnType<Api['customersCopy']>>> =>
        Promise.resolve({ changed: true, version: A, data: { records: [customer] } }),
    );
    const page = {
      api: { checkCopies, staffCopy, customersCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
      today: () => TODAY,
    } as unknown as PageProps;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const onUser = vi.fn();
    renderHook(() => useCopiesAsk(page, onUser), { wrapper });
    await pass(0);
    expect(checkCopies).not.toHaveBeenCalled();
    const { result } = renderHook(
      () => ({ staff: useCopy('staff', page), customers: useCopy('customers', page) }),
      { wrapper },
    );
    await pass(0);
    staffCopy.mockClear();
    customersCopy.mockClear();
    return { client, checkCopies, staffCopy, customersCopy, page, onUser, result };
  }

  afterEach(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    online(true);
  });

  it('Is one call with the version of each copy held, which brings the one that moved; the other is as good as checked', async () => {
    const { checkCopies, staffCopy, customersCopy, result } = await app();
    const opened = result.current.staff.checkedAt as number;
    const renamed = { v: demoId(2), record: { ...customer.record, name: 'Renamed' } };
    checkCopies.mockResolvedValueOnce(
      told({ customers: { version: B, data: { records: [renamed] } } }),
    );

    await pass(MINUTE);

    expect(checkCopies).toHaveBeenCalledExactlyOnceWith({ staff: A, customers: A });
    expect(result.current.customers.data?.records).toEqual([renamed]);
    expect(result.current.staff.checkedAt).toBeGreaterThan(opened);
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenLastCalledWith({ staff: A, customers: B });
    expect(customersCopy).not.toHaveBeenCalled();
    expect(staffCopy).not.toHaveBeenCalled();
  });

  it('Is not made while the page is hidden, and is made at once when the page is shown a minute or more after the last', async () => {
    const { checkCopies } = await app();

    inView(false);
    await pass(10 * MINUTE);
    expect(checkCopies).not.toHaveBeenCalled();
    inView(true);
    await pass(0);
    expect(checkCopies).toHaveBeenCalledOnce();

    inView(false);
    await pass(MINUTE / 2);
    inView(true);
    await pass(0);
    expect(checkCopies).toHaveBeenCalledOnce();
  });

  it('Is not made while the device is offline, and is made once when it is back', async () => {
    const { checkCopies, result } = await app();

    online(false);
    await pass(10 * MINUTE);
    expect(checkCopies).not.toHaveBeenCalled();
    expect(result.current.staff.checkFailed).toBe(false);
    online(true);
    await pass(0);
    expect(checkCopies).toHaveBeenCalledOnce();
  });

  it('Leaves the copies drawn and says the check failed when it fails, until one answers; a 401 signs out', async () => {
    const { checkCopies, page, result } = await app();

    checkCopies.mockRejectedValueOnce(new ApiError(503));
    await pass(MINUTE);
    for (const copy of [result.current.staff, result.current.customers]) {
      expect(copy).toMatchObject({ status: 'ready', checkFailed: true });
    }
    expect(page.onSignedOut).not.toHaveBeenCalled();
    await pass(MINUTE);
    expect(result.current.staff.checkFailed).toBe(false);
    expect(result.current.customers.checkFailed).toBe(false);

    checkCopies.mockRejectedValueOnce(new ApiError(401));
    await pass(MINUTE);
    expect(page.onSignedOut).toHaveBeenCalledOnce();
  });

  it('Says who the person is at each answer, whatever moved; a failed ask says nothing of them', async () => {
    const { checkCopies, onUser } = await app();
    await pass(MINUTE);
    expect(onUser).toHaveBeenCalledExactlyOnceWith(USER);

    checkCopies.mockRejectedValueOnce(new ApiError(503));
    await pass(MINUTE);
    expect(onUser).toHaveBeenCalledOnce();
    await pass(MINUTE);
    expect(onUser).toHaveBeenCalledTimes(2);
  });

  it('Keeps what came before a later call of it failed, and who the person is: only the copies no answer came for are marked', async () => {
    const { checkCopies, staffCopy, customersCopy, onUser, page, result } = await app();
    const { data } = whole(B, doc(2)) as { data: object };
    const brought = (error: Error) => ({
      ...told({ staff: { version: B, data } }),
      missed: { names: ['customers' as const], error },
    });
    checkCopies.mockResolvedValueOnce(brought(new ApiError(503)));

    await pass(MINUTE);

    expect(result.current.staff.data).toMatchObject({ version: B, people: [doc(2)] });
    expect(result.current.staff.checkFailed).toBe(false);
    expect(result.current.customers).toMatchObject({ status: 'ready', checkFailed: true });
    expect(onUser).toHaveBeenCalledExactlyOnceWith(USER);
    expect(page.onSignedOut).not.toHaveBeenCalled();
    // the one marked waits for the next minute: nothing is asked for again at once
    await pass(MINUTE / 2);
    expect(checkCopies).toHaveBeenCalledOnce();
    expect(staffCopy).not.toHaveBeenCalled();
    expect(customersCopy).not.toHaveBeenCalled();

    checkCopies.mockResolvedValueOnce(brought(new ApiError(401)));
    await pass(MINUTE);
    expect(page.onSignedOut).toHaveBeenCalledOnce();
  });

  it('A moved copy whose data is not what the app reads is kept and marked, and the others are as checked', async () => {
    const { checkCopies, result } = await app();
    checkCopies.mockResolvedValueOnce(told({ staff: { version: B, data: { people: 'none' } } }));

    await pass(MINUTE);

    expect(result.current.staff).toMatchObject({ status: 'ready', checkFailed: true });
    expect(result.current.staff.data?.version).toBe(A);
    expect(result.current.customers.checkFailed).toBe(false);
  });

  it('Asks whole for a copy a page draws and could not read, and the page draws it; one no page draws is not asked for', async () => {
    const { client, checkCopies, page, result } = await app();
    const productsCopy = vi.fn(() => Promise.reject(new ApiError(503)));
    Object.assign(page.api, { productsCopy });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const open = () => renderHook(() => useCopy('products', page), { wrapper });
    open().unmount();
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenLastCalledWith({ staff: A, customers: A });

    const { result: products } = open();
    await pass(0);
    expect(products.current.status).toBe('failed');
    checkCopies.mockResolvedValueOnce(told({ products: { version: B, data: { records: [] } } }));
    await pass(MINUTE);

    expect(checkCopies).toHaveBeenLastCalledWith({ staff: A, customers: A, products: null });
    expect(products.current).toMatchObject({ status: 'ready', checkFailed: false });
    expect(products.current.data).toEqual({ version: B, records: [] });
    expect(result.current.staff.status).toBe('ready');
  });

  it('What it brings is kept in the browser, as any read is', async () => {
    const kv = memory();
    const { client, open, page } = setup(() => Promise.resolve(whole(A, doc(1))));
    const { data } = whole(B, doc(2)) as { data: object };
    const checkCopies = vi.fn(() => Promise.resolve(told({ staff: { version: B, data } })));
    Object.assign(page.api, { checkCopies });
    persistCopies(client, copyPersisters(kv, 'acme', 'handle.secret'));
    open();
    await waitFor(() => expect([...kv.held.values()].join()).toContain('Person 1'));

    renderHook(() => useCopiesAsk(page, vi.fn()), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await waitFor(() => expect([...kv.held.values()].join()).toContain('Person 2'));
  });

  it('Keeps nobody signed in, so the first list a person opens after half a day is read though it was just checked, and the next is not', async () => {
    const { client, customersCopy, staffCopy, page } = await app();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const open = async (name: 'staff' | 'customers') => {
      renderHook(() => useCopy(name, page), { wrapper });
      await pass(0);
    };
    await pass(RENEW_AFTER_MS - 2 * MINUTE);
    await open('customers');
    expect(customersCopy).not.toHaveBeenCalled();

    await pass(2 * MINUTE);
    await open('customers');
    expect(customersCopy).toHaveBeenCalledExactlyOnceWith(A);
    await open('staff');
    expect(staffCopy).not.toHaveBeenCalled();
  });

  it('A save that lands while it is out keeps the copy the save left: what the ask says of the version before it is not followed, and the next ask sends the new one', async () => {
    const { client, checkCopies, customersCopy, result } = await app();
    let answer: (reply: ReturnType<typeof told>) => void = () => undefined;
    checkCopies.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenCalledOnce();

    const saved = { v: 'c2', record: { ...customer.record, name: 'Saved here' } };
    act(() => putDoc(client, 'customers', saved, { before: A, after: B }));
    answer(told({ customers: { version: B, data: { records: [] } } }));
    await pass(0);

    expect(customersCopy).not.toHaveBeenCalled();
    expect(result.current.customers.data).toEqual({ version: B, records: [saved] });
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenLastCalledWith({ staff: A, customers: B });
  });

  it('A save that lands while it is out stays on a copy whose version was blank as it left, and the next ask brings the whole', async () => {
    const { client, checkCopies, result } = await app();
    // saved after someone else's save, so the copy lacks one and has no version to go by
    const first = { v: demoId(11), record: { ...customer.record, name: 'Saved first' } };
    act(() => putDoc(client, 'customers', first, { before: B, after: demoId(9) }));
    await pass(0);
    expect(result.current.customers.data?.version).toBe('');
    let answer: (reply: ReturnType<typeof told>) => void = () => undefined;
    checkCopies.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenCalledExactlyOnceWith({ staff: A, customers: '' });

    const second = { v: demoId(12), record: { ...customer.record, name: 'Saved second' } };
    act(() => putDoc(client, 'customers', second, { before: demoId(9), after: B }));
    answer(told({ customers: { version: demoId(9), data: { records: [first] } } }));
    await pass(0);

    expect(result.current.customers.data).toEqual({ version: '', records: [second] });
    checkCopies.mockResolvedValueOnce(
      told({ customers: { version: B, data: { records: [second] } } }),
    );
    await pass(MINUTE);
    expect(checkCopies).toHaveBeenCalledTimes(2);
    expect(checkCopies).toHaveBeenLastCalledWith({ staff: A, customers: '' });
    expect(result.current.customers.data).toEqual({ version: B, records: [second] });
  });
});

describe('a record a page names by its address', () => {
  const NOW = 1_000_000;
  const at = (over: object = {}) => ({
    status: 'ready' as const,
    data: { version: VERSION, records: [] },
    checkedAt: NOW - 60_000,
    checking: false,
    refresh: vi.fn(),
    ...over,
  });

  it('Is there at once where the copy holds it; where it does not, the copy is checked once more and only then is it not there', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    const there = at();
    expect(renderHook(() => useSought(there, true)).result.current).toBe('ready');
    expect(there.refresh).not.toHaveBeenCalled();

    const { result, rerender } = renderHook(({ copy }) => useSought(copy, false), {
      initialProps: { copy: at() },
    });
    expect(result.current).toBe('loading');
    const again = at({ checking: true });
    rerender({ copy: again });
    expect(result.current).toBe('loading');
    rerender({ copy: at({ checkedAt: NOW + 1 }) });
    expect(result.current).toBe('ready');
    expect(again.refresh).not.toHaveBeenCalled();
  });

  it('Is looked for while the copy is read, and failed where the copy failed', () => {
    const loading = at({ status: 'loading', data: null, checkedAt: null });
    expect(renderHook(() => useSought(loading, false)).result.current).toBe('loading');
    expect(loading.refresh).not.toHaveBeenCalled();
    const failed = at({ status: 'failed', data: null });
    expect(renderHook(() => useSought(failed, false)).result.current).toBe('failed');
  });

  it('Asks for the check once, however often the page draws while it waits for it', () => {
    const copy = at();
    const { rerender } = renderHook(({ held }) => useSought(held, false), {
      initialProps: { held: copy },
    });
    rerender({ held: { ...copy } });
    expect(copy.refresh).toHaveBeenCalledOnce();
  });
});

describe('a kept staff copy that may hold the personal items', () => {
  const SEES: UserView = {
    name: 'Mai',
    root: false,
    permissions: { 'staff.canSeePersonal': true },
  };
  const NOT: UserView = { name: 'Mai', root: false, permissions: {} };
  const WITHHELD = `${VERSION}.p`;
  const card = doc(1, { personal: { idCard: '079188000001' } });

  /** The browser's store as an earlier visit left it: a staff copy at this version. */
  async function left(version: string) {
    const kv = memory();
    const first = setup(() => Promise.resolve(whole(version, card)));
    persistCopies(first.client, copyPersisters(kv, 'acme', 'handle.secret'));
    first.open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    return kv;
  }

  /** A visit over that store by `user`, with no page that reads the staff. */
  function visit(kv: KeyValue, user: UserView | null, answer = () => whole(WITHHELD, doc(1))) {
    const made = setup(() => Promise.resolve(answer()));
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(made.client, persisters);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={made.client}>{children}</QueryClientProvider>
    );
    const view = renderHook(
      (who: UserView | null) => usePersonalKept(persisters, who, made.page.api),
      {
        wrapper,
        initialProps: user,
      },
    );
    return { ...made, view };
  }

  it('leaves the browser of a person without the right though no page reads the staff, and is read anew by the page that needs it', async () => {
    const kv = await left(VERSION);
    const { open, staffCopy } = visit(kv, NOT);
    await waitFor(() => expect(kv.held.size).toBe(0));
    expect(staffCopy).not.toHaveBeenCalled();

    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(staffCopy).toHaveBeenCalledExactlyOnceWith('');
  });

  it('is never drawn, though a page reads the staff as the person is known', async () => {
    const kv = await left(VERSION);
    const made = setup(() => Promise.resolve(whole(WITHHELD, doc(1))));
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(made.client, persisters);
    const drawn: unknown[] = [];
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={made.client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => {
        usePersonalKept(persisters, NOT, made.page.api);
        const copy = useCopy('staff', made.page);
        drawn.push(copy.data?.version);
        return copy;
      },
      { wrapper },
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(made.staffCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(drawn).not.toContain(VERSION);
  });

  it('a blank version, left by a write of the page’s own, and a copy that does not read leave too', async () => {
    const blank = await left(VERSION);
    const [[key, text]] = [...blank.held];
    blank.held.set(key, text.replace(VERSION, ''));
    visit(blank, NOT);
    await waitFor(() => expect(blank.held.size).toBe(0));

    const spoilt = await left(VERSION);
    spoilt.held.set([...spoilt.held.keys()][0], 'not a copy');
    visit(spoilt, NOT);
    await waitFor(() => expect(spoilt.held.size).toBe(0));
  });

  it('stays for a person with the right, and before anyone is known, and is drawn with no read', async () => {
    for (const user of [SEES, null]) {
      const kv = await left(VERSION);
      const { open, staffCopy } = visit(kv, user);
      await turns(3);
      const { result } = open();
      await waitFor(() => expect(result.current.status).toBe('ready'));
      expect(result.current.data?.version).toBe(VERSION);
      expect(staffCopy).not.toHaveBeenCalled();
      expect(kv.held.size).toBe(1);
    }
  });

  it('already without the items, it stays, and is drawn with no read', async () => {
    const kv = await left(WITHHELD);
    const { open, staffCopy } = visit(kv, NOT);
    await turns(3);
    const { result } = open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data?.version).toBe(WITHHELD);
    expect(staffCopy).not.toHaveBeenCalled();
    expect(kv.held.size).toBe(1);
  });

  it('a right taken away while the app is open removes it, from memory too, so no write keeps it again', async () => {
    const kv = await left(VERSION);
    const { open, client, view, staffCopy } = visit(kv, SEES);
    const page = open();
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    page.unmount();

    view.rerender(NOT);

    await waitFor(() => expect(kv.held.size).toBe(0));
    expect(held(client)).toBeUndefined();
    act(() => putDoc(client, 'staff', card));
    await turns(3);
    expect([...kv.held.values()].join()).not.toContain('079188000001');
    expect(staffCopy).not.toHaveBeenCalled();
  });

  it('a right taken away after the answer has already brought the copy without the items reads nothing more', async () => {
    const kv = await left(WITHHELD);
    const { open, view, staffCopy } = visit(kv, SEES);
    const page = open();
    await waitFor(() => expect(page.result.current.status).toBe('ready'));

    view.rerender(NOT);
    await turns(3);

    expect(page.result.current.data?.version).toBe(WITHHELD);
    expect(staffCopy).not.toHaveBeenCalled();
    expect(kv.held.size).toBe(1);
  });
});

describe('the copy kept sealed, where the page’s body encoding is on', () => {
  const visit = (kv: KeyValue) => {
    const made = setup(() => Promise.resolve(whole(VERSION, doc(1))));
    persistCopies(made.client, copyPersisters(kv, 'acme', 'handle.secret'));
    return made;
  };

  it('keeps a value that holds none of the copy’s names, and opens it back on the next visit without a read', async () => {
    const raw = memory();
    const kv = scrambledStore(raw);
    const first = visit(kv);
    first.open();
    await waitFor(() => expect(raw.held.size).toBe(1));
    const [, stored] = [...raw.held.entries()][0];
    for (const word of ['Person 1', 'EMP-1', 'people', 'version', 'state']) {
      expect(stored, word).not.toContain(word);
    }
    expect(stored).toMatch(/^[A-Za-z0-9+/]+=*$/);

    const again = visit(kv);
    const restored = again.open();
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    expect(restored.result.current.data?.people).toHaveLength(1);
    expect(again.staffCopy).not.toHaveBeenCalled();
  });

  it('drops a plain copy it meets and reads the copy whole', async () => {
    const raw = memory();
    const plain = visit(raw);
    plain.open();
    await waitFor(() => expect(raw.held.size).toBe(1));
    const [key, kept] = [...raw.held.entries()][0];
    expect(kept).toContain('Person 1');

    const sealed = visit(scrambledStore(raw));
    const { result } = sealed.open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(sealed.staffCopy).toHaveBeenCalledExactlyOnceWith('');
    await waitFor(() => expect(raw.held.get(key)).not.toContain('Person 1'));
  });

  it('drops a sealed copy a plain store meets, which is not JSON, and reads the copy whole', async () => {
    const raw = memory();
    const sealed = visit(scrambledStore(raw));
    sealed.open();
    await waitFor(() => expect(raw.held.size).toBe(1));

    const plain = visit(raw);
    const { result } = plain.open();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(plain.staffCopy).toHaveBeenCalledExactlyOnceWith('');
  });

  it('reads as none a value that is base64 of something sealed by no one, and removes it', async () => {
    const raw = memory();
    const kv = scrambledStore(raw);
    raw.held.set('a', btoa('short'));
    raw.held.set('b', 'not base64 {"json": true}');
    expect(await kv.get('a')).toBeUndefined();
    expect(await kv.get('b')).toBeUndefined();
    expect(await kv.get('c')).toBeUndefined();
    expect(await kv.keys()).toEqual([]);
    await kv.set('d', 'Công ty');
    expect(await kv.get('d')).toBe('Công ty');
    expect(await kv.keys()).toEqual(['d']);
    await kv.del('d');
    expect(await kv.keys()).toEqual([]);
  });
});

describe('the days of a list kept by day', () => {
  const A = 'a'.repeat(26);
  const B = 'b'.repeat(26);
  const request = (n: number, over: Partial<DeliveryRequest> = {}): DeliveryDoc => ({
    v: demoId(90 + n),
    record: { ...DEMO_DELIVERIES[0], id: demoId(n), number: `GH-0000${n}`, ...over },
  });
  const back = (count: number) => addDays(TODAY, -count);
  const named = (day: string) => dayCopy('deliveries', day);
  /** A device whose page reads days; each day's copy holds one request of that day. */
  function device(kv?: KeyValue) {
    const client = makeQueryClient();
    const deliveriesCopy = vi.fn((day: string, version: string): Promise<DeliveriesCopy> =>
      Promise.resolve(
        version === A
          ? { changed: false, version: A }
          : { changed: true, version: A, data: { records: [request(1, { day })] } },
      ),
    );
    const checkCopies = vi.fn((_held: HeldCopies) => Promise.resolve(told()));
    const ordersCopy = vi.fn((_day: string, _version: string) =>
      Promise.resolve({ changed: true, version: A, data: { records: [] } }),
    );
    const closedDaysCopy = vi.fn((_day: string, _version: string) =>
      Promise.resolve({ changed: true, version: A, data: { records: [] } }),
    );
    const page = {
      api: { deliveriesCopy, checkCopies, ordersCopy, closedDaysCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
      today: () => TODAY,
    } as unknown as PageProps;
    if (kv) persistCopies(client, copyPersisters(kv, 'acme', 'handle.secret'));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, deliveriesCopy, checkCopies, page, wrapper };
  }
  /** The days the browser holds, and the order they leave in beside them. */
  const daysIn = (kv: ReturnType<typeof memory>) =>
    [...kv.held.keys()].flatMap((key) => key.split('/deliveries/')[1] ?? []).sort();

  it('Each day is a copy of its own: its version, its requests by number, and a write put into it alone', async () => {
    const { client, deliveriesCopy, page, wrapper } = device();
    const [one, two, three] = [1, 2, 3].map((n) => request(n));
    const first = { ...three.record.driver, code: 'EMP-0000' };
    three.record.driver = first;
    deliveriesCopy.mockResolvedValueOnce({
      changed: true,
      version: A,
      data: { records: [two, one, three] },
    });
    const { result } = renderHook(
      () => [useCopy(named(TODAY), page), useCopy(named(back(1)), page)],
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.map(({ status }) => status)).toEqual(['ready', 'ready']),
    );
    expect(deliveriesCopy.mock.calls).toEqual([
      [TODAY, ''],
      [back(1), ''],
    ]);
    expect(result.current[0].data?.records).toEqual([one, two, three]);

    const done = request(1, { state: 'delivered', deliveredAt: 1 });
    act(() => putDoc(client, named(TODAY), done, { before: A, after: B }));
    await waitFor(() => expect(result.current[0].data?.version).toBe(B));
    expect(result.current[0].data?.records).toEqual([done, two, three]);
    expect(result.current[1].data?.version).toBe(A);
  });

  it('Several days a page draws side by side are ready once each has answered: one that could not be read is left out and said, all of them fail the page, and a check that fails keeps them drawn', async () => {
    const { deliveriesCopy, page, wrapper } = device();
    const days = [back(0), back(1)];
    const day = (at: number) => result.current.held[at]?.records[0].record.day;
    deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
    deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
    const { result } = renderHook(() => useCopies(days.map(named), page), { wrapper });
    expect(result.current).toMatchObject({ status: 'loading', missed: [false, false] });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current).toMatchObject({ missed: [true, true], failed: true });

    deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({ missed: [true, false], failed: true });
    expect([day(0), day(1)]).toEqual([undefined, back(1)]);

    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.failed).toBe(false));
    expect([day(0), day(1)]).toEqual(days);

    deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current).toMatchObject({ status: 'ready', missed: [false, false] });
    expect([day(0), day(1)]).toEqual(days);
  });

  it('The app asks about the days of the last week it holds, and of the older ones only those that hold a request still waiting, or a read that failed; any other is asked about when one opens it', async () => {
    vi.useFakeTimers();
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
    const { checkCopies, deliveriesCopy, page, wrapper } = device();
    // every day's one request is settled, but the day 40 back's, which still waits
    deliveriesCopy.mockImplementation((day: string, version: string): Promise<DeliveriesCopy> => {
      const state = day === back(40) ? 'waiting' : 'delivered';
      return Promise.resolve(
        version === A
          ? { changed: false, version: A }
          : { changed: true, version: A, data: { records: [request(1, { day, state })] } },
      );
    });
    renderHook(() => useCopiesAsk(page, vi.fn()), { wrapper });
    const visited = renderHook(() => useCopies([back(6), back(7), back(8)].map(named), page), {
      wrapper,
    });
    const drawn = renderHook(() => useCopies([back(40), back(41)].map(named), page), { wrapper });
    await pass(0);
    visited.unmount();

    await pass(CHECK_EVERY_MS);
    expect(checkCopies).toHaveBeenLastCalledWith({ [named(back(6))]: A, [named(back(40))]: A });
    const data = { records: [] };
    checkCopies.mockResolvedValueOnce(told({ [named(back(40))]: { version: B, data } }));
    await pass(CHECK_EVERY_MS);
    expect(drawn.result.current.held[0]).toEqual({ version: B, ...data });
  });

  it('The ask names the figures only once a page has read them: a company that never draws a stock column sends nothing more, and the copy held is named at its version', async () => {
    vi.useFakeTimers();
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
    const { checkCopies, page, wrapper } = device();
    const stockCopy = vi.fn((_version: string): Promise<Awaited<ReturnType<Api['stockCopy']>>> =>
      Promise.resolve({ changed: true, version: A, data: { records: [] } }),
    );
    Object.assign(page.api, { stockCopy });
    renderHook(() => useCopiesAsk(page, vi.fn()), { wrapper });
    await pass(0);
    await pass(CHECK_EVERY_MS);
    // no list is held here, so none is asked about, and the figures no more than the rest
    expect(checkCopies).not.toHaveBeenCalled();
    expect(stockCopy).not.toHaveBeenCalled();

    // read with its column not drawn: nothing is asked of the figures
    renderHook(() => useCopy('stock', page, { enabled: false }), { wrapper });
    await pass(0);
    expect(stockCopy).not.toHaveBeenCalled();
    await pass(CHECK_EVERY_MS);
    expect(checkCopies).not.toHaveBeenCalled();

    const drawn = renderHook(() => useCopy('stock', page), { wrapper });
    await pass(0);
    expect(stockCopy).toHaveBeenCalledExactlyOnceWith('');
    await pass(CHECK_EVERY_MS);
    expect(checkCopies).toHaveBeenLastCalledWith({ stock: A });
    drawn.unmount();
  });

  it('The ask names the older days of orders and of closed days only while a page draws them', async () => {
    vi.useFakeTimers();
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
    const { checkCopies, page, wrapper } = device();
    renderHook(() => useCopiesAsk(page, vi.fn()), { wrapper });
    const orders = (day: string) => dayCopy('orders', day);
    const closed = (day: string) => dayCopy('closed-days', day);
    const drawn = renderHook(
      () => [
        useCopy(orders(back(40)), page),
        useCopy(closed(back(40)), page),
        useCopy(orders(back(41)), page),
        useCopy(closed(back(2)), page),
      ],
      { wrapper },
    );
    await pass(0);
    const away = renderHook(() => useCopy(orders(back(42)), page), { wrapper });
    await pass(0);
    away.unmount();
    drawn.unmount();
    const again = renderHook(
      () => [useCopy(orders(back(40)), page), useCopy(closed(back(40)), page)],
      { wrapper },
    );
    await pass(0);

    await pass(CHECK_EVERY_MS);

    // the last week's closed day, and the older days a page draws now; the ones drawn before and left are not named
    expect(Object.keys(checkCopies.mock.calls.at(-1)![0]).sort()).toEqual(
      [closed(back(2)), orders(back(40)), closed(back(40))].sort(),
    );
    again.unmount();
  });

  it('The ask never names more copies than a call may name: the last week’s first, then the older days that still wait, the newest first', async () => {
    vi.useFakeTimers();
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
    const { checkCopies, deliveriesCopy, page, wrapper } = device();
    // a request still waits in each of 70 days
    deliveriesCopy.mockImplementation((day: string): Promise<DeliveriesCopy> =>
      Promise.resolve({
        changed: true,
        version: A,
        data: { records: [request(1, { day, state: 'waiting' })] },
      }),
    );
    const days = Array.from({ length: HELD_COPIES_MAX + 10 }, (_, count) => named(back(count)));
    renderHook(() => useCopies(days, page), { wrapper });
    renderHook(() => useCopiesAsk(page, vi.fn()), { wrapper });
    await pass(0);

    await pass(CHECK_EVERY_MS);
    const asked = Object.keys(checkCopies.mock.calls.at(-1)![0]);
    expect(asked).toHaveLength(HELD_COPIES_MAX);
    // the week and the older days after it, the newest first, and none of the oldest
    expect(asked.sort()).toEqual(days.slice(0, HELD_COPIES_MAX).sort());
  });

  it('The browser keeps the 130 days of deliveries drawn last: the one drawn longest ago leaves first, and one drawn again stays', async () => {
    const kv = memory();
    const { page, wrapper } = device(kv);
    const open = async (day: string) => {
      const { result, unmount } = renderHook(() => useCopy(named(day), page), { wrapper });
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await waitFor(() => expect(daysIn(kv)).toContain(day));
      unmount();
    };
    expect(DAYS_KEPT.deliveries).toBe(130);
    for (let count = DAYS_KEPT.deliveries - 1; count >= 0; count -= 1) await open(back(count));
    expect(daysIn(kv)).toHaveLength(DAYS_KEPT.deliveries);

    // the oldest is drawn again, so the one after it is now the one drawn longest ago
    await open(back(DAYS_KEPT.deliveries - 1));
    await open(addDays(TODAY, 1));
    await waitFor(() => expect(daysIn(kv)).not.toContain(back(DAYS_KEPT.deliveries - 2)));
    expect(daysIn(kv)).toHaveLength(DAYS_KEPT.deliveries);
    expect(daysIn(kv)).toContain(back(DAYS_KEPT.deliveries - 1));
    expect([...kv.held.keys()].every((key) => key.startsWith('copy/acme/'))).toBe(true);

    await clearCopies(kv);
    expect(kv.held.size).toBe(0);
  }, 30_000);

  it('A page that draws more days than the browser keeps leaves the oldest of them out of it, 130 of the deliveries’ days staying', async () => {
    const kv = memory();
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const { page, wrapper } = device(kv);
    const days = Array.from({ length: DAYS_KEPT.deliveries + 3 }, (_, count) => back(count));
    const { result } = renderHook(() => useCopies(days.map(named), page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(daysIn(kv)).toHaveLength(DAYS_KEPT.deliveries));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(daysIn(kv).sort()).toEqual(days.slice(0, DAYS_KEPT.deliveries).sort());
  }, 30_000);

  it('The ask hands on the back end’s build when the answer says it, and says nothing when it does not', async () => {
    const kv = memory();
    const { checkCopies, page, wrapper } = device(kv);
    const onBuild = vi.fn();
    const { result } = renderHook(() => useCopy(named(TODAY), page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const answer = { ...told(), build: 'abc123' };
    checkCopies.mockResolvedValueOnce(answer);

    renderHook(() => useCopiesAsk(page, vi.fn(), onBuild), { wrapper });

    await waitFor(() => expect(onBuild).toHaveBeenCalledExactlyOnceWith('abc123'));
  });

  it('A browser whose store cannot be listed still draws the day and keeps it', async () => {
    const kv = memory();
    const { page, wrapper } = device({ ...kv, keys: () => Promise.reject(new Error('no store')) });
    const { result } = renderHook(() => useCopy(named(TODAY), page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(daysIn(kv)).toEqual([TODAY]));
  });

  it('A kept day is drawn again without a read, and a session that ended keeps no day and no order of them', async () => {
    const kv = memory();
    const first = device(kv);
    const opened = renderHook(() => useCopy(named(TODAY), first.page), { wrapper: first.wrapper });
    await waitFor(() => expect(daysIn(kv)).toEqual([TODAY]));
    opened.unmount();

    const again = device(kv);
    const { result } = renderHook(() => useCopy(named(TODAY), again.page), {
      wrapper: again.wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(again.deliveriesCopy).not.toHaveBeenCalled();

    endCopies(again.client);
    await clearCopies(kv);
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    renderHook(() => useCopy(named(back(1)), again.page), { wrapper: again.wrapper });
    await waitFor(() => expect(again.deliveriesCopy).toHaveBeenCalled());
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(kv.held.size).toBe(0);
  });
});

describe('a copy of a list whose record has had a second form', () => {
  const SECOND = '20261215-0900-abcd';
  const second: SchemaForm = {
    version: SECOND,
    migrate: (older) => ({ nickname: `${String(older.name)}!` }),
  };
  const forms = CUSTOMER_KIND.forms as SchemaForm[];
  beforeEach(() => void forms.push(second));
  afterEach(() => void forms.pop());

  const customer = (n: number, over: object = {}): CustomerDoc => ({
    v: `c${n}`,
    record: { id: demoId(n), code: `KH-${n}`, name: `Customer ${n}`, extra: {}, ...over },
  });
  const opened = (answer: object) => {
    const client = makeQueryClient();
    const customersCopy = vi.fn((version: string) =>
      Promise.resolve(
        version === VERSION
          ? { changed: false, version }
          : { changed: true, version: VERSION, data: answer },
      ),
    );
    const page = {
      api: { customersCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, customersCopy, page, wrapper };
  };
  const named = (client: ReturnType<typeof makeQueryClient>) =>
    client
      .getQueryData<CopyData['customers']>(COPIES.customers.key)
      ?.records.map(({ record }) => record);

  it('a copy kept in the older form is drawn migrated with no read made, and "no change" over it keeps it', async () => {
    const kv = memory();
    forms.pop();
    const first = opened({ records: [customer(1)] });
    persistCopies(first.client, copyPersisters(kv, 'acme', 'handle.secret'));
    const written = renderHook(() => useCopy('customers', first.page), { wrapper: first.wrapper });
    await waitFor(() => expect(written.result.current.status).toBe('ready'));
    await waitFor(() => expect(kv.held.size).toBe(1));
    // what the older page kept names no form
    expect(JSON.stringify([...kv.held.values()])).not.toContain('schemaVersion');
    forms.push(second);

    const again = opened({ records: [] });
    persistCopies(again.client, copyPersisters(kv, 'acme', 'handle.secret'));
    const restored = renderHook(() => useCopy('customers', again.page), {
      wrapper: again.wrapper,
    });
    await waitFor(() => expect(restored.result.current.status).toBe('ready'));
    expect(again.customersCopy).not.toHaveBeenCalled();
    expect(named(again.client)).toEqual([
      expect.objectContaining({
        name: 'Customer 1',
        nickname: 'Customer 1!',
        schemaVersion: SECOND,
      }),
    ]);

    // the check that follows says nothing moved: the migrated copy stays
    act(() => restored.result.current.refresh());
    await waitFor(() => expect(again.customersCopy).toHaveBeenCalledWith(VERSION));
    expect(named(again.client)?.[0]).toMatchObject({ nickname: 'Customer 1!' });
  });

  it('a newer answer draws: a field more, a value over today’s limit and a form it does not know', async () => {
    const answer = {
      later: 1,
      records: [
        { v: 'c1', beside: 2, record: { ...customer(1).record, name: 'x'.repeat(300), more: 3 } },
        {
          v: 'c2',
          record: { ...customer(2).record, schemaVersion: '29990101-0000-ffff', renamed: 4 },
        },
      ],
    };
    const { client, page, wrapper } = opened(answer);
    const { result } = renderHook(() => useCopy('customers', page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    const records = named(client)!;
    expect(records[0]).toMatchObject({ more: 3 });
    expect(records[0].name).toHaveLength(300);
    expect(records[1]).toMatchObject({ schemaVersion: '29990101-0000-ffff', renamed: 4 });
    expect(records[1]).not.toHaveProperty('nickname');
    expect(result.current.data).toMatchObject({ later: 1 });
  });

  it('a write of the page’s own keeps the fields of the other records it does not know', async () => {
    const { client, page, wrapper } = opened({
      later: 1,
      records: [{ v: 'c1', beside: 2, record: { ...customer(1).record, more: 3 } }],
    });
    const { result } = renderHook(() => useCopy('customers', page), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => putDoc(client, 'customers', customer(2)));

    const held = client.getQueryData<Record<string, unknown>>(COPIES.customers.key);
    expect(held).toMatchObject({ later: 1 });
    expect(named(client)).toEqual([
      expect.objectContaining({ code: 'KH-1', more: 3 }),
      expect.objectContaining({ code: 'KH-2' }),
    ]);
    expect((held?.records as Record<string, unknown>[])[0]).toMatchObject({ beside: 2 });
  });
});

describe('a kept list a right keeps from a person', () => {
  const NOT: UserView = { name: 'Mai', root: false, permissions: {} };
  const SEES: UserView = { name: 'Mai', root: false, permissions: { 'orders.canView': true } };
  const card: CustomerDoc = {
    v: 'c1',
    record: { id: demoId(1), code: 'KH-1', name: 'Anh Hùng', extra: {} },
  };
  type Answer = Awaited<ReturnType<Api['customersCopy']>>;
  const listed = (version: string, ...records: CustomerDoc[]): Answer => ({
    changed: true,
    version,
    data: { records },
  });
  const full = () => listed(VERSION, card);
  const empty = () => listed(`${VERSION}.w`);

  /** A visit over `kv` by `user`; a page that reads the list is opened by `open`. */
  function visit(kv: KeyValue, user: UserView | null, answer: () => Answer = full) {
    const client = makeQueryClient();
    const customersCopy = vi.fn(() => Promise.resolve(answer()));
    const page = {
      api: { customersCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(client, persisters);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const view = renderHook((who: UserView | null) => usePersonalKept(persisters, who, page.api), {
      wrapper,
      initialProps: user,
    });
    const open = () => renderHook(() => useCopy('customers', page), { wrapper });
    const held = () => client.getQueryData<CopyData['customers']>(COPIES.customers.key);
    return { client, customersCopy, view, open, held };
  }

  /** The browser's store as an earlier visit left it, reading the list as `answer` gave it. */
  async function left(answer: () => Answer) {
    const kv = memory();
    visit(kv, null, answer).open();
    await waitFor(() => expect(kv.held.size).toBe(1));
    return kv;
  }

  it('leaves the browser of a person without the right though no page reads it', async () => {
    const kv = await left(full);
    const { customersCopy } = visit(kv, NOT);
    await waitFor(() => expect(kv.held.size).toBe(0));
    expect(customersCopy).not.toHaveBeenCalled();
  });

  it('is not read from the browser for a person said not to be sent it, before anything is swept', async () => {
    const kv = await left(full);
    const client = makeQueryClient();
    const customersCopy = vi.fn(() => Promise.resolve(empty()));
    const page = { api: { customersCopy } } as unknown as PageProps;
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(client, persisters);
    persisters.sends(NOT);
    const drawn: number[] = [];
    const { result } = renderHook(
      () => {
        const copy = useCopy('customers', page);
        drawn.push(copy.data?.records.length ?? 0);
        return copy;
      },
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(drawn).not.toContain(1);
  });

  it('a right taken away while the app is open removes it from memory and the browser, and nothing is written of it after', async () => {
    const kv = await left(full);
    const { view, open, held, client } = visit(kv, SEES);
    const page = open();
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    page.unmount();

    view.rerender(NOT);

    await waitFor(() => expect(kv.held.size).toBe(0));
    expect(held()).toBeUndefined();
    // what a late answer brings a person not sent the list is not written
    const late = open();
    await waitFor(() => expect(late.result.current.status).toBe('ready'));
    act(() => putDoc(client, 'customers', card));
    await turns(3);
    expect(kv.held.size).toBe(0);
  });

  it('a right given while a read is out: the empty answer to it never lands', async () => {
    const release = deferred<Answer>();
    const client = makeQueryClient();
    const checkCopies = vi.fn(() => Promise.resolve({ moved: { customers: full() }, user: SEES }));
    const page = {
      api: { customersCopy: () => release.promise, checkCopies },
    } as unknown as PageProps;
    const persisters = copyPersisters(memory(), 'acme', 'handle.secret');
    persistCopies(client, persisters);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const view = renderHook((who: UserView) => usePersonalKept(persisters, who, page.api), {
      wrapper,
      initialProps: NOT,
    });
    const drawn = renderHook(() => useCopy('customers', page), { wrapper });
    await turns(3);

    view.rerender(SEES);
    await act(async () => {
      release.resolve(empty());
      await turns(3);
    });

    await waitFor(() => expect(drawn.result.current.data?.records).toHaveLength(1));
    expect(checkCopies).toHaveBeenCalledExactlyOnceWith({ customers: null });
  });

  it('a list kept while it was read as empty is not drawn once the right is back', async () => {
    const kv = await left(empty);
    const { open, customersCopy } = visit(kv, SEES);
    const drawn = open();
    await waitFor(() => expect(drawn.result.current.status).toBe('ready'));
    expect(customersCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(drawn.result.current.data?.records).toMatchObject([card]);
  });

  it('stays for a person with the right, and before anyone is known, and is drawn with no read', async () => {
    for (const user of [SEES, null]) {
      const kv = await left(full);
      const { open, customersCopy } = visit(kv, user);
      await turns(3);
      const drawn = open();
      await waitFor(() => expect(drawn.result.current.status).toBe('ready'));
      expect(drawn.result.current.data?.records).toMatchObject([card]);
      expect(customersCopy).not.toHaveBeenCalled();
      expect(kv.held.size).toBe(1);
    }
  });
});

describe('the days of a list a right keeps from a person', () => {
  const NOT: UserView = { name: 'Mai', root: false, permissions: {} };
  const SEES: UserView = { name: 'Mai', root: false, permissions: { 'orders.canView': true } };
  const DAYS = ['2026-12-14', '2026-11-02'] as const;
  type Answer = Awaited<ReturnType<Api['ordersCopy']>>;
  const full = (): Answer => ({ changed: true, version: VERSION, data: { records: [] } });
  const empty = (): Answer => ({ changed: true, version: `${VERSION}.w`, data: { records: [] } });

  /** A visit over `kv` by `user`; a page that reads a day is opened by `open`. */
  function visit(kv: KeyValue, user: UserView | null, answer: () => Answer = full) {
    const client = makeQueryClient();
    const ordersCopy = vi.fn((_day: string, _version: string) => Promise.resolve(answer()));
    const page = {
      api: { ordersCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(client, persisters);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const view = renderHook((who: UserView | null) => usePersonalKept(persisters, who, page.api), {
      wrapper,
      initialProps: user,
    });
    const open = (day: string) =>
      renderHook(() => useCopy(dayCopy('orders', day), page), { wrapper });
    const held = (day: string) => client.getQueryData([...COPIES.orders.key, day]);
    return { client, ordersCopy, view, open, held };
  }

  /** The days kept in the browser, the order they leave in set aside. */
  const stored = (kv: { held: Map<string, string> }) =>
    [...kv.held.keys()].filter((key) => key.includes('/orders/'));

  /** The browser's store as an earlier visit left it, reading both days as `answer` gave them. */
  async function left(answer: () => Answer) {
    const kv = memory();
    const before = visit(kv, null, answer);
    for (const day of DAYS) before.open(day);
    await waitFor(() => expect(stored(kv)).toHaveLength(DAYS.length));
    return kv;
  }

  it('every day leaves the browser of a person without the right though no page reads it', async () => {
    const kv = await left(full);
    const { ordersCopy } = visit(kv, NOT);
    await waitFor(() => expect(stored(kv)).toEqual([]));
    expect(ordersCopy).not.toHaveBeenCalled();
  });

  it('a right taken away while the app is open removes every day from memory and the browser', async () => {
    const kv = await left(full);
    const { view, open, held } = visit(kv, SEES);
    const page = open(DAYS[0]);
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    page.unmount();

    view.rerender(NOT);

    await waitFor(() => expect(stored(kv)).toEqual([]));
    expect(held(DAYS[0])).toBeUndefined();
  });

  it('a day kept while it was read as empty is not drawn once the right is back', async () => {
    const kv = await left(empty);
    const { open, ordersCopy } = visit(kv, SEES);
    const drawn = open(DAYS[0]);
    await waitFor(() => expect(drawn.result.current.status).toBe('ready'));
    expect(ordersCopy).toHaveBeenCalledExactlyOnceWith(DAYS[0], '');
  });

  it('a right given with the app open takes the days read as empty out of memory', async () => {
    let answer: () => Answer = () => {
      throw new ApiError(500);
    };
    const { view, open, held } = visit(memory(), NOT, () => answer());
    // a day whose read failed holds nothing to take out
    const failed = open(DAYS[1]);
    await waitFor(() => expect(failed.result.current.status).toBe('failed'));
    failed.unmount();
    answer = empty;
    const page = open(DAYS[0]);
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    page.unmount();
    answer = full;

    view.rerender(SEES);

    await waitFor(() => expect(held(DAYS[0])).toBeUndefined());
  });

  it('stays for a person with the right, and before anyone is known, and is drawn with no read', async () => {
    for (const user of [SEES, null]) {
      const kv = await left(full);
      const { open, ordersCopy } = visit(kv, user);
      await turns(3);
      const drawn = open(DAYS[1]);
      await waitFor(() => expect(drawn.result.current.status).toBe('ready'));
      expect(ordersCopy).not.toHaveBeenCalled();
      expect(stored(kv)).toHaveLength(DAYS.length);
    }
  });
});

describe('a day of notes a person is sent only their own part of', () => {
  const ME = demoId(5);
  const DRIVER: UserView = {
    name: 'Tung',
    root: false,
    person: ME,
    permissions: { 'deliveries.canDeliver': true },
  };
  const SEES: UserView = {
    name: 'Mai',
    root: false,
    person: ME,
    permissions: { 'deliveries.canView': true },
  };
  const DAYS = ['2026-12-14', '2026-11-02'] as const;
  const note = (n: number, driver: string): DeliveryDoc => ({
    v: `n${n}`,
    record: {
      ...DEMO_DELIVERIES[0],
      id: demoId(n),
      state: 'waiting',
      driver: { ...DEMO_DELIVERIES[0].driver, id: driver },
    },
  });
  const mine = note(1, ME);
  const theirs = note(2, demoId(6));
  type Answer = DeliveriesCopy;
  const whole = (): Answer => ({
    changed: true,
    version: VERSION,
    data: { numbering: { deliveries: 2 }, records: [mine, theirs] },
  });
  const part = (): Answer => ({
    changed: true,
    version: `${VERSION}.w`,
    data: { records: [mine], othersWait: true },
  });
  /** A whole day cut: the one record the person carries (read back, each kind of record migrated). */
  const cut = {
    version: `${VERSION}.w`,
    records: [{ v: mine.v, record: { id: mine.record.id } }],
    othersWait: true,
  };

  function visit(kv: KeyValue, user: UserView | null, answer: () => Answer = whole) {
    const client = makeQueryClient();
    const deliveriesCopy = vi.fn((_day: string, _version: string) => Promise.resolve(answer()));
    const page = {
      api: { deliveriesCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    const persisters = copyPersisters(kv, 'acme', 'handle.secret');
    persistCopies(client, persisters);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const view = renderHook((who: UserView | null) => usePersonalKept(persisters, who, page.api), {
      wrapper,
      initialProps: user,
    });
    const open = (day: string, every = false) =>
      renderHook(() => useCopy(dayCopy('deliveries', day), page, { every }), { wrapper });
    const held = (day: string) =>
      client.getQueryData<CopyData['deliveries']>([...COPIES.deliveries.key, day]);
    const { api } = page;
    Object.assign(page, { today: () => DAYS[0] });
    return { client, deliveriesCopy, persisters, view, open, held, api, page, wrapper };
  }

  const stored = (kv: { held: Map<string, string> }) =>
    [...kv.held].filter(([key]) => key.includes('/deliveries/'));
  const storedData = (kv: { held: Map<string, string> }) =>
    stored(kv).map(([, text]) => (JSON.parse(text) as { state: { data: object } }).state.data);

  async function left(answer: () => Answer) {
    const kv = memory();
    const before = visit(kv, null, answer);
    for (const day of DAYS) before.open(day);
    await waitFor(() => expect(stored(kv)).toHaveLength(DAYS.length));
    return kv;
  }

  it('a whole day kept from before is cut as it is read, and asked at the part’s version, which no data answers', async () => {
    const kv = await left(whole);
    const { deliveriesCopy, persisters, open } = visit(kv, null, () => ({
      changed: false,
      version: `${VERSION}.w`,
    }));
    persisters.sends(DRIVER);
    const page = open(DAYS[1]);
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    expect(page.result.current.data).toMatchObject(cut);
    expect(deliveriesCopy).not.toHaveBeenCalled();

    await act(() => page.result.current.check());

    expect(deliveriesCopy).toHaveBeenCalledExactlyOnceWith(DAYS[1], `${VERSION}.w`);
    expect(page.result.current.data).toMatchObject(cut);
  });

  it('a day no page reads is cut in the browser’s store, and none is read', async () => {
    const kv = await left(whole);
    const { deliveriesCopy } = visit(kv, DRIVER);
    await waitFor(() => expect(storedData(kv)).toMatchObject([cut, cut]));
    expect(deliveriesCopy).not.toHaveBeenCalled();
  });

  it('a right taken away with the app open cuts every day held, in memory and the store, each as checked when it was', async () => {
    const kv = await left(whole);
    const { view, open, held, client } = visit(kv, SEES);
    const page = open(DAYS[0]);
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    const checked = client.getQueryState([...COPIES.deliveries.key, DAYS[0]])!.dataUpdatedAt;
    page.unmount();

    view.rerender(DRIVER);

    await waitFor(() => expect(storedData(kv)).toMatchObject([cut, cut]));
    expect(held(DAYS[0])).toMatchObject(cut);
    expect(client.getQueryState([...COPIES.deliveries.key, DAYS[0]])!.dataUpdatedAt).toBe(checked);
  });

  it('a right taken away leaves a day that could not be read, and one cut already, as they are', async () => {
    let answer: () => Answer = () => {
      throw new ApiError(500);
    };
    const { view, open, held, client } = visit(memory(), SEES, () => answer());
    const failed = open(DAYS[0]);
    await waitFor(() => expect(failed.result.current.status).toBe('failed'));
    answer = part;
    const already = open(DAYS[1]);
    await waitFor(() => expect(already.result.current.status).toBe('ready'));
    const before = held(DAYS[1]);

    view.rerender(DRIVER);
    await turns(3);

    expect(held(DAYS[1])).toBe(before);
    expect(client.getQueryState([...COPIES.deliveries.key, DAYS[0]])!.status).toBe('error');
  });

  it('a driver’s own days stay kept over a reload, drawn with no read', async () => {
    const kv = memory();
    const before = visit(kv, DRIVER, part);
    for (const day of DAYS) before.open(day);
    await waitFor(() => expect(stored(kv)).toHaveLength(DAYS.length));

    const after = visit(kv, DRIVER, part);
    await turns(3);
    const page = after.open(DAYS[0]);
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    expect(page.result.current.data).toMatchObject(cut);
    expect(after.deliveriesCopy).not.toHaveBeenCalled();
    await after.persisters.restore('deliveries', [DAYS[1]], after.client);
    expect(after.held(DAYS[1])).toMatchObject(cut);
  });

  it('a cut day is not drawn as the whole once the right is back: read whole, and never put back from the store', async () => {
    const kv = await left(part);
    const { open, deliveriesCopy, persisters, client, held } = visit(kv, SEES);
    await persisters.restore('deliveries', [DAYS[1]], client);
    expect(held(DAYS[1])).toBeUndefined();
    const drawn = open(DAYS[0]);
    await waitFor(() => expect(drawn.result.current.status).toBe('ready'));
    expect(deliveriesCopy).toHaveBeenCalledExactlyOnceWith(DAYS[0], '');
    expect(drawn.result.current.data?.records).toHaveLength(2);
  });

  /** A visit whose day reads and asks are each answered by hand. */
  function held(kv: KeyValue, user: UserView) {
    const read = deferred<Answer>();
    const ask = deferred<Awaited<ReturnType<Api['checkCopies']>>>();
    let reads: () => Promise<Answer> = () => read.promise;
    const made = visit(kv, user);
    made.deliveriesCopy.mockImplementation(() => reads());
    const checkCopies = vi.fn((_held: HeldCopies) => ask.promise);
    Object.assign(made.api, { checkCopies });
    /** The ask answers with this day as `answer` has it. */
    const tell = (answer: Answer, who: UserView) =>
      act(async () => {
        ask.resolve({
          moved: { [dayCopy('deliveries', DAYS[0])]: answer },
          user: who,
        } as Awaited<ReturnType<Api['checkCopies']>>);
        await turns(3);
      });
    const land = (answer: Answer) =>
      act(async () => {
        read.resolve(answer);
        await turns(3);
      });
    const answerNow = (answer: () => Answer) => {
      reads = () => Promise.resolve(answer());
    };
    return { ...made, checkCopies, tell, land, answerNow };
  }

  it('a right taken away while a day held is being read again: the whole day answered lands in neither memory nor the store', async () => {
    const kv = memory();
    const made = held(kv, SEES);
    made.answerNow(whole);
    const page = made.open(DAYS[0]);
    await waitFor(() => expect(stored(kv)).toHaveLength(1));
    const late = deferred<Answer>();
    made.deliveriesCopy.mockImplementation(() => late.promise);
    act(() => void page.result.current.check());

    made.view.rerender(DRIVER);
    await act(async () => {
      late.resolve(whole());
      await turns(3);
    });

    expect(made.held(DAYS[0])).toMatchObject(cut);
    expect(storedData(kv)).toMatchObject([cut]);
    expect(page.result.current.checking).toBe(false);
  });

  it('a right taken away while a first read is out: its whole day never lands, and the part is asked', async () => {
    const kv = memory();
    const made = held(kv, SEES);
    const page = made.open(DAYS[0]);
    await turns(3);

    made.view.rerender(DRIVER);
    await made.land(whole());
    expect(made.held(DAYS[0])).toBeUndefined();
    expect(page.result.current.status).toBe('loading');
    expect(made.checkCopies).toHaveBeenCalledExactlyOnceWith({
      [dayCopy('deliveries', DAYS[0])]: null,
    });

    await made.tell(part(), DRIVER);
    await waitFor(() => expect(made.held(DAYS[0])).toMatchObject(cut));
    expect(storedData(kv)).toMatchObject([cut]);
  });

  it('a right given while a first read is out: its part is never drawn as the whole', async () => {
    const made = held(memory(), DRIVER);
    const page = made.open(DAYS[0]);
    await turns(3);

    made.view.rerender(SEES);
    await made.land(part());
    expect(page.result.current.data).toBeNull();

    await made.tell(whole(), SEES);
    await waitFor(() => expect(page.result.current.data?.records).toHaveLength(2));
  });

  it('an ask out as a right is taken away is passed over, though the version held is blank before and after', async () => {
    const kv = memory();
    const made = held(kv, SEES);
    made.answerNow(whole);
    made.open(DAYS[0]);
    await waitFor(() => expect(stored(kv)).toHaveLength(1));
    // a write of the page's own leaves the version blank, which cutting does not change
    act(() => dropDoc(made.client, dayCopy('deliveries', DAYS[0]), demoId(9)));
    renderHook(() => useCopiesAsk(made.page, vi.fn()), { wrapper: made.wrapper });
    await waitFor(() => expect(made.checkCopies).toHaveBeenCalledOnce());

    made.view.rerender(DRIVER);
    await made.tell({ ...whole(), version: 'b'.repeat(64) }, DRIVER);

    expect(made.held(DAYS[0])!.records).toHaveLength(1);
  });

  it('a kept day that does not read leaves as the others are cut', async () => {
    const kv = await left(whole);
    const [first] = stored(kv)[0];
    kv.held.set(first, 'not a copy');
    visit(kv, DRIVER);
    await waitFor(() => expect(storedData(kv)).toMatchObject([cut]));
  });
});

describe('a day of closed days a driver kept whole', () => {
  it('is cut to the driver’s own, in the browser’s store and as it is read, under the part’s version', async () => {
    const DAY = '2026-12-14';
    const me = demoId(5);
    const closed = (id: string) => ({
      v: id,
      record: { ...DEMO_RECONCILIATIONS[0], id, driver: { ...DEMO_RECONCILIATIONS[0].driver, id } },
    });
    const kv = memory();
    const answer: Awaited<ReturnType<Api['closedDaysCopy']>> = {
      changed: true,
      version: VERSION,
      data: { records: [closed(me), closed(demoId(6))] },
    };
    const visit = (user: UserView | null) => {
      const client = makeQueryClient();
      const closedDaysCopy = vi.fn(() => Promise.resolve(answer));
      const page = { api: { closedDaysCopy } } as unknown as PageProps;
      const persisters = copyPersisters(kv, 'acme', 'handle.secret');
      persistCopies(client, persisters);
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
      renderHook(() => usePersonalKept(persisters, user, page.api), { wrapper });
      const open = () => renderHook(() => useCopy(dayCopy('closed-days', DAY), page), { wrapper });
      return { open, closedDaysCopy };
    };
    const stored = () => [...kv.held].find(([key]) => key.endsWith(`/closed-days/${DAY}`))?.[1];
    visit(null).open();
    await waitFor(() => expect(stored()).toBeDefined());

    const driver = visit({
      name: 'Tung',
      root: false,
      person: me,
      permissions: { 'deliveries.canDeliver': true },
    });
    await waitFor(() => expect(stored()).toContain(`${VERSION}.w`));
    expect(stored()).not.toContain(demoId(6));
    const page = driver.open();
    await waitFor(() => expect(page.result.current.status).toBe('ready'));
    expect(page.result.current.data?.records.map(({ record }) => record.id)).toEqual([me]);
    expect(driver.closedDaysCopy).not.toHaveBeenCalled();
  });
});
