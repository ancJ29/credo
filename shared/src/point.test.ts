import { describe, expect, it } from 'vitest';
import { customerPlaces, deliveryPlaceSchema, type Customer } from './lists';
import {
  firstAs,
  firstRequestSchema,
  filledFrom,
  pointedAs,
  pointRequestSchema,
  sendOrderRequestSchema,
  walkInCopyOf,
  walkInRequestSchema,
  withPlace,
} from './orders';
import { fieldKeyIsReserved } from './fields';
import { pinnedAt, pointOf, pointSchema, samePlace } from './point';

const AT = { lat: 10.86, lng: 106.63 };
const OTHER = { lat: 10.9, lng: 106.7 };
const copy = (extra: Record<string, unknown>) => ({
  walkIn: true as const,
  name: 'Anh Tú',
  extra,
});
const id = '01JGZ8Y5T0000000000000000A';
const record = (extra: Record<string, unknown>) => ({ id, code: 'KH-001', name: 'A', extra });

describe('a point beside an address', () => {
  it('is read whole and in range, else none', () => {
    expect(pointOf({ ...AT, note: 'x' } as object)).toEqual(AT);
    for (const bad of [{}, { lat: 10 }, { lng: 106 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }]) {
      expect(pointOf(bad), JSON.stringify(bad)).toBeUndefined();
    }
    expect(pointOf({ lat: '10', lng: '106' })).toBeUndefined();
    expect(pointSchema.safeParse({ ...AT, more: 1 }).success).toBe(false);
  });

  it('is the same place when the letters match once trimmed, runs of spaces as one and case ignored, the link not compared', () => {
    expect(samePlace({ address: ' 12  Nguyễn   Trãi ' }, { address: '12 nguyễn trãi' })).toBe(true);
    expect(samePlace({ address: '12 Nguyễn Trãi' }, { address: '14 Nguyễn Trãi' })).toBe(false);
  });

  it('stays with a form’s pin only while the address is the one it was confirmed for', () => {
    const pin = { ...AT, address: '12 Nguyễn Trãi' };
    expect(pinnedAt(pin, ' 12 nguyễn  trãi')).toEqual(AT);
    expect(pinnedAt(pin, '14 Nguyễn Trãi')).toBeUndefined();
    expect(pinnedAt(undefined, '12 Nguyễn Trãi')).toBeUndefined();
  });

  it('is refused with one key of the two by every typed address', () => {
    const address = '12 Nguyễn Trãi';
    for (const one of [{ lat: 10 }, { lng: 106 }]) {
      expect(deliveryPlaceSchema.safeParse({ id, address, ...one }).success).toBe(false);
      expect(walkInRequestSchema.safeParse({ name: 'A', address, ...one }).success).toBe(false);
      expect(sendOrderRequestSchema.shape.place.safeParse({ address, ...one }).success).toBe(false);
    }
    expect(sendOrderRequestSchema.shape.place.safeParse({ address, ...AT }).success).toBe(true);
  });

  it('travels with a customer’s places, a point that does not read leaving the address', () => {
    const extra = {
      address: 'Main',
      ...AT,
      addresses: [{ id, address: 'Book', ...OTHER }, { id, address: 'Half', lat: 3 }, null],
    };
    expect(customerPlaces({ extra })).toEqual([
      { address: 'Main', ...AT },
      { id, address: 'Book', ...OTHER },
      { id, address: 'Half' },
    ]);
    expect(customerPlaces({ extra: { address: 'Main', lng: 1 } })).toEqual([{ address: 'Main' }]);
  });

  it('travels through the give’s place, and another address with none leaves none', () => {
    const held = copy({ address: 'Old', mapUrl: 'u', ...AT });
    expect(withPlace(held, { address: 'New', ...OTHER }).extra).toEqual({
      address: 'New',
      ...OTHER,
    });
    expect(withPlace(held, { address: 'New' }).extra).toEqual({ address: 'New' });
    expect(withPlace(held, undefined)).toBe(held);
  });

  it('travels into a walk-in’s copy, only beside an address', () => {
    expect(walkInCopyOf({ name: 'A', address: 'Here', ...AT }).extra).toEqual({
      address: 'Here',
      ...AT,
    });
    expect(walkInCopyOf({ name: 'A', ...AT }).extra).toEqual({});
  });

  it('comes with the address a fill brings, and never beside another', () => {
    const now = record({ address: 'Now', ...OTHER }) as Customer;
    expect(filledFrom(record({ ...AT }) as Customer, now).extra).toEqual({
      address: 'Now',
      ...OTHER,
    });
    expect(
      filledFrom(record({ ...AT }) as Customer, record({ address: 'Now' }) as Customer).extra,
    ).toEqual({ address: 'Now' });
    const held = record({ address: 'Mine' }) as Customer;
    expect(filledFrom(held, now).extra).toEqual({ address: 'Mine' });
  });

  it('is no key a company’s own field may take', () => {
    expect(fieldKeyIsReserved('lat')).toBe(true);
    expect(fieldKeyIsReserved('lng')).toBe(true);
  });
});

describe('a note’s two acts', () => {
  it('marks "Giao trước" and takes it off, the same value being the same note', () => {
    const plain: { first?: true; number: string } = { number: 'GH' };
    const marked = firstAs(plain, true);
    expect(marked).toEqual({ number: 'GH', first: true });
    expect(firstAs(marked, true)).toBe(marked);
    expect(firstAs(plain, false)).toBe(plain);
    expect(firstAs(marked, false)).toEqual({ number: 'GH' });
    expect(firstRequestSchema.safeParse({ version: 'v', first: 'yes' }).success).toBe(false);
  });

  it('sets the point of the note’s address, the same point being the same note', () => {
    const note = { customer: copy({ address: 'Here' }) };
    const pinned = pointedAs(note, AT);
    expect(pinned.customer.extra).toEqual({ address: 'Here', ...AT });
    expect(pointedAs(pinned, AT)).toBe(pinned);
    expect(pointedAs(pinned, { ...AT, lng: 1 }).customer.extra['lng']).toBe(1);
    expect(pointedAs(pinned, { ...AT, lat: 1 }).customer.extra['lat']).toBe(1);
    expect(pointRequestSchema.safeParse({ version: 'v', point: { lat: 1 } }).success).toBe(false);
  });
});
