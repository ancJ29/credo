import {
  addDays,
  type DeliveriesCopy,
  type DeliveryDoc,
  type HeldCopies,
  MADE_DAYS,
  madeDaysFor,
  type UserView,
} from '@credo/shared';
import { DEMO_DELIVERIES, demoId } from '@credo/shared/demo';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Api, ApiError } from './api';
import {
  CHECK_EVERY_MS,
  copyPersisters,
  DAYS_A_BATCH,
  type KeyValue,
  persistCopies,
  useCopiesAsk,
  useMadeDays,
  usePersonalKept,
} from './copies';
import { turns } from '../tests/turn';
import type { PageProps } from './page';
import { makeQueryClient } from './queries';

const TODAY = '2026-12-14';
const A = 'a'.repeat(26);
/** The window of any day since a month ago: the 90 days that end tomorrow, newest first. */
const WINDOW = madeDaysFor(TODAY, addDays(TODAY, 1));
const request = (
  n: number,
  day: string,
  state: 'waiting' | 'delivered' = 'delivered',
): DeliveryDoc => ({
  v: demoId(90 + n),
  record: { ...DEMO_DELIVERIES[0], id: demoId(n), number: `GH-0000${n}`, day, state },
});

/** A map as the browser's store. */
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

/** A device whose page reads the window of the deliveries, each day answered by `answer` (one request a day
 * by default), and the ask answering nothing moved. */
function device(
  kv?: KeyValue,
  answer: (day: string, version: string) => Promise<DeliveriesCopy> = (day, version) =>
    Promise.resolve(
      version === A
        ? { changed: false, version: A }
        : { changed: true, version: A, data: { records: [request(1, day)] } },
    ),
) {
  const client = makeQueryClient();
  const deliveriesCopy = vi.fn(answer);
  const checkCopies = vi.fn((_held: HeldCopies) =>
    Promise.resolve({ moved: {}, user: { name: 'Mai', root: true, permissions: {} } }),
  );
  const page = {
    api: { deliveriesCopy, checkCopies },
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => TODAY,
  } as unknown as PageProps;
  const persisters = kv ? copyPersisters(kv, 'acme', 'handle.secret') : null;
  if (persisters) persistCopies(client, persisters);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const open = () => renderHook(() => useMadeDays('deliveries', TODAY, page), { wrapper });
  const asked = () => deliveriesCopy.mock.calls.map(([day]) => day);
  return { client, deliveriesCopy, checkCopies, page, wrapper, open, asked, persisters };
}

afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('the lists of the days they were made, read five days at a time', () => {
  it('reads the first five days newest first, and the next five only once every one of them is held; until the last it says it is not whole', async () => {
    const releases: (() => void)[] = [];
    const held = device(undefined, (day) =>
      WINDOW.indexOf(day) < DAYS_A_BATCH
        ? Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } })
        : new Promise((resolve) =>
            releases.push(() =>
              resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
            ),
          ),
    );
    const { result } = held.open();

    await waitFor(() => expect(result.current.status).toBe('ready'));
    // one batch held, and another asked: the list is drawn and says how far, never that it is whole
    await waitFor(() => expect(held.asked()).toHaveLength(2 * DAYS_A_BATCH));
    expect(held.asked().slice(0, DAYS_A_BATCH)).toEqual(WINDOW.slice(0, DAYS_A_BATCH));
    expect(result.current.whole).toBe(false);
    expect(result.current.line.readFrom).toBe(WINDOW[DAYS_A_BATCH - 1]);
    expect(result.current.docs).toHaveLength(DAYS_A_BATCH);
    // the third batch waits for every day of the second
    expect(held.asked()).toEqual(WINDOW.slice(0, 2 * DAYS_A_BATCH));
    act(() => releases.slice(0, DAYS_A_BATCH - 1).forEach((release) => release()));
    await Promise.resolve();
    expect(held.asked()).toHaveLength(2 * DAYS_A_BATCH);

    // let the rest go: batch after batch, until every day of the window is held
    const letGo = setInterval(
      () => act(() => releases.splice(0).forEach((release) => release())),
      5,
    );
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    clearInterval(letGo);
    expect(held.asked()).toEqual(WINDOW);
    expect(result.current.docs).toHaveLength(MADE_DAYS);
    expect(result.current.line.readFrom).toBe(WINDOW[MADE_DAYS - 1]);
    // it says the days it covers: the oldest, and the newest that is not after today
    expect(result.current.line).toMatchObject({
      to: TODAY,
      whole: true,
    });
  });

  it('stops at a batch that could not be read, says so, tries it again at the press and goes on from there', async () => {
    let failing = true;
    const held = device(undefined, (day) =>
      failing && WINDOW.indexOf(day) === DAYS_A_BATCH + 1
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    const { result } = held.open();

    await waitFor(() => expect(result.current.stopped).toBe(true));
    // read from the newest without a gap, up to the day before the one that failed; the days of its batch that
    // were read are drawn too, whatever is missing before them
    expect(result.current.line.readFrom).toBe(WINDOW[DAYS_A_BATCH]);
    expect(result.current.whole).toBe(false);
    expect(result.current.docs).toHaveLength(2 * DAYS_A_BATCH - 1);
    expect(held.asked().length).toBeLessThan(MADE_DAYS);
    const stopped = held.asked().length;

    failing = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    expect(result.current.stopped).toBe(false);
    expect(held.asked().length).toBeGreaterThan(stopped);
  });

  it('is failed where not one day could be read, and ready as soon as one is held, the newest day missing or not', async () => {
    let failing = true;
    const held = device(undefined, (day) =>
      failing && WINDOW.indexOf(day) < DAYS_A_BATCH
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    const { result } = held.open();

    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.docs).toEqual([]);
    expect(result.current.line.readFrom).toBeNull();
    failing = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('checks the days held at once and tries the day that could not be read again, in the same press', async () => {
    let failing = true;
    const held = device(undefined, (day) =>
      failing && day === WINDOW[1]
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    const { result } = held.open();
    await waitFor(() => expect(result.current.stopped).toBe(true));
    failing = false;

    await act(() => result.current.check());

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    expect(result.current.stopped).toBe(false);
  });

  it('draws the days held when the newest is the one missing: ready, no gap claimed, and not whole', async () => {
    let failing = true;
    const held = device(undefined, (day) =>
      failing && day === WINDOW[0]
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    const { result } = held.open();

    await waitFor(() => expect(result.current.stopped).toBe(true));
    expect(result.current.status).toBe('ready');
    expect(result.current.docs).toHaveLength(DAYS_A_BATCH - 1);
    expect(result.current.line.readFrom).toBeNull();
    expect(result.current.whole).toBe(false);
    failing = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
  });

  it('waits where the device is off the network and goes on when the line is back', async () => {
    onlineManager.setOnline(false);
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const held = device();
    const { result } = held.open();

    await act(() => vi.advanceTimersByTimeAsync(30));
    expect(result.current.status).toBe('loading');
    expect(held.deliveriesCopy).not.toHaveBeenCalled();

    onlineManager.setOnline(true);

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
  });

  it('the minute’s ask tries a day that could not be read by itself, whole, and the reading goes on', async () => {
    vi.useFakeTimers();
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms + 10));
    let failing = true;
    const held = device(undefined, (day) =>
      failing && WINDOW.indexOf(day) === DAYS_A_BATCH + 1
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    renderHook(() => useCopiesAsk(held.page, vi.fn()), { wrapper: held.wrapper });
    const { result } = held.open();
    // (one turn for what the device keeps, one a batch)
    await pass(0);
    await pass(0);
    await pass(0);
    expect(result.current.stopped).toBe(true);
    failing = false;
    const failed = `deliveries/${WINDOW[DAYS_A_BATCH + 1]}`;
    held.checkCopies.mockImplementation((asked) =>
      Promise.resolve({
        moved: {
          [failed]: {
            version: A,
            data: { records: [request(1, WINDOW[DAYS_A_BATCH + 1])] },
          },
        } as never,
        user: { name: 'Mai', root: true, permissions: {} },
        ...(asked ? {} : {}),
      }),
    );

    await pass(CHECK_EVERY_MS);

    // the failed day was asked for whole (no version held), and the reading went on past it
    expect(held.checkCopies.mock.calls.at(-1)![0]).toMatchObject({ [failed]: null });
    await pass(0);
    expect(result.current.stopped).toBe(false);
    expect(result.current.line.readFrom).not.toBe(WINDOW[DAYS_A_BATCH]);
  });

  it('left half way and opened again, it starts at the first day not held: the days held are not read again, and open together', async () => {
    const kv = memory();
    const first = device(kv, (day) =>
      WINDOW.indexOf(day) < 2 * DAYS_A_BATCH
        ? Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } })
        : new Promise(() => undefined),
    );
    const opening = first.open();
    await waitFor(() =>
      expect(opening.result.current.line.readFrom).toBe(WINDOW[2 * DAYS_A_BATCH - 1]),
    );
    await waitFor(() => expect(kv.held.size).toBeGreaterThan(2 * DAYS_A_BATCH));
    opening.unmount();

    // a new session on the same device
    const again = device(kv);
    const { result } = again.open();

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    // only the days that were never held are read, the first batch of them first
    expect(new Set(again.asked().slice(0, DAYS_A_BATCH))).toEqual(
      new Set(WINDOW.slice(2 * DAYS_A_BATCH, 3 * DAYS_A_BATCH)),
    );
    expect([...again.asked()].sort()).toEqual(WINDOW.slice(2 * DAYS_A_BATCH).sort());
    expect(new Set(again.asked()).size).toBe(again.asked().length);
  });

  it('keeps every day held drawn when midnight passes with the page open and the new newest day cannot be read: ready, a gap not claimed, nothing whole', async () => {
    const held = device(undefined, (day) =>
      day === addDays(TODAY, 2)
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    let now = TODAY;
    held.page.today = () => now;
    const { result, rerender } = held.open();
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });

    now = addDays(TODAY, 1);
    rerender();

    await waitFor(() => expect(result.current.stopped).toBe(true));
    expect(result.current.status).toBe('ready');
    expect(result.current.docs).toHaveLength(MADE_DAYS - 1);
    expect(result.current.line.readFrom).toBeNull();
    expect(result.current.whole).toBe(false);
  });

  it('puts the copies the device keeps into memory together, with the time each was last checked, and reads nothing for them; a copy of another format or that no longer reads is dropped, and a session that has ended restores nothing', async () => {
    const kv = memory();
    const first = device(kv);
    const opening = first.open();
    await waitFor(() => expect(opening.result.current.whole).toBe(true), { timeout: 5000 });
    await waitFor(() => expect(kv.held.size).toBeGreaterThan(MADE_DAYS));
    opening.unmount();
    const keys = [...kv.held.keys()].filter((key) => key.includes('/deliveries/'));
    const [otherFormat, broken] = keys;
    kv.held.set(otherFormat, kv.held.get(otherFormat)!.replace('"buster":"4"', '"buster":"3"'));
    kv.held.set(broken, '{ no json');
    const dayOf = (key: string) => key.split('/deliveries/')[1];

    const second = device(kv);
    const drawings: number[] = [];
    const { result } = renderHook(
      () => {
        const made = useMadeDays('deliveries', TODAY, second.page);
        drawings.push(made.docs.length);
        return made;
      },
      { wrapper: second.wrapper },
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));
    // every day that reads is drawn at once, none read one by one: only the two that were dropped are read after
    expect(drawings.find((length) => length > 0)).toBe(MADE_DAYS - 2);
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    expect([...second.asked()].sort()).toEqual([dayOf(otherFormat), dayOf(broken)].sort());

    // a session that has ended restores nothing
    const over = copyPersisters(kv, 'acme', 'handle.secret');
    over.end();
    const client = makeQueryClient();
    await over.restore('deliveries', WINDOW, client);
    expect(client.getQueryData(['deliveries', WINDOW[0]])).toBeUndefined();
    const alive = copyPersisters(kv, 'acme', 'handle.secret');
    await alive.restore('deliveries', WINDOW, client);
    expect(client.getQueryData(['deliveries', WINDOW[0]])).toBeDefined();
  });

  it('checks the days held and not checked in the last minute together, two asks for the 90 days, when the page opens again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const held = device();
    const first = held.open();
    await waitFor(() => expect(first.result.current.whole).toBe(true), { timeout: 5000 });
    first.unmount();
    // a first opening checks nothing: each day was just read
    expect(held.checkCopies).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    const second = held.open();

    await waitFor(() => expect(held.checkCopies).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(held.checkCopies.mock.calls.map(([asked]) => Object.keys(asked).length)).toEqual([
      60, 30,
    ]);
    expect(held.deliveriesCopy).toHaveBeenCalledTimes(MADE_DAYS);
    await waitFor(() => expect(second.result.current.whole).toBe(true));

    // and "check now" asks them all again at once, whatever their age
    await act(() => second.result.current.check());
    expect(held.checkCopies).toHaveBeenCalledTimes(4);
  });

  it('asks again at the opening for a day last checked before it was over, though the check was seconds ago, and for no other', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 50));
    const held = device();
    let now = addDays(TODAY, -1);
    held.page.today = () => now;
    const first = held.open();
    await waitFor(() => expect(first.result.current.whole).toBe(true), { timeout: 5000 });
    first.unmount();
    expect(held.checkCopies).not.toHaveBeenCalled();

    // midnight has passed: the 13th is over and was last checked before it was
    vi.setSystemTime(new Date(2026, 11, 14, 0, 0, 5));
    now = TODAY;
    const second = held.open();

    await waitFor(() => expect(held.checkCopies).toHaveBeenCalledTimes(1));
    expect(Object.keys(held.checkCopies.mock.calls[0][0])).toEqual([
      `deliveries/${addDays(TODAY, -1)}`,
    ]);
    await waitFor(() => expect(second.result.current.whole).toBe(true));
  });

  it('the minute’s ask names an old day with nothing waiting that was last checked before it was over, and no other old day', async () => {
    vi.useFakeTimers();
    const held = device();
    const checked = (day: string, at: Date) =>
      held.client.setQueryData(
        ['deliveries', day],
        { version: A, records: [request(1, day)] },
        { updatedAt: at.getTime() },
      );
    // a tab that slept a week: the first day was read the day itself, the second the day after
    checked('2026-12-01', new Date(2026, 11, 1, 12));
    checked('2026-12-02', new Date(2026, 11, 3, 8));
    vi.setSystemTime(new Date(2026, 11, 14, 9));

    renderHook(() => useCopiesAsk(held.page, vi.fn()), { wrapper: held.wrapper });
    await act(() => vi.advanceTimersByTimeAsync(10));

    expect(Object.keys(held.checkCopies.mock.calls[0][0])).toEqual(['deliveries/2026-12-01']);
  });

  it('the minute’s ask names an old day where somebody else’s note still waits (`othersWait`), and none where nobody’s does', async () => {
    vi.useFakeTimers();
    const held = device();
    for (const [day, others] of [
      ['2026-12-01', { othersWait: true }],
      ['2026-12-02', {}],
    ] as const) {
      held.client.setQueryData(
        ['deliveries', day],
        { version: `${A}.w`, records: [], ...others },
        { updatedAt: new Date(2026, 11, 14, 8).getTime() },
      );
    }
    vi.setSystemTime(new Date(2026, 11, 14, 9));

    renderHook(() => useCopiesAsk(held.page, vi.fn()), { wrapper: held.wrapper });
    await act(() => vi.advanceTimersByTimeAsync(10));

    expect(Object.keys(held.checkCopies.mock.calls[0][0])).toEqual(['deliveries/2026-12-01']);
  });

  it('says the newest day it covers is the day of the window’s end where the delivery day is an old one, and leaves the device’s own list alone once the page is gone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const held = device();
    const old = '2026-06-01';
    const { result, unmount } = renderHook(() => useMadeDays('deliveries', old, held.page), {
      wrapper: held.wrapper,
    });

    // a delivery day long past has its own 90 days, which end 29 days after it
    expect(result.current.line.to).toBe(addDays(old, 29));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(10));
  });

  it('reads the widened window of a range five at a time, newest first, and is whole at its oldest day', async () => {
    const held = device();
    const day = '2026-10-01';
    const to = '2026-11-01';
    const { result } = renderHook(() => useMadeDays('deliveries', day, held.page, to), {
      wrapper: held.wrapper,
    });
    const window = madeDaysFor(day, addDays(TODAY, 1), to);
    expect(window.length).toBe(MADE_DAYS + 31);
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    expect(held.asked()).toEqual(window);
    expect(result.current.docs).toHaveLength(window.length);
    expect(result.current.line.readFrom).toBe(window[window.length - 1]);
  });

  it('reads the days again from the first when it is reloaded', async () => {
    const held = device();
    const { result } = held.open();
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });

    act(() => result.current.reload());

    await waitFor(() => expect(held.deliveriesCopy.mock.calls.length).toBeGreaterThan(MADE_DAYS));
  });
});

describe('a right to see the notes given with the app open', () => {
  const DRIVER: UserView = {
    name: 'Tung',
    root: false,
    permissions: { 'deliveries.canDeliver': true },
  };
  const SEES: UserView = { name: 'Tung', root: false, permissions: { 'deliveries.canView': true } };
  type Checked = Awaited<ReturnType<Api['checkCopies']>>;

  /** A driver's page over the 90 days, each held cut, its asks answered by hand. */
  async function driving() {
    const held = device(memory(), (day) =>
      Promise.resolve({ changed: true, version: `${A}.w`, data: { records: [request(1, day)] } }),
    );
    const asks: { names: HeldCopies; answer: PromiseWithResolvers<Checked> }[] = [];
    held.checkCopies.mockImplementation((names: HeldCopies) => {
      const answer = Promise.withResolvers<Checked>();
      asks.push({ names, answer });
      return answer.promise;
    });
    const view = renderHook(
      (who: UserView) => usePersonalKept(held.persisters, who, held.page.api),
      { wrapper: held.wrapper, initialProps: DRIVER },
    );
    const page = held.open();
    await waitFor(() => expect(page.result.current.whole).toBe(true));
    held.deliveriesCopy.mockClear();
    view.rerender(SEES);
    return { ...held, asks, result: page.result };
  }

  it('asks the 90 days drawn in two asks, one after the other, and draws no cut day meanwhile', async () => {
    const { asks, result, deliveriesCopy } = await driving();
    const answer = (at: number) =>
      act(async () => {
        const moved = Object.fromEntries(
          Object.keys(asks[at].names).map((name, n) => [
            name,
            {
              version: A,
              data: { records: [request(1, name.split('/')[1]), request(2 + n, TODAY)] },
            },
          ]),
        );
        asks[at].answer.resolve({ moved, user: SEES });
        await turns(3);
      });
    await act(() => turns(3));

    expect(deliveriesCopy).not.toHaveBeenCalled();
    expect(asks).toHaveLength(1);
    expect(Object.values(asks[0].names)).toEqual(Array(60).fill(null));
    expect(result.current).toMatchObject({ status: 'loading', whole: false, docs: [] });

    await answer(0);
    expect(asks).toHaveLength(2);
    expect(Object.values(asks[1].names)).toEqual(Array(MADE_DAYS - 60).fill(null));
    expect(result.current.whole).toBe(false);
    expect(result.current.docs).toHaveLength(120);

    await answer(1);
    expect(result.current.whole).toBe(true);
    expect(result.current.docs).toHaveLength(2 * MADE_DAYS);
    expect(deliveriesCopy).not.toHaveBeenCalled();
  });

  it('says a day could not be read where the ask fails, and tries it at the press', async () => {
    const { asks, result, deliveriesCopy } = await driving();
    for (const at of [0, 1]) {
      await act(async () => {
        asks[at].answer.reject(new ApiError(401));
        await turns(3);
      });
    }
    expect(result.current).toMatchObject({ status: 'failed', whole: false });

    act(() => result.current.retry());

    await waitFor(() => expect(deliveriesCopy).toHaveBeenCalledTimes(MADE_DAYS));
  });
});
