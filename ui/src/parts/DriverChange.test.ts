import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PageProps } from '../page';
import type { usePresses } from '../presses';
import { useMayChangeDriver, waitingOf } from './DriverChange';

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

describe('who may change a delivery’s driver', () => {
  const asked = (may: boolean, rights: string[]) => {
    const page = {
      changesDriver: true,
      user: { root: false, permissions: Object.fromEntries(rights.map((one) => [one, true])) },
    } as unknown as PageProps;
    const presses = { may: () => may } as unknown as ReturnType<typeof usePresses>;
    return renderHook(() => useMayChangeDriver(page, presses)).result.current;
  };

  it('is whoever may give, the right to edit orders or not', () => {
    expect(asked(true, ['orders.canView'])).toBe(true);
    expect(asked(false, ['orders.canView', 'orders.canEdit'])).toBe(false);
    expect(asked(true, [])).toBe(false);
  });
});
