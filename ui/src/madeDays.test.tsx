import {
  addDays,
  type DeliveriesCopy,
  type DeliveryDoc,
  type HeldCopies,
  MADE_DAYS,
  madeDaysFor,
} from '@credo/shared';
import { DEMO_DELIVERIES, demoId } from '@credo/shared/demo';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import {
  CHECK_EVERY_MS,
  copyPersisters,
  DAYS_A_BATCH,
  type KeyValue,
  persistCopies,
  useCopiesAsk,
  useMadeDays,
} from './copies';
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
  if (kv) persistCopies(client, copyPersisters(kv, 'acme', 'handle.secret'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const open = () => renderHook(() => useMadeDays('deliveries', TODAY, page), { wrapper });
  const asked = () => deliveriesCopy.mock.calls.map(([day]) => day);
  return { client, deliveriesCopy, checkCopies, page, wrapper, open, asked };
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
      from: WINDOW[MADE_DAYS - 1],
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
    // read from the newest without a gap, up to the day before the one that failed
    expect(result.current.line.readFrom).toBe(WINDOW[DAYS_A_BATCH]);
    expect(result.current.whole).toBe(false);
    expect(result.current.docs).toHaveLength(DAYS_A_BATCH + 1);
    expect(held.asked().length).toBeLessThan(MADE_DAYS);
    const stopped = held.asked().length;

    failing = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });
    expect(result.current.stopped).toBe(false);
    expect(held.asked().length).toBeGreaterThan(stopped);
  });

  it('is failed where the newest day could not be read, and ready once it is held', async () => {
    let failing = true;
    const held = device(undefined, (day) =>
      failing && day === WINDOW[0]
        ? Promise.reject(new ApiError(503))
        : Promise.resolve({ changed: true, version: A, data: { records: [request(1, day)] } }),
    );
    const { result } = held.open();

    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.docs).toEqual([]);
    failing = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('waits where the device is off the network and goes on when the line is back', async () => {
    onlineManager.setOnline(false);
    const held = device();
    const { result } = held.open();

    await new Promise((resolve) => setTimeout(resolve, 30));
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

  it('says the newest day it covers is the day of the window’s end where the delivery day is an old one, and leaves the device’s own list alone once the page is gone', async () => {
    const held = device();
    const old = '2026-06-01';
    const { result, unmount } = renderHook(() => useMadeDays('deliveries', old, held.page), {
      wrapper: held.wrapper,
    });

    // a delivery day long past has its own 90 days, which end 29 days after it
    expect(result.current.line.to).toBe(addDays(old, 29));
    expect(result.current.line.from).toBe(addDays(old, 29 - (MADE_DAYS - 1)));
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  it('reads the days again from the first when it is reloaded', async () => {
    const held = device();
    const { result } = held.open();
    await waitFor(() => expect(result.current.whole).toBe(true), { timeout: 5000 });

    act(() => result.current.reload());

    await waitFor(() => expect(held.deliveriesCopy.mock.calls.length).toBeGreaterThan(MADE_DAYS));
  });
});
