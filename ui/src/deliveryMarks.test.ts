import { describe, expect, it } from 'vitest';
import { isLate, isUrgent } from './deliveryMarks';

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
    expect(isUrgent({ id: id(given), day: given, state: 'cancelled' })).toBe(false);
  });

  it('order-marks#2: a waiting delivery is urgent when its day is the day it was given, and not otherwise', () => {
    expect(isUrgent({ id: id(given), day: given, state: 'waiting' })).toBe(true);
    expect(isUrgent({ id: id(given), day: given })).toBe(true);
    expect(isUrgent({ id: id(given), day: '2026-12-11' })).toBe(false);
  });

  it('order-marks#1: no delivery is neither', () => {
    expect(isLate(null, '2026-12-18')).toBe(false);
    expect(isUrgent(null)).toBe(false);
  });
});
