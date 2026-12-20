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
  type OrderCriteria,
} from './orderFilter';

const at = (state: object) => new URLSearchParams({ f: encodeState(state) });
const none: OrderCriteria = {
  q: '',
  page: 1,
  size: 20,
  sort: null,
  status: [],
  day: '',
  urgent: false,
  payment: [],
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
  it('order-marks#3: are the search’s plus s, d and u; what is not set is not written, and a wrong day or a wrong u reads as not set', () => {
    expect(orderCriteriaOf(new URLSearchParams())).toEqual(none);
    const set = { ...none, status: ['confirmed'], day: 'late' as const, urgent: true, q: 'a' };
    const written = orderParamsOf(set);
    expect(orderCriteriaOf(written)).toEqual(set);
    expect(orderStateOf(written)).toEqual({ q: 'a', s: 'confirmed', d: 'late', u: 1 });
    expect(orderParamsOf(none).toString()).toBe('');
    expect(orderCriteriaOf(at({ s: 5, d: 'soon', u: true }))).toEqual(none);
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

  it('order-marks#3: the setup carries the kept list and the three readers', () => {
    const setup = orderSetup(undefined, 'orders');
    expect(setup.list).toBe('orders');
    expect(setup.criteriaOf(new URLSearchParams())).toEqual(none);
    expect(setup.paramsOf(none).toString()).toBe('');
    expect(setup.stateOf(at({ u: 1 }))).toEqual({ u: 1 });
    expect(ORDER_CLEARED).toEqual({ status: [], day: '', urgent: false, payment: [] });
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

  it('order-marks#3: the day filter keeps late, today, tomorrow or no day yet', () => {
    expect(keeps(lateOne, { day: 'late' })).toBe(true);
    expect(keeps(todayOne, { day: 'late' })).toBe(false);
    expect(keeps(todayOne, { day: 'today' })).toBe(true);
    expect(keeps(tomorrowOne, { day: 'today' })).toBe(false);
    expect(keeps(tomorrowOne, { day: 'tomorrow' })).toBe(true);
    expect(keeps(unplanned, { day: 'none' })).toBe(true);
    expect(keeps(todayOne, { day: 'none' })).toBe(false);
    expect(keeps(order('draft'), { day: 'none' })).toBe(false);
    expect(keeps(todayOne, {})).toBe(true);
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
    expect(keepsOrder(wait, { ...criteria, day: 'today' }, DEFAULT_FLOW, today, mine)).toBe(false);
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
});
