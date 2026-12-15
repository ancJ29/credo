import { addDays, MADE_DAYS } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { wholeLine } from '../tests/deliveries';
import { openApp } from '../tests/open';
import { atWidth } from '../tests/width';
import { clearCopies, type KeyValue } from './copies';

/** A device whose storage refuses every call, as private mode or a full disk does. */
const refusing: KeyValue = {
  get: () => Promise.reject(new Error('no storage')),
  set: () => Promise.reject(new Error('no storage')),
  del: () => Promise.reject(new Error('no storage')),
  keys: () => Promise.reject(new Error('no storage')),
};

describe('a device whose storage refuses', () => {
  it('clears what it can and says nothing where a removal is refused', async () => {
    const kv: KeyValue = { ...refusing, keys: () => Promise.resolve(['copy/acme/x/staff']) };

    await expect(clearCopies(kv)).resolves.toBeUndefined();
  });

  it('reads the 90 days of deliveries from the service and says the list is whole, and draws the staff’s list, with no word about the storage', async () => {
    atWidth('wide');
    const drawn = openApp('/deliveries', { as: 'EMP-0001', copyStore: refusing });

    await wholeLine();
    expect(drawn.api.deliveriesCopy).toHaveBeenCalledTimes(MADE_DAYS);
    drawn.unmount();

    openApp('/staff', { as: 'EMP-0001', copyStore: refusing });
    expect(await screen.findByText(DEMO_EMPLOYEES[0].name)).toBeTruthy();
    await expect(clearCopies(refusing)).resolves.toBeUndefined();
  }, 30_000);

  it('reads the day whose copy cannot be read from the service, the others coming from the device', async () => {
    const held = new Map<string, string>();
    const lost = addDays(DEMO_TODAY, -3);
    const kv: KeyValue = {
      get: (key) =>
        key.endsWith(`/deliveries/${lost}`)
          ? Promise.reject(new Error('x'))
          : Promise.resolve(held.get(key)),
      set: (key, value) => Promise.resolve(held.set(key, value)),
      del: (key) => Promise.resolve(held.delete(key)),
      keys: () => Promise.resolve([...held.keys()]),
    };
    atWidth('wide');
    const first = openApp('/deliveries', { as: 'EMP-0001', copyStore: kv });
    await wholeLine();
    await waitFor(() => expect(held.size).toBeGreaterThan(MADE_DAYS));
    first.unmount();
    document.body.innerHTML = '';

    const again = openApp('/deliveries', { as: 'EMP-0001', copyStore: kv });
    await wholeLine();

    const read = again.api.deliveriesCopy.mock.calls.map(([day]) => day);
    // the day that could not be read comes from the service; the others from the device
    expect(read).toContain(lost);
    expect(read.length).toBeLessThan(5);
  }, 30_000);
});
