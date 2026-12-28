import {
  addDays,
  copiesRequestSchema,
  type HeldCopies,
  MADE_DAYS,
  ORDER_LIST_DAYS,
} from '@credo/shared';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { DICTIONARIES } from './i18n';
import { openApp, person, type Spied } from '../tests/open';
import { growingLine, wholeLine } from '../tests/deliveries';
import { atWidth } from '../tests/width';
import { type Api, createApi } from './api';
import type { KeyValue } from './copies';

/** A browser that keeps nothing yet, and answers each read in a turn of its own, as IndexedDB does. */
function empty(held = new Map<string, string>()): KeyValue {
  const later = <T,>(answer: () => T) =>
    new Promise<T>((resolve) => setImmediate(() => resolve(answer())));
  return {
    get: (key) => later(() => held.get(key)),
    set: (key, value) => later(() => held.set(key, value)),
    del: (key) => later(() => held.delete(key)),
    keys: () => later(() => [...held.keys()]),
  };
}

/** The copies read as the real app reads them, the fake's data answered through one fetch: what each call
 * asked for, in order. */
function overFetch(spied: Spied, original: Api, asks = false) {
  const calls: HeldCopies[] = [];
  const real = createApi({
    deviceId: () => 'device-0001',
    clientCode: () => 'minh-phat',
    authId: () => 'device-0001.secret',
    operatorAuthId: () => null,
    fetch: async (_path, init) => {
      const { held } = copiesRequestSchema.parse(JSON.parse(init?.body as string));
      calls.push(held);
      const reply = { ...(await original.checkCopies(held)), left: [], failed: [] };
      return new Response(JSON.stringify(reply));
    },
  });
  spied.staffCopy.mockImplementation((version) => real.staffCopy(version));
  spied.customersCopy.mockImplementation((version) => real.customersCopy(version));
  spied.productsCopy.mockImplementation((version) => real.productsCopy(version));
  spied.ordersCopy.mockImplementation((day, version) => real.ordersCopy(day, version));
  spied.deliveriesCopy.mockImplementation((day, version) => real.deliveriesCopy(day, version));
  if (asks) spied.checkCopies.mockImplementation((held) => real.checkCopies(held));
  return calls;
}

/** The app open on a page that reads no copy, by a person who then goes to the orders. */
async function toOrders(as: string, weeks: number) {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
  let calls: HeldCopies[] = [];
  const { device } = openApp('/password', {
    as,
    copyStore: empty(),
    beside: <Link to="/orders">to the orders</Link>,
    override: (spied, original) => {
      calls = overFetch(spied, original);
    },
  });
  await screen.findByRole('heading', { level: 2 });
  expect(calls).toEqual([]);
  device.listKeep(person(as).id).write('orderWeeks', { weeks });
  await userEvent.click(screen.getByRole('link', { name: 'to the orders' }));
  const days = () =>
    calls.flatMap((held) => Object.keys(held)).filter((name) => name.startsWith('orders/'));
  // (and tomorrow's, with the first week)
  await waitFor(() => expect(days()).toHaveLength(weeks * ORDER_LIST_DAYS + 1));
  await screen.findAllByText(/^DH-/);
  // what the orders drawn name is read after them
  await act(() => vi.advanceTimersByTimeAsync(200));
  return calls;
}

describe('the orders opened for the first time, nothing kept on the device', () => {
  // A driver who sees the orders too, whose phone lists what is his to deliver above them.
  const driver = person('EMP-0005');
  const first = driver.permissions;
  beforeEach(() => {
    driver.permissions = { ...first, 'orders.canView': true };
  });
  afterEach(() => {
    driver.permissions = first;
    vi.useRealTimers();
  });

  it.each([
    ['the office, one week', 'EMP-0001', 1, 'wide'],
    ['the office, five weeks', 'EMP-0001', 5, 'wide'],
    ['a driver on a phone, with what is his to deliver, one week', 'EMP-0005', 1, 'phone'],
    ['a driver on a phone, five weeks', 'EMP-0005', 5, 'phone'],
  ] as const)(
    'are read in three calls at most, the deliveries five days a call: %s',
    async (_who, as, weeks, width) => {
      atWidth(width);
      const calls = await toOrders(as, weeks);
      const named = (held: HeldCopies, kind: string) =>
        Object.keys(held).filter((name) => name.startsWith(`${kind}/`));
      // the orders and the lists come in three calls at most, with no deliveries among them but the first batch
      expect(calls.filter((held) => named(held, 'orders').length > 0).length).toBeLessThanOrEqual(
        3,
      );
      // a driver's waiting deliveries are read from the 90 days, five days to a call, newest first
      for (const held of calls) expect(named(held, 'deliveries').length).toBeLessThanOrEqual(5);
      // and no copy is asked for twice
      const names = calls.flatMap((held) => Object.keys(held));
      expect(new Set(names).size).toBe(names.length);
    },
    30_000,
  );
});

describe('the deliveries opened from what the device holds', () => {
  const office = 'EMP-0001';
  const MINUTE = 60_000;
  /** Two sessions on one device: the first reads the 90 days and is closed; the second opens `later` on, in a
   * store that answers each read in a turn of its own, over one fetch. What the second asked is returned. */
  async function reopened(
    later: number,
    forget: (store: Map<string, string>) => void = () => undefined,
  ) {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const store = new Map<string, string>();
    atWidth('wide');
    const first = openApp('/deliveries', {
      as: office,
      copyStore: empty(store),
      override: (spied, original) => {
        overFetch(spied, original);
      },
    });
    await wholeLine();
    first.unmount();
    document.body.innerHTML = '';
    forget(store);
    vi.setSystemTime(Date.now() + later);

    let calls: HeldCopies[] = [];
    let grew = false;
    const watch = new MutationObserver(() => {
      grew ||=
        growingLine().test(document.body.textContent ?? '') ||
        document.body.textContent?.includes('Loading more') === true;
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    openApp('/deliveries', {
      as: office,
      copyStore: empty(store),
      override: (spied, original) => {
        calls = overFetch(spied, original, true);
      },
    });
    await wholeLine();
    await act(() => vi.advanceTimersByTimeAsync(200));
    watch.disconnect();
    const days = calls.map((held) =>
      Object.keys(held).filter((name) => name.startsWith('deliveries/')),
    );
    return { days, grew, calls, store };
  }
  afterEach(() => vi.useRealTimers());

  it('the 90 days kept two minutes ago are read together: three calls at most, no day named twice, and the first drawing has every day', async () => {
    const { days, grew } = await reopened(2 * MINUTE);

    expect(days.filter((names) => names.length > 0).length).toBeLessThanOrEqual(3);
    const every = days.flat();
    expect(new Set(every).size).toBe(every.length);
    expect(every).toHaveLength(MADE_DAYS);
    expect(grew).toBe(false);
  }, 30_000);

  it('the 90 days checked seconds ago are asked for in no call', async () => {
    const { days, grew } = await reopened(5_000);

    expect(days.flat()).toEqual([]);
    expect(grew).toBe(false);
  }, 30_000);

  it('a few days missing in the middle are read five at a time after the others are drawn, and the days kept are asked for once', async () => {
    const { days } = await reopened(2 * MINUTE, (store) => {
      const drop = [...store.keys()].filter((key) => /\/deliveries\/\d{4}/.test(key)).slice(20, 27);
      for (const key of drop) store.delete(key);
    });

    const every = days.flat();
    expect(new Set(every).size).toBe(every.length);
    expect(every).toHaveLength(MADE_DAYS);
    // the seven read now are asked for five a call at most
    expect(
      days.filter((names) => names.length > 0 && names.length <= 5).length,
    ).toBeGreaterThanOrEqual(2);
  }, 30_000);
});

describe('a driver’s list opened on the day after the days kept, the newest day not to be read', () => {
  const words = DICTIONARIES.en;
  const TUNG = 'EMP-0005';
  const waiting = DEMO_DELIVERIES.find(
    (one) => one.driver.code === TUNG && one.day === DEMO_TODAY && one.state === 'waiting',
  )!;

  it('draws the deliveries the device holds, says the list is not complete and names no day, and claims no “none”', async () => {
    const store = new Map<string, string>();
    atWidth('phone');
    const first = openApp('/my-deliveries', { as: TUNG, copyStore: empty(store) });
    await wholeLine();
    first.unmount();
    document.body.innerHTML = '';

    const tomorrow = addDays(DEMO_TODAY, 2);
    openApp('/my-deliveries', {
      as: TUNG,
      copyStore: empty(store),
      today: addDays(DEMO_TODAY, 1),
      override: (spied, original) => {
        spied.deliveriesCopy.mockImplementation((day, version) =>
          day === tomorrow
            ? Promise.reject(new ApiError(503))
            : original.deliveriesCopy(day, version),
        );
      },
    });

    // the day after the waiting delivery's, which was made yesterday: it is drawn, the newest day missing
    // the number heads its row's line, the due day after it
    expect((await screen.findAllByText(new RegExp(`${waiting.number}\\b`))).length).toBeGreaterThan(
      0,
    );
    expect(await screen.findByText(words.madeDays.stoppedNone)).toBeTruthy();
    expect(document.querySelector('[data-made-days="whole"]')).toBeNull();
  }, 30_000);
});
