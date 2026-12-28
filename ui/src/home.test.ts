import {
  DEFAULT_FLOW,
  type DeliveryRequest,
  type Order,
  type Reconciliation,
  type UserView,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { keepsOrder, orderCriteriaOf, ORDER_TURN } from './orderFilter';
import { carriedToday, driversOf, homeKindOf, openDaysOf, orderRows, rowCriteria } from './home';

const today = '2026-12-18';
const filed = (day: string) => `D${day.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`;
const order = (over: object) =>
  ({ state: 'confirmed', request: null, total: 1000, payments: [], ...over }) as unknown as Order;
const note = (over: object) =>
  ({
    id: filed(today),
    number: 'GH-001',
    day: today,
    state: 'waiting',
    total: 500,
    order: {},
    driver: { id: 'a', name: 'An' },
    ...over,
  }) as unknown as DeliveryRequest;
const closeOf = (driverId: string, toCollect: number) =>
  ({ driver: { id: driverId, name: driverId }, toCollect }) as unknown as Reconciliation;

describe('which home a person has', () => {
  it('a driver is a person, not the owner, who may be named a driver; anyone else has the owner’s', () => {
    const user = (over: object) =>
      ({ root: false, person: 'p', permissions: {}, ...over }) as unknown as UserView;
    const driver = user({ permissions: { 'deliveries.canDeliver': true } });
    expect(homeKindOf(driver)).toBe('driver');
    expect(homeKindOf({ ...driver, root: true })).toBe('owner');
    expect(homeKindOf(user({}))).toBe('owner');
  });
});

describe('the rows of "Đơn hàng"', () => {
  const crowd = [
    order({ urgent: true }),
    order({ state: 'draft' }),
    order({ state: 'fulfilled', total: 1000, payments: [] }),
    order({
      state: 'fulfilled',
      total: 1000,
      payments: [{ amount: 400, cancelled: false }],
    }),
    order({
      state: 'fulfilled',
      total: 1000,
      payments: [{ amount: 1000, cancelled: false }],
    }),
    order({ request: { id: filed('2026-12-10'), day: '2026-12-17' } }),
  ];
  const draw = (prices: boolean, turns = false, mine = (_: Order) => false) =>
    orderRows(crowd, DEFAULT_FLOW, today, { turns, prices, mine });

  it('each row holds what the list’s own filter keeps with its criteria, its address opens that list, and an empty row is not drawn', () => {
    const rows = draw(true);
    expect(rows.map(({ key, count }) => [key, count])).toEqual([
      ['urgent', 1],
      ['late', 1],
      ['none', 1],
      ['draft', 1],
      ['unpaid', 2],
    ]);
    const unpaid = rows.find(({ key }) => key === 'unpaid')!;
    expect(unpaid.sum).toBe(1000 + 600);
    expect(rows[0].sum).toBe(0);
    const link = new URL(unpaid.link, 'http://x');
    expect(link.pathname).toBe('/orders');
    expect(orderCriteriaOf(link.searchParams)).toEqual(rowCriteria('unpaid', DEFAULT_FLOW));
    expect(
      orderRows([], DEFAULT_FLOW, today, { turns: true, prices: true, mine: () => true }),
    ).toEqual([]);
  });

  it('the unpaid row only where prices are seen, and "Đang xử lý" only where the viewer has a turn', () => {
    expect(draw(false).map(({ key }) => key)).not.toContain('unpaid');
    expect(draw(true, false, () => true).map(({ key }) => key)).not.toContain('turn');
    const turn = draw(true, true, (one) => one.state === 'draft').find(({ key }) => key === 'turn');
    expect(turn?.count).toBe(1);
    expect(rowCriteria('turn', DEFAULT_FLOW).status).toEqual([ORDER_TURN]);
    expect(rowCriteria('draft', DEFAULT_FLOW).status).toEqual(['draft']);
  });
});

describe('the rows of "Đơn hàng" of a company that counts what it owes', () => {
  const orders = [
    order({ deliverOn: '2026-12-17' }),
    order({ deliverOn: today }),
    order({ dropped: { day: '2026-12-16' } }),
    order({ deliverOn: '2026-12-17', outside: { how: 'carrier' } }),
  ];
  const draw = (owed: boolean) =>
    orderRows(orders, DEFAULT_FLOW, today, {
      turns: false,
      prices: false,
      mine: () => false,
      owed,
    });

  it('counts a late order with no driver in both rows, each count its own list’s', () => {
    expect(draw(true).map(({ key, count }) => [key, count])).toEqual([
      ['late', 2],
      ['none', 3],
    ]);
    for (const { key, count } of draw(true)) {
      const kept = orders.filter((one) =>
        keepsOrder(one, rowCriteria(key, DEFAULT_FLOW), DEFAULT_FLOW, today, () => false, true),
      );
      expect(kept).toHaveLength(count);
    }
  });

  it('counts as before with the setting off', () => {
    expect(draw(false).map(({ key, count }) => [key, count])).toEqual([['none', 4]]);
  });
});

describe('a driver’s today', () => {
  it('the next note is the late one, the rest follow, the sum is of all still waiting, and the cash is of today’s delivered', () => {
    const late = note({ id: filed('2026-12-16'), day: '2026-12-16', number: 'GH-009', total: 100 });
    const first = note({ number: 'GH-001', total: 200 });
    const second = note({ number: 'GH-002', total: 300 });
    const done = note({ number: 'GH-003', state: 'delivered', total: 700 });
    const day = carriedToday({ earlier: [late], today: [second, first, done] }, today);
    expect(day.next).toBe(late);
    expect(day.rest).toEqual([first, second]);
    expect(day.left).toBe(3);
    expect(day.toCollect).toBe(600);
    expect(day.delivered).toBe(1);
    expect(day.handIn).toBe(700);
    const none = carriedToday({ earlier: [], today: [done] }, today);
    expect(none.next).toBeUndefined();
    expect(none.left).toBe(0);
    expect(carriedToday({ earlier: [], today: [] }, today).handIn).toBe(0);
  });
});

describe('the drivers of today and the days not closed', () => {
  const records = [
    note({ number: 'GH-001', state: 'delivered', total: 300 }),
    note({ number: 'GH-002' }),
    note({ number: 'GH-003', driver: { id: 'b', name: 'Bo' }, state: 'delivered', total: 50 }),
    note({ id: filed('2026-12-17'), day: '2026-12-17', state: 'delivered', total: 90 }),
    note({ id: filed('2026-12-16'), day: '2026-12-16', state: 'waiting' }),
    note({ id: filed('2026-12-15'), day: '2026-12-15', state: 'delivered', total: 10 }),
  ];

  it('a row a driver with their notes, those delivered and the cash, a closed day’s own figure and its close', () => {
    const close = closeOf('b', 999);
    const rows = driversOf(records, today, [close]);
    expect(
      rows.map(({ driver, notes, done, toCollect }) => [driver.id, notes, done, toCollect]),
    ).toEqual([
      ['a', 2, 1, 300],
      ['b', 1, 1, 999],
    ]);
    expect(rows[1].closed).toBe(close);
    expect(rows[0].closed).toBeUndefined();
  });

  it('a driver-day that delivered something and was never closed is open; a closed one, one with nothing delivered and one whose closes are not read are not', () => {
    const open = openDaysOf(records, [
      { day: '2026-12-15', closed: [] },
      { day: '2026-12-16', closed: [] },
      { day: '2026-12-17', closed: [closeOf('a', 90)] },
      { day: '2026-12-14', closed: undefined },
    ]);
    expect(open).toEqual([
      { day: '2026-12-15', driver: { id: 'a', name: 'An' }, toCollect: 10, collects: true },
    ]);
  });
});
