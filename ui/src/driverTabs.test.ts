import {
  addDays,
  newFiledId,
  DEFAULT_FLOW,
  type DeliveryRequest,
  type FlowConfig,
} from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import {
  driverTabKeys,
  firstFilled,
  groupOf,
  isWaitingTab,
  NO_FILTER,
  passes,
  tabOf,
  tabRows,
} from './driverTabs';

const base = DEMO_DELIVERIES[0];
const request = (number: string, day: string, state: string, extra = {}): DeliveryRequest =>
  ({ ...base, id: `${day}-${number}`, number, day, state, ...extra }) as DeliveryRequest;
/** A waiting delivery made on `madeOn`; urgent where the person who made its order marked it so (a flag, never a rule on dates). */
const made = (number: string, day: string, madeOn: string, urgent = false) => {
  const one = request(number, day, 'waiting');
  return {
    ...one,
    id: newFiledId('deliveries', madeOn, demoId(900)),
    order: { ...one.order, ...(urgent ? { urgent: true as const } : {}) },
  };
};

describe('the driver’s tabs', () => {
  it('are the waiting stage’s statuses in path order, then delivered, then cancelled; a company’s own are there, and a tab is waiting unless it is a finish', () => {
    expect(driverTabKeys(DEFAULT_FLOW)).toEqual(['waiting', 'delivered', 'cancelled']);
    const own: FlowConfig = {
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        request: {
          statuses: [
            { key: 'picked-up', stage: 'waiting', word: { vi: 'Đang giao', en: 'On its way' } },
          ],
          moves: [['waiting', 'picked-up']],
        },
      },
    };
    expect(driverTabKeys(own)).toEqual(['waiting', 'picked-up', 'delivered', 'cancelled']);
    expect(tabOf(own, { ...request('A', DEMO_TODAY, 'waiting'), status: 'picked-up' })).toBe(
      'picked-up',
    );
    expect(tabOf(own, request('A', DEMO_TODAY, 'delivered'))).toBe('delivered');
    expect(['waiting', 'picked-up'].map(isWaitingTab)).toEqual([true, true]);
    expect(['delivered', 'cancelled'].map(isWaitingTab)).toEqual([false, false]);
  });

  it('open on the first tab that holds a delivery, else the first', () => {
    const keys = ['a', 'b', 'c'];
    expect(firstFilled(keys, (tab) => (tab === 'b' || tab === 'c' ? 1 : 0))).toBe('b');
    expect(firstFilled(keys, () => 0)).toBe('a');
  });
});

describe('what a tab holds', () => {
  const today = DEMO_TODAY;
  it('is, for a waiting tab, every waiting delivery of any day by day and number, and for the others the last seven days, the newest day first', () => {
    const all = [
      request('B', addDays(today, 1), 'waiting'),
      request('A', today, 'waiting'),
      request('C', addDays(today, -3), 'waiting'),
      request('D', addDays(today, -6), 'delivered'),
      request('E', addDays(today, -7), 'delivered'),
      request('F', today, 'delivered'),
      request('H', today, 'delivered'),
      request('G', addDays(today, -1), 'cancelled'),
    ];
    expect(tabRows(DEFAULT_FLOW, all, 'waiting', today).map((one) => one.number)).toEqual([
      'C',
      'A',
      'B',
    ]);
    expect(tabRows(DEFAULT_FLOW, all, 'delivered', today).map((one) => one.number)).toEqual([
      'F',
      'H',
      'D',
    ]);
    expect(tabRows(DEFAULT_FLOW, all, 'cancelled', today).map((one) => one.number)).toEqual(['G']);
  });
});

describe('the order of a tab’s deliveries', () => {
  it('is by day, then number as a number: past 999, and an old code before every new one', () => {
    const today = DEMO_TODAY;
    const all = [
      request('GH-261218-1000', today, 'waiting'),
      request('GH-261218-999', today, 'waiting'),
      request('GH-00041', today, 'waiting'),
      request('GH-261217-005', today, 'delivered'),
      request('GH-261218-002', today, 'delivered'),
    ];
    expect(tabRows(DEFAULT_FLOW, all, 'waiting', today).map((one) => one.number)).toEqual([
      'GH-00041',
      'GH-261218-999',
      'GH-261218-1000',
    ]);
    expect(tabRows(DEFAULT_FLOW, all, 'delivered', today).map((one) => one.number)).toEqual([
      'GH-261217-005',
      'GH-261218-002',
    ]);
  });
});

describe('the groups and the filter', () => {
  const today = DEMO_TODAY;
  it('put a waiting delivery late, today, tomorrow or later, and the filter keeps by day and by urgent', () => {
    const late = made('L', addDays(today, -1), addDays(today, -4));
    const now = made('T', today, today, true);
    const next = made('N', addDays(today, 1), addDays(today, -2));
    const far = made('F', addDays(today, 2), addDays(today, -2));
    expect([late, now, next, far].map((one) => groupOf(one, today))).toEqual([
      'late',
      'today',
      'tomorrow',
      'later',
    ]);
    const keep = (filter: Parameters<typeof passes>[1]) =>
      [late, now, next, far].filter((one) => passes(one, filter, today)).map((one) => one.number);
    expect(keep(NO_FILTER)).toEqual(['L', 'T', 'N', 'F']);
    expect(keep({ day: 'late', urgent: false })).toEqual(['L']);
    expect(keep({ day: 'today', urgent: false })).toEqual(['T']);
    expect(keep({ day: 'tomorrow', urgent: false })).toEqual(['N']);
    expect(keep({ day: 'later', urgent: false })).toEqual(['F']);
    expect(keep({ day: '', urgent: true })).toEqual(['T']);
    expect(keep({ day: 'late', urgent: true })).toEqual([]);
  });
});
