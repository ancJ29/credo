import {
  addDays,
  dayCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  type HeldCopies,
  type Order,
  ORDER_LIST_DAYS,
  type OrderDoc,
  madeOn,
  newFiledId,
} from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { DAYS_KEPT, putDelivery, putOrder, useCopiesAsk, useCopy } from './copies';
import {
  firstDayReached,
  keptWeeks,
  MOST_WEEKS,
  useOrder,
  useOrders,
  weeksReaching,
} from './orders';
import type { PageProps } from './page';
import { makeQueryClient } from './queries';

const [A, B, C] = ['a', 'b', 'c'].map((letter) => letter.repeat(26));
const TOMORROW = addDays(DEMO_TODAY, 1);
const seed = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request)!;

/** An order confirmed and sent for tomorrow, and the request it names. */
function sale(n: number, state: DeliveryRequest['state'], day = DEMO_TODAY) {
  // made on today, for tomorrow: the list it is kept in is today's
  const request = {
    ...seed.request!,
    id: newFiledId('deliveries', DEMO_TODAY, demoId(500 + n)),
    day: TOMORROW,
  };
  const order: Order = {
    ...seed,
    id: newFiledId('orders', day, demoId(600 + n)),
    number: `DH-0000${n}`,
    day,
    request,
  };
  const live: DeliveryRequest = {
    ...DEMO_DELIVERIES[0],
    id: request.id,
    day: TOMORROW,
    state,
    // the lines the order names: a delivery of other lines is a part, which does not fulfil the order
    lines: order.lines,
    deliveredAt: state === 'delivered' ? 1 : undefined,
  };
  return { order, live };
}
const docOf = <R,>(record: R, v = A) => ({ v, record });

/** A device over a back end that holds these orders and requests, each on its own day. */
function device(orders: OrderDoc[], requests: DeliveryDoc[] = []) {
  const client = makeQueryClient();
  const on = <D extends { record: { day: string } }>(docs: D[], day: string) =>
    docs.filter(({ record }) => record.day === day);
  const ordersCopy = vi.fn((day: string) =>
    Promise.resolve({ changed: true, version: A, data: { records: on(orders, day) } }),
  );
  const deliveriesCopy = vi.fn((day: string) =>
    Promise.resolve({
      changed: true,
      version: A,
      data: { records: requests.filter(({ record }) => madeOn(record.id) === day) },
    }),
  );
  const checkCopies = vi.fn((_held: HeldCopies) =>
    Promise.resolve({ moved: {}, user: { name: 'Mai', root: true, permissions: {} } }),
  );
  const page = {
    api: { ordersCopy, deliveriesCopy, checkCopies },
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => DEMO_TODAY,
  } as unknown as PageProps;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, orders, requests, checkCopies, ordersCopy, deliveriesCopy, page, wrapper };
}

describe('the orders of the weeks a page shows', () => {
  it('are drawn each with its request: waiting as it is, delivered as fulfilled, cancelled or not there as none', async () => {
    const [waits, done, dropped, lost] = (
      ['waiting', 'delivered', 'cancelled', 'waiting'] as const
    ).map((state, n) => sale(n + 1, state));
    const orders = [waits, done, dropped, lost].map(({ order }) => docOf(order));
    const requests = [waits, done, dropped].map(({ live }) => docOf(live));
    const { deliveriesCopy, page, wrapper } = device(orders, requests);

    const { result } = renderHook(() => useOrders(page, 1), { wrapper });

    await waitFor(() =>
      expect(result.current.data?.map((one) => [one.state, one.request?.id ?? null])).toEqual([
        ['confirmed', null],
        ['confirmed', null],
        ['fulfilled', done.live.id],
        ['confirmed', waits.live.id],
      ]),
    );
    expect(deliveriesCopy).toHaveBeenCalledExactlyOnceWith(DEMO_TODAY, '');
  });

  it('ask for no request’s day but that of an order still confirmed, and draw an order as its own day holds it while that day cannot be read', async () => {
    const { order } = sale(1, 'waiting');
    const earlier: Order = { ...sale(2, 'delivered').order, state: 'fulfilled' };
    earlier.request = { ...earlier.request!, day: addDays(DEMO_TODAY, -2) };
    const { deliveriesCopy, page, wrapper } = device([docOf(order), docOf(earlier)]);
    deliveriesCopy.mockRejectedValue(new ApiError(503));

    const { result } = renderHook(() => useOrders(page, 1), { wrapper });

    await waitFor(() => expect(deliveriesCopy).toHaveBeenCalled());
    // a day never read is no saved copy: nothing is said of one
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current).toMatchObject({
      status: 'ready',
      data: [earlier, order],
      checkFailed: false,
    });
    expect(deliveriesCopy.mock.calls.map(([day]) => day)).toEqual([DEMO_TODAY]);
  });

  it('stay drawn while a week more is read, which is drawn once its seven days have answered; a day that could not be read is left out and said', async () => {
    const before = addDays(DEMO_TODAY, -ORDER_LIST_DAYS);
    const draft: Order = { ...sale(1, 'waiting').order, state: 'draft', request: null };
    const older: Order = { ...draft, id: demoId(700), day: before };
    const oldest: Order = { ...draft, id: demoId(701), day: addDays(before, -1) };
    const { ordersCopy, page, wrapper } = device([draft, older, oldest].map((one) => docOf(one)));
    const { result, rerender } = renderHook(({ weeks }) => useOrders(page, weeks), {
      wrapper,
      initialProps: { weeks: 1 },
    });
    expect(result.current).toMatchObject({ status: 'loading', data: null, settled: false });
    await waitFor(() => expect(result.current.data).toEqual([draft]));
    expect(result.current).toMatchObject({ settled: true, checkFailed: false });

    ordersCopy.mockRejectedValueOnce(new ApiError(503));
    rerender({ weeks: 2 });
    // the second week is not read yet: the list speaks for the seven days that were
    expect(result.current).toMatchObject({
      status: 'ready',
      data: [draft],
      settled: false,
      read: ORDER_LIST_DAYS,
    });
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current).toMatchObject({
      status: 'ready',
      data: [draft, oldest],
      checkFailed: false,
      dayMissed: true,
      read: 2 * ORDER_LIST_DAYS - 1,
    });
  });

  it('fail the list only where no day is held, and the reload reads them', async () => {
    const draft: Order = { ...sale(1, 'waiting').order, state: 'draft', request: null };
    const { ordersCopy, page, wrapper } = device([docOf(draft)]);
    // (the seven days, and tomorrow)
    for (let day = 0; day <= ORDER_LIST_DAYS; day += 1) {
      ordersCopy.mockRejectedValueOnce(new ApiError(503));
    }
    const { result } = renderHook(() => useOrders(page, 1), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.data).toBeNull();
    // no list is drawn, so no missing day is said above it
    expect(result.current).toMatchObject({ dayMissed: false, read: 0 });

    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toEqual([draft]));
    expect(result.current).toMatchObject({ status: 'ready', settled: true, checkFailed: false });
  });

  it('are asked about by the day: the last seven, and an older one only while a page draws it', async () => {
    const { client, checkCopies, page, wrapper } = device([]);
    const { result, rerender } = renderHook(
      ({ weeks }) => ({ orders: useOrders(page, weeks), ask: useCopiesAsk(page, vi.fn()) }),
      { wrapper, initialProps: { weeks: 2 } },
    );
    const daysAsked = async () => {
      checkCopies.mockClear();
      await act(() => client.refetchQueries({ queryKey: ['copies-ask'] }));
      return Object.keys(checkCopies.mock.calls[0][0]);
    };
    await waitFor(() => expect(result.current.orders.settled).toBe(true));
    // the days of the weeks, and tomorrow with the first
    const days = Array.from({ length: 2 * ORDER_LIST_DAYS + 1 }, (_, back) =>
      dayCopy('orders', addDays(DEMO_TODAY, 1 - back)),
    );
    expect((await daysAsked()).sort()).toEqual([...days].sort());

    rerender({ weeks: 1 });
    expect((await daysAsked()).sort()).toEqual(days.slice(0, ORDER_LIST_DAYS + 1).sort());
  });
});

describe('the orders of a day a typed code names', () => {
  const draft: Order = { ...sale(1, 'waiting').order, state: 'draft', request: null };
  const FAR = addDays(DEMO_TODAY, -40);
  const far: Order = { ...draft, id: demoId(710), day: FAR };
  const daysRead = (ordersCopy: ReturnType<typeof device>['ordersCopy']) =>
    ordersCopy.mock.calls.map(([day]) => day);

  it('is read once beside the weeks, its orders after theirs, and is being sought while it is read', async () => {
    const { ordersCopy, page, wrapper } = device([docOf(draft), docOf(far)]);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const answer = ordersCopy.getMockImplementation()!;
    ordersCopy.mockImplementation(async (day, ...rest) => {
      if (day === FAR) await held;
      return answer(day, ...rest);
    });

    const { result, rerender } = renderHook(({ named }) => useOrders(page, 1, named), {
      wrapper,
      initialProps: { named: FAR },
    });
    await waitFor(() => expect(result.current).toMatchObject({ data: [draft], seeking: true }));
    release();
    await waitFor(() => expect(result.current.data).toEqual([draft, far]));
    expect(result.current.seeking).toBe(false);

    // the week is drawn again, the far day is read once more by no one
    rerender({ named: FAR });
    expect(daysRead(ordersCopy).filter((day) => day === FAR)).toHaveLength(1);
  });

  it('is read again by no one once the weeks reach it', async () => {
    const { ordersCopy, page, wrapper } = device([docOf(far)]);
    const { result, rerender } = renderHook(({ weeks }) => useOrders(page, weeks, FAR), {
      wrapper,
      initialProps: { weeks: 1 },
    });
    await waitFor(() => expect(result.current.data).toEqual([far]));
    rerender({ weeks: 6 });
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.data).toEqual([far]);
    expect(daysRead(ordersCopy).filter((day) => day === FAR)).toHaveLength(1);
  });

  it('stays shown while "Earlier" steps toward its week and that week’s other days are still being read, and is no “no match”', async () => {
    const { ordersCopy, page, wrapper } = device([docOf(far)]);
    const answer = ordersCopy.getMockImplementation()!;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    // the far day answers at once; every other day beyond the first week is held back
    const nearest = addDays(DEMO_TODAY, 1 - ORDER_LIST_DAYS);
    ordersCopy.mockImplementation(async (day, ...rest) => {
      if (day < nearest && day !== FAR) await held;
      return answer(day, ...rest);
    });
    const { result, rerender } = renderHook(({ weeks }) => useOrders(page, weeks, FAR), {
      wrapper,
      initialProps: { weeks: 1 },
    });
    await waitFor(() => expect(result.current.data).toEqual([far]));

    // six weeks asked: the far day falls inside the sixth, which is not drawn yet
    rerender({ weeks: 6 });
    await waitFor(() => expect(daysRead(ordersCopy)).toContain(addDays(DEMO_TODAY, -20)));
    expect(result.current.data).toEqual([far]);
    expect(result.current.seeking).toBe(false);
    expect(result.current.settled).toBe(false);

    release();
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.data).toEqual([far]);
    expect(daysRead(ordersCopy).filter((day) => day === FAR)).toHaveLength(1);
  });

  it('stays shown while a week further back answers before the nearer week its day is in', async () => {
    const NEAR = addDays(DEMO_TODAY, -10);
    const kept: Order = { ...draft, id: demoId(711), day: NEAR };
    const { ordersCopy, page, wrapper } = device([docOf(kept)]);
    const answer = ordersCopy.getMockImplementation()!;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    // the second week (7 to 13 days back) is held but for the named day; the third answers at once
    const from = addDays(DEMO_TODAY, -13);
    const to = addDays(DEMO_TODAY, -7);
    ordersCopy.mockImplementation(async (day, ...rest) => {
      if (day >= from && day <= to && day !== NEAR) await held;
      return answer(day, ...rest);
    });
    const { result } = renderHook(() => useOrders(page, 3, NEAR), { wrapper });
    await waitFor(() => expect(daysRead(ordersCopy)).toContain(addDays(DEMO_TODAY, -20)));
    await waitFor(() => expect(result.current.data).toEqual([kept]));
    expect(result.current.seeking).toBe(false);
    expect(result.current.settled).toBe(false);

    release();
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(result.current.data).toEqual([kept]);
  });

  it('is not being sought while its read waits for the network, so the page says there is no match', async () => {
    const { ordersCopy, page, wrapper } = device([docOf(draft), docOf(far)]);
    const { result, rerender } = renderHook(({ named }) => useOrders(page, 1, named), {
      wrapper,
      initialProps: { named: undefined as string | undefined },
    });
    await waitFor(() => expect(result.current.settled).toBe(true));
    onlineManager.setOnline(false);
    try {
      act(() => rerender({ named: FAR }));
      expect(daysRead(ordersCopy)).not.toContain(FAR);
      expect(result.current).toMatchObject({ data: [draft], seeking: false });
    } finally {
      onlineManager.setOnline(true);
    }
    await waitFor(() => expect(result.current.data).toEqual([draft, far]));
  });

  it('says a failed check of the far day', async () => {
    const { client, ordersCopy, page, wrapper } = device([docOf(draft), docOf(far)]);
    const { result } = renderHook(() => useOrders(page, 1, FAR), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([draft, far]));
    expect(result.current.checkFailed).toBe(false);

    const answer = ordersCopy.getMockImplementation()!;
    ordersCopy.mockImplementation((day, ...rest) =>
      day === FAR ? Promise.reject(new ApiError(503)) : answer(day, ...rest),
    );
    await act(() => client.refetchQueries());
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(result.current.data).toEqual([draft, far]);
  });

  it('adds no day where it is none, inside the weeks or after tomorrow', async () => {
    for (const named of [undefined, addDays(DEMO_TODAY, -3), addDays(DEMO_TODAY, 2)]) {
      const { ordersCopy, page, wrapper } = device([docOf(draft)]);
      const { result } = renderHook(() => useOrders(page, 1, named), { wrapper });
      await waitFor(() => expect(result.current.settled).toBe(true));
      expect(result.current).toMatchObject({ data: [draft], seeking: false, dayMissed: false });
      expect(ordersCopy).toHaveBeenCalledTimes(ORDER_LIST_DAYS + 1);
    }
  });

  it('says the day missed where it cannot be read, the weeks drawn as they are', async () => {
    const { ordersCopy, page, wrapper } = device([docOf(draft), docOf(far)]);
    const answer = ordersCopy.getMockImplementation()!;
    ordersCopy.mockImplementation((day, ...rest) =>
      day === FAR ? Promise.reject(new ApiError(503)) : answer(day, ...rest),
    );
    const { result } = renderHook(() => useOrders(page, 1, FAR), { wrapper });
    await waitFor(() => expect(result.current.dayMissed).toBe(true));
    expect(result.current).toMatchObject({ data: [draft], seeking: false });
  });
});

describe('one order', () => {
  const at = (order: Order) => order.id;

  it('is drawn with its version and its request, and a check reads both their days', async () => {
    const { order, live } = sale(1, 'delivered');
    const { ordersCopy, deliveriesCopy, page, wrapper } = device([docOf(order)], [docOf(live)]);
    const { result } = renderHook(() => useOrder(page, at(order)), { wrapper });
    await waitFor(() =>
      expect(result.current.doc).toEqual(docOf({ ...order, state: 'fulfilled' })),
    );
    expect(result.current).toMatchObject({ status: 'ready', checkFailed: false });

    deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
    await act(() => result.current.check());
    expect(ordersCopy).toHaveBeenCalledTimes(2);
    expect(deliveriesCopy).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(result.current.doc?.record.state).toBe('fulfilled');
  });

  it('that its day does not hold is none, once the day was read', async () => {
    const { page, wrapper } = device([]);
    const { result } = renderHook(
      () => useOrder(page, newFiledId('orders', DEMO_TODAY, demoId(1))),
      {
        wrapper,
      },
    );
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.doc).toBeNull();
  });

  it('is drawn as its act answered it, with the request the act made or cancelled, and its own day is not read again', async () => {
    const { order, live } = sale(1, 'waiting');
    const unsent = { ...order, request: null };
    const { client, requests, ordersCopy, page, wrapper } = device([docOf(unsent)]);
    const { result } = renderHook(
      () => ({
        shown: useOrder(page, at(order)),
        day: useCopy(dayCopy('deliveries', DEMO_TODAY), page),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.day.status).toBe('ready'));
    await waitFor(() => expect(result.current.shown.doc).toEqual(docOf(unsent)));
    const moved = { before: A, after: B };
    const made = { ...docOf(live, B), copy: moved };
    requests.push(docOf(live, B));
    act(() => putOrder(client, { ...docOf(order, B), copy: moved, request: made }));
    await waitFor(() => expect(result.current.shown.doc).toEqual(docOf(order, B)));
    expect(result.current.day.data?.records).toEqual([docOf(live, B)]);

    const again = { before: B, after: C };
    const dropped = { ...docOf<DeliveryRequest>({ ...live, state: 'cancelled' }, C), copy: again };
    act(() => putDelivery(client, { ...dropped, order: null }));
    await waitFor(() => expect(result.current.shown.doc).toEqual(docOf(unsent, B)));
    act(() => putDelivery(client, { ...dropped, order: { ...docOf(unsent, C), copy: again } }));
    await waitFor(() => expect(result.current.shown.doc).toEqual(docOf(unsent, C)));
    expect(ordersCopy).toHaveBeenCalledOnce();
  });
});

describe('keptWeeks', () => {
  const lists = (weeks: unknown) => ({ read: () => ({ weeks }) }) as unknown as PageProps['lists'];

  it('home-pages#15: is the weeks the device kept, within the most it keeps, and 1 where none or an odd value is kept', () => {
    expect(keptWeeks(undefined)).toBe(1);
    expect(keptWeeks(lists('3'))).toBe(1);
    expect(keptWeeks(lists(0))).toBe(1);
    expect(keptWeeks(lists(1.5))).toBe(1);
    expect(keptWeeks(lists(2))).toBe(2);
    expect(keptWeeks(lists(1000))).toBe(DAYS_KEPT.orders / ORDER_LIST_DAYS);
  });
});

describe('firstDayReached', () => {
  it('is the oldest day the list reads: the weeks reaching it are the most, and the day before it asks for no more', () => {
    for (const today of [DEMO_TODAY, '2026-12-22', '2027-03-01']) {
      const first = firstDayReached(today);
      expect(weeksReaching(first, today)).toBe(MOST_WEEKS);
      expect(weeksReaching(addDays(first, 1), today)).toBe(MOST_WEEKS);
      // The weeks are whole: a day later is still the most, a week later one fewer.
      expect(weeksReaching(addDays(first, 7), today)).toBe(MOST_WEEKS - 1);
    }
  });
});
