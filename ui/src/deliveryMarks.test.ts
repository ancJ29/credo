import { describe, expect, it } from 'vitest';
import { heldDays, isLate, isUrgent } from './deliveryMarks';

const given = '2026-12-10';
const id = (day: string) => `D${day.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`;

describe('the marks of a delivery', () => {
  it('order-marks#1: a waiting delivery is late when its day is before today, not on the day or after', () => {
    expect(isLate({ id: id(given), day: '2026-12-17', state: 'waiting' }, '2026-12-18')).toBe(true);
    expect(isLate({ id: id(given), day: '2026-12-18', state: 'waiting' }, '2026-12-18')).toBe(
      false,
    );
    expect(isLate({ id: id(given), day: '2026-12-19' }, '2026-12-18')).toBe(false);
  });

  it('order-marks#1: a link with no state waits; a delivered or cancelled delivery is never late or urgent', () => {
    expect(isLate({ id: id(given), day: '2026-12-01' }, '2026-12-18')).toBe(true);
    expect(isLate({ id: id(given), day: '2026-12-01', state: 'delivered' }, '2026-12-18')).toBe(
      false,
    );
    expect(isUrgent({ state: 'cancelled', order: { urgent: true } })).toBe(false);
  });

  it('order-marks#2: a waiting delivery is urgent when its order was marked urgent, and not otherwise', () => {
    expect(isUrgent({ state: 'waiting', order: { urgent: true } })).toBe(true);
    expect(isUrgent({ order: { urgent: true } })).toBe(true);
    expect(isUrgent({ state: 'waiting', order: {} })).toBe(false);
    expect(isUrgent({ order: {} })).toBe(false);
  });

  it('order-marks#1: no delivery is neither', () => {
    expect(isLate(null, '2026-12-18')).toBe(false);
    expect(isUrgent(null)).toBe(false);
  });
});

describe('the days an order’s goods are held', () => {
  const held = {
    state: 'confirmed',
    request: null,
    goods: 'held' as const,
    lines: [{}] as Parameters<typeof heldDays>[0]['lines'],
    confirmedOn: '2026-12-10',
  };

  it('confirm-first#4: an order confirmed with its goods held and no delivery says how many days from the third on, and not before', () => {
    expect(heldDays(held, '2026-12-12')).toBeNull();
    expect(heldDays(held, '2026-12-13')).toBe(3);
    expect(heldDays(held, '2026-12-18')).toBe(8);
  });

  it('confirm-first#4: says nothing of an order with a delivery, goods not held, no day of its confirm, or not confirmed', () => {
    const today = '2026-12-18';
    expect(heldDays({ ...held, request: { id: 'D' } }, today)).toBeNull();
    expect(heldDays({ ...held, goods: 'out' }, today)).toBeNull();
    // an order with no products holds none, though one may be stored with the word
    expect(heldDays({ ...held, lines: [] }, today)).toBeNull();
    expect(heldDays({ ...held, outside: { how: 'counter' } }, today)).toBeNull();
    expect(heldDays({ ...held, goods: undefined }, today)).toBeNull();
    expect(heldDays({ ...held, confirmedOn: undefined }, today)).toBeNull();
    expect(heldDays({ ...held, state: 'cancelled' }, today)).toBeNull();
  });
});
