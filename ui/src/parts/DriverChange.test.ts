import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { waitingOf } from './DriverChange';

const [one] = DEMO_DELIVERIES;

describe('the notes a driver’s whole day names', () => {
  it('are theirs that still wait, never a delivered, a cancelled or another driver’s', () => {
    const note = (id: string, state: typeof one.state, driver = 'd-1') => ({
      ...one,
      id,
      state,
      driver: { ...one.driver, id: driver },
    });
    const notes = [
      note('a', 'waiting'),
      note('b', 'delivered'),
      note('c', 'cancelled'),
      note('d', 'waiting', 'd-2'),
      note('e', 'waiting'),
    ];
    expect(waitingOf(notes, 'd-1')).toEqual(['a', 'e']);
  });
});
