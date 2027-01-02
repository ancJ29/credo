import { phoneShown } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import {
  customerChoices,
  customerKeyOf,
  driverChoices,
  everyChoices,
  peopleChoices,
  WALK_IN,
} from './listChoices';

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
    const vietnamese = ['Em', 'Đào', 'Dung', 'Ân', 'An'].map((name) => ({ id: name, name }));
    expect(driverChoices(vietnamese, '').map(({ label }) => label)).toEqual([
      'An',
      'Ân',
      'Dung',
      'Đào',
      'Em',
    ]);
    // Digits are read one by one, not by their value.
    const numbered = ['Xe 9', 'Xe 10'].map((name) => ({ id: name, name }));
    expect(driverChoices(numbered, '').map(({ label }) => label)).toEqual(['Xe 10', 'Xe 9']);
  });

  it('name the customers the records name by name with “Khách lẻ” last where any is a walk-in buyer or it is chosen, and a chosen one none names as the drivers are', () => {
    const [one] = [named as { id: string; name: string }];
    expect(customerChoices([named, buyer], '', 'Khách lẻ')).toEqual([
      { value: one.id, label: one.name, phone: phoneShown(named.extra['phone'] as string) },
      { value: WALK_IN, label: 'Khách lẻ' },
    ]);
    // the first record read with a phone gives it; a customer with none has no `phone`
    const of = (id: string, phone?: string) => ({ ...named, id, extra: phone ? { phone } : {} });
    expect(
      customerChoices([of('a'), of('a', '0908500001'), of('a', '0908500002'), of('b')], '', ''),
    ).toEqual([
      { value: 'a', label: one.name, phone: '0908-500-001' },
      { value: 'b', label: one.name },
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

describe('everyone a drawer may offer', () => {
  it('names a chosen driver who drives no more by the staff’s copy, and offers no one of a copy not held', () => {
    const employee = { id: 'p-1', name: 'Chín', permissions: {} };
    const staff = {
      setup: { base: { permissions: {} }, departments: [], positions: [] },
      people: [{ employee }],
    } as unknown as Parameters<typeof everyChoices>[0]['staff'];
    const asked = { customers: null, drivers: [], chosen: 'p-1', walkIn: 'Khách lẻ' };
    expect(everyChoices({ ...asked, staff }).driver).toEqual([{ value: 'p-1', label: 'Chín' }]);
    expect(everyChoices({ ...asked, staff: null })).toEqual({
      driver: undefined,
      customer: undefined,
    });
  });
});

describe('a drawer’s choices of people', () => {
  const held = [{ value: 'a', label: 'An' }];
  const every = [...held, { value: 'b', label: 'Bình' }];
  const values = (list: { value: string }[]) => list.map(({ value }) => value);

  it('are those of the days held, and everyone once the draft names other days, the chosen one staying offered', () => {
    expect(values(peopleChoices(held, every, false, ''))).toEqual(['a']);
    expect(values(peopleChoices(held, every, true, ''))).toEqual(['a', 'b']);
    expect(values(peopleChoices(held, every, false, 'b'))).toEqual(['a', 'b']);
  });

  it('give a person who may not read the list no name of the old days but the one chosen', () => {
    const two = [...held, { value: 'c', label: 'Chi' }];
    expect(values(peopleChoices(two, undefined, true, 'c'))).toEqual(['c']);
    expect(peopleChoices(two, undefined, true, '')).toEqual([]);
    expect(values(peopleChoices(two, undefined, false, 'b'))).toEqual(['a', 'c']);
  });
});
