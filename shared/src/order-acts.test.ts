import { describe, expect, it } from 'vitest';
import { DEFAULT_LINE, flowOfLine, type Line } from './line';
import { type ActedOrder, ORDER_ACTS, orderActs } from './order-acts';
import type { Press } from './presses';

const note = {
  id: 'note',
  day: '2026-01-01',
  driver: { id: 'drv', code: 'E-1', name: 'Tài xế' },
} as unknown as NonNullable<ActedOrder['request']>;
const part = [
  { id: 'first', day: '2026-01-01', lines: [{ productId: 'p', quantity: 1 }] },
] as unknown as NonNullable<ActedOrder['delivered']>;
const confirmed = (more: Partial<ActedOrder> = {}): ActedOrder => ({
  state: 'confirmed',
  request: null,
  ...more,
});

describe('the acts an order offers by where it stands', () => {
  it.each<[string, ActedOrder, string[]]>([
    ['a draft', { state: 'draft', request: null }, ['confirm', 'cancel']],
    ['a confirmed order', confirmed(), ['give', 'reopen', 'counter', 'carrier', 'cancel']],
    ['given to a driver', confirmed({ request: note }), ['reopen', 'officeDelivered', 'cancel']],
    [
      'sent with a carrier',
      confirmed({ outside: { how: 'carrier', carrier: 'Xe' } }),
      ['reopen', 'carrierDelivered', 'cancel'],
    ],
    ['its goods out', confirmed({ goods: 'out' }), ['give', 'counter', 'carrier', 'cancel']],
    ['its goods coming back', confirmed({ returning: true }), ['give', 'cancel']],
    ['delivered in part', confirmed({ delivered: part }), ['give', 'cancelRest']],
    [
      'delivered in part, the rest given',
      confirmed({ delivered: part, request: note }),
      ['officeDelivered'],
    ],
    [
      'delivered in part, goods of the rest coming back',
      confirmed({ delivered: part, returning: true }),
      ['give'],
    ],
    ['the rest cancelled', { state: 'fulfilled', request: null, delivered: part }, []],
    ['delivered', { state: 'fulfilled', request: null }, []],
    ['cancelled', { state: 'cancelled', request: null }, []],
  ])('%s', (_, order, offered) => {
    expect([...orderActs(order, () => true)]).toEqual(offered);
  });

  it('offers nothing outside while goods are short, and counts no shortage where the line counts none', () => {
    const word = { vi: 'x', en: 'x' };
    const counting: Line = {
      steps: [
        { key: 'found', word },
        { key: 'short', aside: true, word },
        { key: 'counted', word },
      ],
      count: 'found',
    };
    const count = { short: [{ productId: 'p', quantity: 1 }] } as NonNullable<ActedOrder['count']>;
    const short = confirmed({ count });
    expect([...orderActs(short, () => true, flowOfLine(counting))]).toEqual([
      'give',
      'reopen',
      'cancel',
    ]);
    const all = ['give', 'reopen', 'counter', 'carrier', 'cancel'];
    expect([...orderActs(confirmed(), () => true, flowOfLine(counting))]).toEqual(all);
    expect([...orderActs(short, () => true, flowOfLine(DEFAULT_LINE))]).toEqual(all);
  });

  it('asks each act by its press, and offers none a person may not make', () => {
    expect(Object.entries(ORDER_ACTS).map(([act, { press }]) => [act, press])).toEqual([
      ['confirm', { press: 'confirm' }],
      ['give', { press: 'send' }],
      ['reopen', { press: 'reopen' }],
      ['counter', { press: 'outside', how: 'counter' }],
      ['carrier', { press: 'outside', how: 'carrier' }],
      ['carrierDelivered', { press: 'outsideDone' }],
      ['officeDelivered', { press: 'delivered' }],
      ['cancel', { press: 'cancel' }],
      ['cancelRest', { press: 'cancel' }],
    ]);
    const notTheCounter = (press: Press) => !(press.press === 'outside' && press.how === 'counter');
    expect([...orderActs(confirmed(), notTheCounter)]).toEqual([
      'give',
      'reopen',
      'carrier',
      'cancel',
    ]);
  });
});
