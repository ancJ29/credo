import { describe, expect, it } from 'vitest';
import { OWN_ACTIONS } from './activity';
import { DEMO_DELIVERIES } from './demo';
import { newFiledId } from './ids';
import { KINDS } from './kinds';
import { type DeliveryRequest, deliveryRequestSchema } from './orders';
import { PERMISSIONS, type PermissionLayer } from './permissions';
import {
  changeDayDriverRequestSchema,
  handedRound,
  mayArrange,
  orderRoundRequestSchema,
  ROUND_KIND,
  roundsCopySchema,
  storedRoundsSchema,
  withRoundDay,
} from './rounds';
import { stopsOf } from './round';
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

  it('are written by one call, and an old history line still has its action', () => {
    const hand = { driver: ID, stops: [NOTE], seen: null };
    expect(orderRoundRequestSchema.parse(hand)).toEqual(hand);
    for (const stops of [[NOTE, NOTE], [ID]]) {
      expect(orderRoundRequestSchema.safeParse({ ...hand, stops }).success).toBe(false);
    }
    expect(roundRoutes.order('2026-12-27')).toBe('/api/rounds/2026-12-27/order');
    expect(OWN_ACTIONS).toEqual(
      expect.arrayContaining(['delivery.arrange', 'delivery.order', 'delivery.first']),
    );
  });
});

describe('a write of one driver’s day', () => {
  const note = (id: string, far: number, state = 'waiting') =>
    ({
      id,
      number: id,
      state,
      order: {},
      customer: { extra: { lat: 0, lng: far } },
      deliveredAt: 1,
    }) as unknown as DeliveryRequest;
  const shop = { lat: 0, lng: 0 };
  const mine = [note('a', 2), note('b', 1)];
  const held = (stops: string[], hand?: true) => ({ ...DAY, stops, ...(hand ? { hand } : {}) });

  it('by hand: keeps the delivered in front, drops what no longer waits, and calls it a hand’s where it differs', () => {
    const day = [...mine, note('d', 3, 'delivered'), note('c', 1, 'cancelled')];
    expect(handedRound(day, shop, held(['d', 'a']), ['c', 'a', 'b'], DAY.at)).toEqual({
      stops: ['d', 'a', 'b'],
    });
    expect(handedRound(mine, shop, undefined, ['a', 'b'], null)).toEqual({
      stops: ['a', 'b'],
      hand: true,
    });
    expect(handedRound(mine, shop, held(['a', 'b']), ['a', 'b'], 1)).toBeNull();
    expect(handedRound(mine, shop, held(['a', 'b']), ['b', 'a'], 1)).toBe('moved');
  });

  it('writes nothing for a driver with no note that day, whatever is asked or held', () => {
    expect(handedRound([], shop, undefined, [], null)).toBeNull();
    expect(handedRound([], shop, undefined, ['a'], 7)).toBeNull();
    expect(handedRound([], shop, held(['a']), ['a'], DAY.at)).toBeNull();
  });

  it('keeps the driver’s other days from the day given on', () => {
    const days = ['2026-12-25', '2026-12-27', '2026-12-29'].map((day) => ({ ...DAY, day }));
    expect(withRoundDay(days, DAY, '2026-12-26').map((one) => one.day)).toEqual([
      '2026-12-29',
      '2026-12-27',
    ]);
  });
});

describe('who may sort', () => {
  const holding = (...rights: (keyof PermissionLayer)[]) => ({
    root: false,
    permissions: Object.fromEntries(rights.map((right) => [right, true])),
  });

  it('takes the right and seeing every note, both', () => {
    expect(mayArrange(holding('deliveries.canArrange', 'deliveries.canView'))).toBe(true);
    expect(mayArrange(holding('deliveries.canArrange'))).toBe(false);
    expect(mayArrange(holding('deliveries.canView'))).toBe(false);
  });

  it('lets no driver sort by being one, their own day included', () => {
    expect(mayArrange(holding('deliveries.canArrange', 'deliveries.canDeliver'))).toBe(false);
  });

  it('lets the root, and nobody without the right, which a new company gives to no one', () => {
    expect(mayArrange({ root: true, permissions: {} })).toBe(true);
    const rest = holding(...PERMISSIONS.filter((right) => right !== 'deliveries.canArrange'));
    expect(mayArrange(rest)).toBe(false);
    expect(baseSetup().base!['deliveries.canArrange']).toBe(false);
  });
});

describe('a driver’s day given to another', () => {
  const other = ID.slice(0, -1) + 'B';
  const asked = { driver: ID, to: other, notes: [NOTE] };

  it('names each note once, at least one, and another driver than the one of now', () => {
    expect(changeDayDriverRequestSchema.parse(asked)).toEqual(asked);
    for (const notes of [[], [NOTE, NOTE], ['no']]) {
      expect(changeDayDriverRequestSchema.safeParse({ ...asked, notes }).success).toBe(false);
    }
    expect(changeDayDriverRequestSchema.safeParse({ ...asked, to: ID }).success).toBe(false);
  });

  it('has its own route under the day', () => {
    expect(roundRoutes.driver('2026-12-27')).toBe('/api/rounds/2026-12-27/driver');
  });

  it('keeps the old driver’s numbers with a gap, puts the note after the new driver’s, and gives the number back', () => {
    const note = (n: number, driver: string): DeliveryRequest => ({
      ...DEMO_DELIVERIES[0],
      id: `n${n}`,
      state: 'waiting',
      driver: { ...DEMO_DELIVERIES[0].driver, id: driver },
    });
    const notes = [note(1, 'a'), note(2, 'a'), note(3, 'a'), note(4, 'b')];
    const moved = notes.map((one) =>
      one.id === 'n2' ? { ...one, driver: { ...one.driver, id: 'b' } } : one,
    );
    const day = DEMO_DELIVERIES[0].day;
    const by = { id: null, name: 'An' };
    const rounds = [
      { id: 'a', days: [{ day, stops: ['n1', 'n2', 'n3'], by, at: 1 }] },
      { id: 'b', days: [{ day, stops: ['n4'], by, at: 1 }] },
    ];
    const changed = stopsOf(moved, rounds, day);
    expect(changed.get('n1')).toEqual({ at: 1, stop: 1 });
    expect(changed.get('n3')).toEqual({ at: 3, stop: 3 });
    expect(changed.get('n4')).toEqual({ at: 1, stop: 1 });
    // after the new driver's numbered stops, with no number
    expect(changed.get('n2')).toEqual({ at: 2 });
    expect(stopsOf(notes, rounds, day).get('n2')).toEqual({ at: 2, stop: 2 });
  });
});

describe('a note stored as delivered first', () => {
  it('is still read, the mark kept', () => {
    const held = { ...DEMO_DELIVERIES[0], first: true };
    expect(deliveryRequestSchema.parse(held)).toEqual(held);
  });
});
