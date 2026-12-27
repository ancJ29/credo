import { describe, expect, it } from 'vitest';
import { OWN_ACTIONS } from './activity';
import { DEMO_DELIVERIES } from './demo';
import { newFiledId } from './ids';
import { KINDS } from './kinds';
import { deliveryRequestSchema } from './orders';
import { PERMISSIONS, type PermissionLayer } from './permissions';
import {
  arrangeRoundRequestSchema,
  mayArrange,
  orderRoundRequestSchema,
  ROUND_KIND,
  roundsCopySchema,
  storedRoundsSchema,
} from './rounds';
import { baseSetup } from './staff';
import { LIST_COPIES, roundRoutes } from './wire';

const ID = '01JGZ8Y5T0000000000000000A';
const NOTE = newFiledId('deliveries', '2026-12-27', ID);
const DAY = { day: '2026-12-27', stops: [NOTE], by: { id: null, name: 'An' }, at: 5 };

describe('a driver’s stored orders', () => {
  it('are read from the store and from a copy, a note named once', () => {
    const data = { records: [{ v: ID, record: { id: ID, days: [{ ...DAY, hand: true }] } }] };
    expect(storedRoundsSchema.parse(data)).toEqual(data);
    expect(roundsCopySchema.safeParse({ changed: true, version: ID, data }).success).toBe(true);
    expect(KINDS.round).toBe(ROUND_KIND);
    expect(LIST_COPIES).toContain('rounds');
  });

  it('are written by the press or by hand', () => {
    expect(arrangeRoundRequestSchema.parse({ over: [1] })).toEqual({ over: [1] });
    const hand = { driver: ID, stops: [NOTE], seen: null };
    expect(orderRoundRequestSchema.parse(hand)).toEqual(hand);
    for (const stops of [[NOTE, NOTE], [ID]]) {
      expect(orderRoundRequestSchema.safeParse({ ...hand, stops }).success).toBe(false);
    }
    expect(roundRoutes.arrange('2026-12-27')).toBe('/api/rounds/2026-12-27/arrange');
    expect(roundRoutes.order('2026-12-27')).toBe('/api/rounds/2026-12-27/order');
    expect(OWN_ACTIONS).toEqual(
      expect.arrayContaining(['delivery.arrange', 'delivery.order', 'delivery.first']),
    );
  });
});

describe('who may arrange', () => {
  const holding = (...rights: (keyof PermissionLayer)[]) => ({
    root: false,
    permissions: Object.fromEntries(rights.map((right) => [right, true])),
  });
  const office = holding('deliveries.canArrange', 'deliveries.canView');
  const driver = holding('deliveries.canArrange', 'deliveries.canDeliver');

  it('lets whoever sees the office’s day arrange any driver’s, or all', () => {
    expect([mayArrange(office, 'me'), mayArrange(office, 'me', 'tai')]).toEqual([true, true]);
    expect(mayArrange({ root: true, permissions: {} }, null)).toBe(true);
  });

  it('lets a driver arrange their own alone', () => {
    expect(mayArrange(driver, 'tai', 'tai')).toBe(true);
    expect([mayArrange(driver, 'tai', 'tu'), mayArrange(driver, 'tai')]).toEqual([false, false]);
    expect(mayArrange(holding('deliveries.canArrange'), 'tai', 'tai')).toBe(false);
  });

  it('lets nobody without the right, which a new company gives to no one', () => {
    const rest = holding(...PERMISSIONS.filter((right) => right !== 'deliveries.canArrange'));
    expect([mayArrange(rest, 'tai'), mayArrange(rest, 'tai', 'tai')]).toEqual([false, false]);
    expect(baseSetup().base!['deliveries.canArrange']).toBe(false);
  });
});

describe('a note stored as delivered first', () => {
  it('is still read, the mark kept', () => {
    const held = { ...DEMO_DELIVERIES[0], first: true };
    expect(deliveryRequestSchema.parse(held)).toEqual(held);
  });
});
