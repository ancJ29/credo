import { DEFAULT_FLOW, flowKeySchema, type Order } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { encodeState } from './addressState';
import {
  keepsOrder,
  ORDER_CLEARED,
  orderCriteriaOf,
  orderIsLate,
  orderIsUrgent,
  orderParamsOf,
  orderSetup,
  ORDER_TURN,
  orderStateOf,
  orderWayOf,
  type OrderCriteria,
} from './orderFilter';
import { WALK_IN } from './listChoices';

const at = (state: object) => new URLSearchParams({ f: encodeState(state) });
const none: OrderCriteria = {
  q: '',
  page: 1,
  size: 20,
  sort: null,
  status: [],
  driver: '',
  customer: '',
  way: '',
  late: false,
  none: false,
  urgent: false,
  payment: [],
  ordered: null,
  delivery: null,
  planned: null,
};
const today = '2026-12-18';
const id = (day: string) => `D${day.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`;
/** An order as the filter reads it: its state, the flag a person set for urgent and, where it has a delivery, the day that is for and the day it was given. */
const order = (
  state: string,
  request?: { day: string; given: string },
  status?: string,
  urgent = false,
) =>
  ({
    state,
    ...(status ? { status } : {}),
    ...(urgent ? { urgent: true } : {}),
    request: request ? { id: id(request.given), day: request.day } : null,
  }) as unknown as Order;
const keeps = (one: Order, criteria: Partial<OrderCriteria>) =>
  keepsOrder(one, { ...none, ...criteria }, DEFAULT_FLOW, today);

describe('the orders’ criteria in the address', () => {
  it('order-marks#3: are the search’s plus s, v, c, h, l, n, u, p, o, y and e; what is not set is not written, and a wrong day or a wrong u reads as not set', () => {
    expect(orderCriteriaOf(new URLSearchParams())).toEqual(none);
    const set = { ...none, status: ['confirmed'], late: true, urgent: true, q: 'a' };
    const written = orderParamsOf(set);
    expect(orderCriteriaOf(written)).toEqual(set);
    expect(orderStateOf(written)).toEqual({ q: 'a', s: 'confirmed', l: 1, u: 1 });
    expect(orderParamsOf(none).toString()).toBe('');
    expect(
      orderCriteriaOf(
        at({ s: 5, d: 'soon', u: true, h: 'drone', o: '2026-12-02..2026-12-01', y: 'x' }),
      ),
    ).toEqual(none);
    expect(orderStateOf(new URLSearchParams())).toEqual({});
  });

  it('order-marks#3: one status is written as a text, several as a list, and an old text or a list with odd entries reads back', () => {
    const several = { ...none, status: ['draft', 'confirmed'] };
    const written = orderParamsOf(several);
    expect(orderStateOf(written)).toEqual({ s: ['draft', 'confirmed'] });
    expect(orderCriteriaOf(written).status).toEqual(['draft', 'confirmed']);
    expect(orderStateOf(orderParamsOf({ ...none, status: ['draft'] }))).toEqual({ s: 'draft' });
    expect(orderCriteriaOf(at({ s: 'draft' })).status).toEqual(['draft']);
    expect(orderCriteriaOf(at({ s: ['draft', 3, '', 'fulfilled'] })).status).toEqual([
      'draft',
      'fulfilled',
    ]);
  });

  it('filter-bar: the driver, the customer, the way, the switches and the three ranges are written and read back, and a list of days is no range', () => {
    const range = { day: '2026-12-14', to: '2026-12-20' };
    const set = {
      ...none,
      driver: 'd1',
      customer: WALK_IN,
      way: 'carrier' as const,
      late: true,
      none: true,
      ordered: range,
      delivery: range,
      planned: { day: '2026-12-21', to: '2026-12-21' },
    };
    const written = orderParamsOf(set);
    expect(orderCriteriaOf(written)).toEqual(set);
    expect(orderStateOf(written)).toEqual({
      v: 'd1',
      c: '*walk-in',
      h: 'carrier',
      l: 1,
      n: 1,
      o: '2026-12-14..2026-12-20',
      y: '2026-12-14..2026-12-20',
      e: '2026-12-21..2026-12-21',
    });
    expect(
      orderCriteriaOf(at({ o: '2026-12-14', y: '2026-12-14..2026-12-15..2026-12-16' })),
    ).toEqual(none);
  });

  it('filter-bar: an old link’s d still reads: today and tomorrow as the delivery range of that day (where the day is given), late and none as their switches', () => {
    expect(orderCriteriaOf(at({ d: 'today' }), today).delivery).toEqual({ day: today, to: today });
    expect(orderCriteriaOf(at({ d: 'tomorrow' }), today).delivery).toEqual({
      day: '2026-12-19',
      to: '2026-12-19',
    });
    expect(orderCriteriaOf(at({ d: 'today' })).delivery).toBeNull();
    expect(orderCriteriaOf(at({ d: 'late' })).late).toBe(true);
    expect(orderCriteriaOf(at({ d: 'none' })).none).toBe(true);
    // a newer range wins over an old day, and the state is rewritten in the new keys
    expect(
      orderCriteriaOf(at({ d: 'today', y: '2026-12-01..2026-12-02' }), today).delivery,
    ).toEqual({
      day: '2026-12-01',
      to: '2026-12-02',
    });
    expect(orderStateOf(at({ d: 'tomorrow', u: 1 }), today)).toEqual({
      y: '2026-12-19..2026-12-19',
      u: 1,
    });
    const setup = orderSetup(undefined, 'orders', today);
    expect(setup.criteriaOf(at({ d: 'today' })).delivery).toEqual({ day: today, to: today });
    expect(setup.stateOf(at({ d: 'late' }))).toEqual({ l: 1 });
  });

  it('order-marks#3: the setup carries the kept list and the three readers', () => {
    const setup = orderSetup(undefined, 'orders');
    expect(setup.list).toBe('orders');
    expect(setup.criteriaOf(new URLSearchParams())).toEqual(none);
    expect(setup.paramsOf(none).toString()).toBe('');
    expect(setup.stateOf(at({ u: 1 }))).toEqual({ u: 1 });
    expect(ORDER_CLEARED).toEqual({
      status: [],
      driver: '',
      customer: '',
      way: '',
      late: false,
      none: false,
      urgent: false,
      payment: [],
      ordered: null,
      delivery: null,
      planned: null,
    });
  });
});

describe('the orders a filter keeps', () => {
  const lateOne = order('confirmed', { day: '2026-12-17', given: '2026-12-10' });
  // "Gấp" is the flag a person set, whatever the days: this one is flagged, the late one is not
  const todayOne = order('confirmed', { day: today, given: today }, undefined, true);
  const tomorrowOne = order('confirmed', { day: '2026-12-19', given: today });
  const unplanned = order('confirmed');
  const delivered = order('fulfilled', { day: '2026-12-01', given: '2026-12-01' });
  const deliveredFlagged = order(
    'fulfilled',
    { day: '2026-12-01', given: '2026-12-01' },
    undefined,
    true,
  );

  it('order-marks#1: an order is late only while its delivery waits, and urgent only while it is open and flagged', () => {
    expect(orderIsLate(lateOne, today)).toBe(true);
    expect(orderIsLate(todayOne, today)).toBe(false);
    expect(orderIsLate(delivered, today)).toBe(false);
    expect(orderIsUrgent(todayOne)).toBe(true);
    expect(orderIsUrgent(lateOne)).toBe(false);
    expect(orderIsUrgent(delivered)).toBe(false);
    // a flag stays on a finished order, which is no longer urgent
    expect(orderIsUrgent(deliveredFlagged)).toBe(false);
    expect(orderIsUrgent(unplanned)).toBe(false);
  });

  it('order-marks#3: the switches keep the late ones and the confirmed ones with no delivery note yet', () => {
    expect(keeps(lateOne, { late: true })).toBe(true);
    expect(keeps(todayOne, { late: true })).toBe(false);
    expect(keeps(unplanned, { none: true })).toBe(true);
    expect(keeps(todayOne, { none: true })).toBe(false);
    expect(keeps(order('draft'), { none: true })).toBe(false);
    expect(keeps(todayOne, {})).toBe(true);
  });

  it('filter-bar: the delivery range keeps the orders whose note is on the days, and an order with no note is not kept while it is set', () => {
    const on = (day: string) => ({ day, to: day });
    expect(keeps(todayOne, { delivery: on(today) })).toBe(true);
    expect(keeps(tomorrowOne, { delivery: on(today) })).toBe(false);
    expect(keeps(tomorrowOne, { delivery: { day: today, to: '2026-12-19' } })).toBe(true);
    expect(keeps(unplanned, { delivery: on(today) })).toBe(false);
  });

  it('filter-bar: the ordered range reads the order’s own date, the planned range its planned day', () => {
    const dated = {
      ...order('confirmed'),
      day: today,
      orderedOn: '2026-12-16',
      deliverOn: '2026-12-21',
    } as Order;
    const plain = { ...order('confirmed'), day: today };
    expect(keeps(dated, { ordered: { day: '2026-12-16', to: '2026-12-16' } })).toBe(true);
    expect(keeps(dated, { ordered: { day: today, to: today } })).toBe(false);
    // without its own date an order holds the day it was typed in
    expect(keeps(plain, { ordered: { day: today, to: today } })).toBe(true);
    expect(keeps(dated, { planned: { day: '2026-12-20', to: '2026-12-22' } })).toBe(true);
    expect(keeps(dated, { planned: { day: '2026-12-22', to: '2026-12-22' } })).toBe(false);
    expect(keeps(plain, { planned: { day: '2026-12-20', to: '2026-12-22' } })).toBe(false);
  });

  it('filter-bar: the driver, the customer, the walk-in buyer and the way each keep their orders', () => {
    const driven = {
      ...order('confirmed', { day: today, given: today }),
      request: { id: id(today), day: today, driver: { id: 'd1', name: 'An' } },
      customer: { id: 'c1', name: 'Bình' },
    } as unknown as Order;
    const walk = {
      ...order('confirmed'),
      customer: { walkIn: true, name: 'Lẻ' },
    } as unknown as Order;
    const counter = { ...order('fulfilled'), outside: { how: 'counter' } } as unknown as Order;
    const carrier = {
      ...order('fulfilled'),
      outside: { how: 'carrier', carrier: 'X' },
    } as unknown as Order;
    expect(keeps(driven, { driver: 'd1' })).toBe(true);
    expect(keeps(driven, { driver: 'd2' })).toBe(false);
    expect(keeps(walk, { driver: 'd1' })).toBe(false);
    expect(keeps(driven, { customer: 'c1' })).toBe(true);
    expect(keeps(driven, { customer: WALK_IN })).toBe(false);
    expect(keeps(walk, { customer: WALK_IN })).toBe(true);
    expect(keeps(walk, { customer: 'c1' })).toBe(false);
    expect(orderWayOf(driven)).toBe('company');
    expect(orderWayOf(counter)).toBe('counter');
    expect(orderWayOf(carrier)).toBe('carrier');
    expect(orderWayOf(order('draft'))).toBeNull();
    expect(keeps(driven, { way: 'company' })).toBe(true);
    expect(keeps(counter, { way: 'company' })).toBe(false);
    expect(keeps(counter, { way: 'counter' })).toBe(true);
    expect(keeps(carrier, { way: 'carrier' })).toBe(true);
    expect(keeps(order('draft'), { way: 'carrier' })).toBe(false);
  });

  it('order-marks#3: the urgent filter and the status filter narrow together', () => {
    expect(keeps(todayOne, { urgent: true })).toBe(true);
    expect(keeps(tomorrowOne, { urgent: true })).toBe(false);
    expect(keeps(todayOne, { status: ['confirmed'], urgent: true })).toBe(true);
    expect(keeps(todayOne, { status: ['fulfilled'] })).toBe(false);
    expect(keeps(delivered, { status: ['fulfilled'] })).toBe(true);
  });

  it('order-marks#3: several statuses keep an order that has any one of them', () => {
    const both = { status: ['confirmed', 'fulfilled'] };
    expect(keeps(todayOne, both)).toBe(true);
    expect(keeps(delivered, both)).toBe(true);
    expect(keeps(order('draft'), both)).toBe(false);
  });
});

describe('the orders in a department’s turn', () => {
  const mine = (one: Order) => one.status === 'prepared';
  it('whose-turn#3: the turn choice keeps the orders the viewer’s department holds, whatever their status, and combines with the day', () => {
    const wait = order('confirmed', { day: '2026-12-17', given: '2026-12-17' }, 'prepared');
    const other = order('confirmed', { day: '2026-12-17', given: '2026-12-17' });
    const criteria = { ...none, status: [ORDER_TURN] };
    expect(keepsOrder(wait, criteria, DEFAULT_FLOW, today, mine)).toBe(true);
    expect(keepsOrder(other, criteria, DEFAULT_FLOW, today, mine)).toBe(false);
    expect(keepsOrder(wait, { ...criteria, late: true }, DEFAULT_FLOW, today, mine)).toBe(true);
    expect(keepsOrder(wait, { ...criteria, none: true }, DEFAULT_FLOW, today, mine)).toBe(false);
    // with no one to ask, nothing is the viewer's turn
    expect(keepsOrder(wait, criteria, DEFAULT_FLOW, today)).toBe(false);
    // an ordinary status is read as it always was, `mine` never asked
    expect(keepsOrder(other, { ...none, status: ['confirmed'] }, DEFAULT_FLOW, today, mine)).toBe(
      true,
    );
  });

  it('whose-turn#3: the turn choice beside another status keeps an order either way', () => {
    const wait = order('confirmed', { day: '2026-12-17', given: '2026-12-17' }, 'prepared');
    const done = order('fulfilled');
    const criteria = { ...none, status: [ORDER_TURN, 'fulfilled'] };
    expect(keepsOrder(wait, criteria, DEFAULT_FLOW, today, mine)).toBe(true);
    expect(keepsOrder(done, criteria, DEFAULT_FLOW, today, mine)).toBe(true);
    expect(keepsOrder(order('draft'), criteria, DEFAULT_FLOW, today, mine)).toBe(false);
  });

  it('whose-turn#3: the choice’s value is no status key a company can make', () => {
    expect(flowKeySchema.safeParse(ORDER_TURN).success).toBe(false);
    expect(orderCriteriaOf(orderParamsOf({ ...none, status: [ORDER_TURN] })).status).toEqual([
      ORDER_TURN,
    ]);
  });
});

describe('the orders’ payment filter', () => {
  const paid = (state: string, amount: number, total = 100) =>
    ({
      state,
      total,
      request: null,
      payments: amount === 0 ? undefined : [{ amount }],
    }) as unknown as Order;

  it('is written as p, one state as a text and several as a list, and what is no state reads as not set', () => {
    const one = { ...none, payment: ['partial' as const] };
    expect(orderStateOf(orderParamsOf(one))).toEqual({ p: 'partial' });
    expect(orderCriteriaOf(orderParamsOf(one))).toEqual(one);
    const several = { ...none, payment: ['unpaid' as const, 'paid' as const] };
    expect(orderStateOf(orderParamsOf(several))).toEqual({ p: ['unpaid', 'paid'] });
    expect(orderCriteriaOf(orderParamsOf(several))).toEqual(several);
    expect(orderCriteriaOf(at({ p: ['soon', 'paid', 5] })).payment).toEqual(['paid']);
    expect(orderCriteriaOf(at({ p: 'late' })).payment).toEqual([]);
    expect(ORDER_CLEARED.payment).toEqual([]);
  });

  it('keeps the orders in any state chosen, and never a draft that holds no payment', () => {
    expect(keeps(paid('confirmed', 0), { payment: ['unpaid'] })).toBe(true);
    expect(keeps(paid('confirmed', 40), { payment: ['unpaid'] })).toBe(false);
    expect(keeps(paid('confirmed', 40), { payment: ['partial', 'paid'] })).toBe(true);
    expect(keeps(paid('fulfilled', 100), { payment: ['paid'] })).toBe(true);
    expect(keeps(paid('fulfilled', 100), { payment: ['partial'] })).toBe(false);
    expect(keeps(paid('draft', 0), { payment: ['unpaid'] })).toBe(false);
    expect(keeps(paid('draft', 0), {})).toBe(true);
  });

  it('keeps by the state an order was sent in place of its sums, and never an order sent with none', () => {
    const sent = (paidState?: 'unpaid' | 'partial' | 'paid') =>
      ({
        state: 'draft',
        request: null,
        ...(paidState && { paid: paidState }),
      }) as unknown as Order;
    expect(keeps(sent('partial'), { payment: ['partial'] })).toBe(true);
    expect(keeps(sent('partial'), { payment: ['unpaid', 'paid'] })).toBe(false);
    expect(keeps(sent(), { payment: ['unpaid'] })).toBe(false);
  });
});

describe('the orders a company that counts what it owes calls late (`owedLate`)', () => {
  const past = '2026-12-17';
  const owing = (over: object) =>
    ({ state: 'confirmed', request: null, ...over }) as unknown as Order;
  const filtered = (one: Order, criteria: Partial<OrderCriteria>, owed: boolean) =>
    keepsOrder(one, { ...none, ...criteria }, DEFAULT_FLOW, today, () => false, owed);

  // name, the order, late with the setting on, with no driver with it on, late with it off, with no driver with it off
  it.each([
    ['no note, the day to come or today', owing({ deliverOn: today }), false, true, false, true],
    ['no note, the day passed', owing({ deliverOn: past }), true, true, false, true],
    ['no note, no day', owing({}), false, true, false, true],
    [
      'a note lost, for today or later, the planned day passed',
      owing({ deliverOn: past, dropped: { day: today } }),
      false,
      true,
      false,
      true,
    ],
    ['a note lost, its day passed', owing({ dropped: { day: past } }), true, true, false, true],
    [
      'a note lost before its day was kept',
      owing({ deliverOn: past, dropped: {} }),
      true,
      true,
      false,
      true,
    ],
    [
      'a note waiting, its day passed',
      order('confirmed', { day: past, given: past }),
      true,
      false,
      true,
      false,
    ],
    [
      'a note waiting, for today',
      order('confirmed', { day: today, given: past }),
      false,
      false,
      false,
      false,
    ],
    [
      'sent with a carrier',
      owing({ deliverOn: past, outside: { how: 'carrier' } }),
      false,
      false,
      false,
      true,
    ],
    ['a draft', owing({ state: 'draft', deliverOn: past }), false, false, false, false],
    ['done', owing({ state: 'fulfilled', deliverOn: past }), false, false, false, false],
    ['cancelled', owing({ state: 'cancelled', deliverOn: past }), false, false, false, false],
  ])('%s', (_name, one, late, noDriver, lateOff, noDriverOff) => {
    expect(orderIsLate(one, today, true)).toBe(late);
    expect(filtered(one, { late: true }, true)).toBe(late);
    expect(filtered(one, { none: true }, true)).toBe(noDriver);
    expect(orderIsLate(one, today)).toBe(lateOff);
    expect(filtered(one, { late: true }, false)).toBe(lateOff);
    expect(filtered(one, { none: true }, false)).toBe(noDriverOff);
  });
});
