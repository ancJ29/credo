import { DEMO_ORDERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { customerChoices, customerKeyOf, driverChoices, WALK_IN } from './listChoices';

const buyer = { walkIn: true as const, name: 'Khách', extra: {} };
const named = DEMO_ORDERS.map(({ customer }) => customer).find((one) => !('walkIn' in one))!;

describe('the choices a list draws from its records', () => {
  it('key a customer by its id, and a walk-in buyer by the one walk-in key', () => {
    expect(customerKeyOf(named)).toBe((named as { id: string }).id);
    expect(customerKeyOf(buyer)).toBe(WALK_IN);
  });

  it('name the drivers the records name by name, a chosen one none names by the staff’s copy where held, else by its key', () => {
    const drivers = [
      { id: 'd-2', name: 'Bình' },
      { id: 'd-1', name: 'An' },
      { id: 'd-2', name: 'Bình' },
    ];
    expect(driverChoices(drivers, '').map(({ label }) => label)).toEqual(['An', 'Bình']);
    expect(driverChoices(drivers, 'd-1')).toHaveLength(2);
    expect(driverChoices(drivers, 'd-9').at(-1)).toEqual({ value: 'd-9', label: 'd-9' });
    expect(
      driverChoices(drivers, 'd-9', () => 'Chín').find(({ value }) => value === 'd-9'),
    ).toEqual({ value: 'd-9', label: 'Chín' });
    expect(driverChoices([], '')).toEqual([]);
  });

  it('name the customers the records name by name with “Khách lẻ” last where any is a walk-in buyer or it is chosen, and a chosen one none names as the drivers are', () => {
    const [one] = [named as { id: string; name: string }];
    expect(customerChoices([named, buyer], '', 'Khách lẻ')).toEqual([
      { value: one.id, label: one.name },
      { value: WALK_IN, label: 'Khách lẻ' },
    ]);
    expect(customerChoices([named], '', 'Khách lẻ').some(({ value }) => value === WALK_IN)).toBe(
      false,
    );
    expect(customerChoices([named], WALK_IN, 'Khách lẻ').at(-1)).toEqual({
      value: WALK_IN,
      label: 'Khách lẻ',
    });
    expect(customerChoices([], 'c-9', 'Khách lẻ')).toEqual([{ value: 'c-9', label: 'c-9' }]);
    expect(customerChoices([], 'c-9', 'Khách lẻ', () => 'Chín')).toEqual([
      { value: 'c-9', label: 'Chín' },
    ]);
    expect(customerChoices([named], one.id, 'Khách lẻ')).toHaveLength(1);
  });
});
