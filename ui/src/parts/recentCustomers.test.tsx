import type { OrderDoc } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { recentCustomers } from './recentCustomers';

/** An order for a customer of the list, or for a walk-in buyer (`null`): its buyer is all that is read. */
const order = (id: string | null) =>
  ({
    record: { customer: id === null ? { walkIn: true, name: 'Chị Ba', extra: {} } : { id } },
  }) as unknown as OrderDoc;
const listed = (...ids: string[]) => ids.map((id) => ({ id }));

describe('the customers of the newest orders', () => {
  it('are five at most, each once, in the order of the newest order', () => {
    const orders = ['c', 'a', 'c', 'b', 'f', 'e', 'd'].map(order);
    expect(recentCustomers(orders, listed('a', 'b', 'c', 'd', 'e', 'f'))).toEqual([
      'c',
      'a',
      'b',
      'f',
      'e',
    ]);
  });

  it('pass over a walk-in buyer and a customer the list no longer holds', () => {
    const orders = [null, 'gone', 'a', null, 'b'].map(order);
    expect(recentCustomers(orders, listed('a', 'b'))).toEqual(['a', 'b']);
  });

  it('are none with no order held', () => {
    expect(recentCustomers([], listed('a'))).toEqual([]);
  });
});
