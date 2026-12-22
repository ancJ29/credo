import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../i18n';
import { noteChoices } from './deliveryFilters';
import { WALK_IN } from '../listChoices';

const t = ((key: string) => key) as Parameters<typeof noteChoices>[3];
const [one, two] = DEMO_DELIVERIES;
const walkIn = { ...one, customer: { walkIn: true as const, name: 'Khách', extra: {} } };

describe('the delivery notes’ choices', () => {
  it('come from the company’s own records: its flow’s statuses of the notes, the drivers and customers the notes name by name order, the walk-in buyers as one choice', () => {
    const choices = noteChoices([one, two, walkIn, walkIn], DEFAULT_FLOW, (key) => `S ${key}`, t);
    expect(choices.status.map(({ value }) => value)).toEqual(
      expect.arrayContaining(['waiting', 'delivered', 'cancelled']),
    );
    expect(choices.status[0].label).toBe(`S ${choices.status[0].value}`);
    const names = (list: { label: string }[]) => list.map(({ label }) => label);
    expect(names(choices.driver)).toEqual(
      [...new Set([one.driver.name, two.driver.name])].sort((a, b) => a.localeCompare(b, 'vi')),
    );
    expect(choices.customer.at(-1)).toEqual({ value: WALK_IN, label: 'orders.walkIn' });
    expect(choices.customer.filter(({ value }) => value === WALK_IN)).toHaveLength(1);
  });

  it('name no walk-in where no note is a walk-in’s, and no choice where no note is read', () => {
    expect(
      noteChoices([one], DEFAULT_FLOW, String, t).customer.some(
        ({ value }) => value === WALK_IN,
      ),
    ).toBe(false);
    const none = noteChoices([], DEFAULT_FLOW, String, t);
    expect([none.driver, none.customer]).toEqual([[], []]);
    expect(DICTIONARIES.vi.notesBar.driver).toBe('Tài xế');
  });
});

describe('the delivery notes’ choices for a chosen record no note names', () => {
  it('keep a chosen driver and customer among the choices, named from the copies where held, “Khách lẻ” for the walk-in', () => {
    const names = {
      driver: (id: string) => (id === 'EMP-9' ? 'Chín' : undefined),
      customer: (id: string) => (id === 'c-9' ? 'Khách chín' : undefined),
    };
    const choices = noteChoices(
      [one],
      DEFAULT_FLOW,
      String,
      t,
      { driver: 'EMP-9', customer: 'c-9' },
      names,
    );
    expect(choices.driver).toContainEqual({ value: 'EMP-9', label: 'Chín' });
    expect(choices.customer).toContainEqual({ value: 'c-9', label: 'Khách chín' });
    const bare = noteChoices([], DEFAULT_FLOW, String, t, { driver: 'EMP-8', customer: WALK_IN });
    expect(bare.driver).toEqual([{ value: 'EMP-8', label: 'EMP-8' }]);
    expect(bare.customer).toEqual([{ value: WALK_IN, label: 'orders.walkIn' }]);
  });
});
