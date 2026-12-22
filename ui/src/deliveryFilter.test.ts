import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { writeState } from './addressState';
import {
  DELIVERY_CLEARED,
  deliveryCriteriaOf,
  deliveryParamsOf,
  deliverySetup,
  deliveryStateOf,
  keepsNote,
  NOTE_DAY_KEYS,
} from './deliveryFilter';
import { WALK_IN } from './listChoices';

const none = deliveryCriteriaOf(new URLSearchParams());
const [waiting, delivered] = [
  DEMO_DELIVERIES.find((one) => one.state === 'waiting')!,
  DEMO_DELIVERIES.find((one) => one.state === 'delivered')!,
];
const walkIn = { ...waiting, customer: { walkIn: true as const, name: 'Khách', extra: {} } };

describe('the delivery notes’ criteria', () => {
  it('read nothing from a bare address, and anything not named or named wrongly as not set', () => {
    expect(none).toMatchObject({ q: '', status: [], driver: '', customer: '' });
    expect(deliveryCriteriaOf(new URLSearchParams('f=%25%25'))).toEqual(none);
    const odd = writeState({ s: 7, r: 3, c: ['x'] });
    expect(deliveryCriteriaOf(odd)).toEqual(none);
  });

  it('write and read back the statuses (one as a text, several as a list), the driver and the customer', () => {
    const one = { ...none, status: ['waiting'], driver: 'd-1', customer: WALK_IN };
    expect(deliveryCriteriaOf(deliveryParamsOf(one))).toEqual(one);
    const several = { ...none, q: 'lan', status: ['waiting', 'delivered'] };
    expect(deliveryCriteriaOf(deliveryParamsOf(several))).toEqual(several);
    expect(deliveryParamsOf(none).toString()).toBe('');
    expect(deliveryStateOf(deliveryParamsOf(one))).toEqual({
      s: 'waiting',
      r: 'd-1',
      c: WALK_IN,
    });
  });

  it('a setup carries the days through every write, and "Bỏ lọc" clears the three filters', () => {
    expect(deliverySetup(undefined, 'deliveries').plain).toBe(NOTE_DAY_KEYS);
    expect(DELIVERY_CLEARED).toEqual({ status: [], driver: '', customer: '' });
  });

  it('keeps a note by its status (the flow’s own word of where it stands), its driver and its customer, all at once', () => {
    const keeps = (patch: object) => keepsNote(waiting, { ...none, ...patch }, DEFAULT_FLOW);
    expect(keeps({})).toBe(true);
    expect(keeps({ status: ['waiting', 'cancelled'] })).toBe(true);
    expect(keeps({ status: ['delivered'] })).toBe(false);
    expect(keepsNote(delivered, { ...none, status: ['delivered'] }, DEFAULT_FLOW)).toBe(true);
    expect(keeps({ driver: waiting.driver.id })).toBe(true);
    expect(keeps({ driver: 'other' })).toBe(false);
    expect('id' in waiting.customer && keeps({ customer: waiting.customer.id })).toBe(true);
    expect(keeps({ customer: WALK_IN })).toBe(false);
    expect(keepsNote(walkIn, { ...none, customer: WALK_IN }, DEFAULT_FLOW)).toBe(true);
    expect(keeps({ status: ['waiting'], driver: 'other' })).toBe(false);
  });
});
