import { describe, expect, it } from 'vitest';
import { newFiledId } from './ids';
import { orderFieldsSentTo, orderFieldsVersion, withoutOrderFields } from './order-fields';

const ORDER = newFiledId('orders', '2026-10-28', '01ARZ3NDEKTSV4RRFFQ69G5FAV');
const order = { id: ORDER, lines: [], extra: { memo: 'x' } };
const viewer = (permissions: object) => ({ root: false, permissions });

describe('who is sent an order’s own values', () => {
  it('is the root and whoever holds any right to orders', () => {
    expect(orderFieldsSentTo({ root: true, permissions: {} })).toBe(true);
    for (const right of ['canView', 'canCreate', 'canEdit', 'canDelete']) {
      expect(orderFieldsSentTo(viewer({ [`orders.${right}`]: true }))).toBe(true);
    }
    expect(orderFieldsSentTo(viewer({ 'deliveries.canDeliver': true }))).toBe(false);
  });

  it('empties them for anybody else in every order, a conflict’s current one among them', () => {
    const answer = { kind: 'conflict', current: { v: '1', record: order }, list: [order] };
    expect(withoutOrderFields(answer, false)).toEqual({
      kind: 'conflict',
      current: { v: '1', record: { ...order, extra: {} } },
      list: [{ ...order, extra: {} }],
    });
    expect(order.extra).toEqual({ memo: 'x' });
    expect(withoutOrderFields(answer, true)).toBe(answer);
  });

  it('leaves what is no order, and an order with none', () => {
    const others = [
      { id: ORDER, lines: [], extra: {} },
      { id: ORDER, extra: { memo: 'x' } },
      { id: 'a customer', lines: [], extra: { phone: '1' } },
      { lines: [], extra: { phone: '1' } },
    ];
    expect(JSON.stringify(withoutOrderFields(others, false))).toBe(JSON.stringify(others));
  });

  it('marks the version of who is not sent them, a day with no write aside', () => {
    expect(orderFieldsVersion('tag', true)).toBe('tag');
    expect(orderFieldsVersion('tag', false)).toBe('tag.f');
    expect(orderFieldsVersion('', false)).toBe('');
  });
});
