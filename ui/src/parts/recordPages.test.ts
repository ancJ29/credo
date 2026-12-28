import type { Ref } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { recordAddress } from './recordPages';

const ref = (kind: Ref['kind']): Ref => ({ kind, id: 'x1', code: 'X-1', day: '2026-12-24' });

describe('where a history line leads', () => {
  it('is the office’s page of each kind where no right is asked', () => {
    const kinds = ['order', 'delivery', 'driverDay', 'customer', 'product'] as const;
    expect(kinds.map((kind) => recordAddress(ref(kind)))).toEqual([
      '/orders/x1',
      '/deliveries/x1',
      '/deliveries/2026-12-24/drivers/x1',
      '/customers/x1',
      '/products/x1',
    ]);
  });

  it('is a delivery’s own page for one who may not open the office’s, and nothing for one who may open neither', () => {
    expect(recordAddress(ref('delivery'), (right) => right === 'my-deliveries')).toBe(
      '/my-deliveries/x1',
    );
    expect(recordAddress(ref('delivery'), () => false)).toBeUndefined();
    expect(recordAddress(ref('order'), () => false)).toBeUndefined();
  });

  it('is no address on a PC for the page made for a phone, and the office’s as before', () => {
    const own = (right: string) => right === 'my-deliveries';
    expect(recordAddress(ref('delivery'), own, true)).toBeUndefined();
    expect(recordAddress(ref('delivery'), () => true, true)).toBe('/deliveries/x1');
  });

  it('is nothing for a kind a newer release added', () => {
    expect(recordAddress(ref('invoice' as Ref['kind']))).toBeUndefined();
  });
});
