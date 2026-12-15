import { copiesRequestSchema, type HeldCopies, ORDER_LIST_DAYS } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../tests/open';
import { atWidth } from '../tests/width';
import { type Api, createApi } from './api';
import type { KeyValue } from './copies';

/** A browser that keeps nothing yet, and answers each read in a turn of its own, as IndexedDB does. */
function empty(): KeyValue {
  const held = new Map<string, string>();
  const later = <T,>(answer: () => T) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(answer()), 1));
  return {
    get: (key) => later(() => held.get(key)),
    set: (key, value) => later(() => held.set(key, value)),
    del: (key) => later(() => held.delete(key)),
    keys: () => later(() => [...held.keys()]),
  };
}

/** The copies read as the real app reads them, the fake's data answered through one fetch: what each call
 * asked for, in order. */
function overFetch(spied: Spied, original: Api) {
  const calls: HeldCopies[] = [];
  const real = createApi({
    deviceId: () => 'device-0001',
    clientCode: () => 'minh-phat',
    authId: () => 'device-0001.secret',
    operatorAuthId: () => null,
    fetch: async (_path, init) => {
      const { held } = copiesRequestSchema.parse(JSON.parse(init?.body as string));
      calls.push(held);
      const reply = { ...(await original.checkCopies(held)), left: [], failed: [] };
      return new Response(JSON.stringify(reply));
    },
  });
  spied.staffCopy.mockImplementation((version) => real.staffCopy(version));
  spied.customersCopy.mockImplementation((version) => real.customersCopy(version));
  spied.productsCopy.mockImplementation((version) => real.productsCopy(version));
  spied.ordersCopy.mockImplementation((day, version) => real.ordersCopy(day, version));
  spied.deliveriesCopy.mockImplementation((day, version) => real.deliveriesCopy(day, version));
  return calls;
}

/** The app open on a page that reads no copy, by a person who then goes to the orders. */
async function toOrders(as: string, weeks: number) {
  let calls: HeldCopies[] = [];
  const { device } = openApp('/password', {
    as,
    copyStore: empty(),
    beside: <Link to="/orders">to the orders</Link>,
    override: (spied, original) => {
      calls = overFetch(spied, original);
    },
  });
  await screen.findByRole('heading', { level: 2 });
  expect(calls).toEqual([]);
  device.listKeep(person(as).name).write('orderWeeks', { weeks });
  await userEvent.click(screen.getByRole('link', { name: 'to the orders' }));
  const days = () =>
    calls.flatMap((held) => Object.keys(held)).filter((name) => name.startsWith('orders/'));
  await waitFor(() => expect(days()).toHaveLength(weeks * ORDER_LIST_DAYS));
  await screen.findAllByText(/^DH-/);
  // what the orders drawn name is read after them
  await new Promise((resolve) => setTimeout(resolve, 200));
  return calls;
}

describe('the orders opened for the first time, nothing kept on the device', () => {
  // A driver who sees the orders too, whose phone lists what is his to deliver above them.
  const driver = person('EMP-0005');
  const first = driver.permissions;
  beforeEach(() => {
    driver.permissions = { ...first, 'orders.canView': true };
  });
  afterEach(() => {
    driver.permissions = first;
  });

  it.each([
    ['the office, one week', 'EMP-0001', 1, 'wide'],
    ['the office, five weeks', 'EMP-0001', 5, 'wide'],
    ['a driver on a phone, with what is his to deliver, one week', 'EMP-0005', 1, 'phone'],
    ['a driver on a phone, five weeks', 'EMP-0005', 5, 'phone'],
  ] as const)(
    'are read in three calls at most, the deliveries five days a call: %s',
    async (_who, as, weeks, width) => {
      atWidth(width);
      const calls = await toOrders(as, weeks);
      const named = (held: HeldCopies, kind: string) =>
        Object.keys(held).filter((name) => name.startsWith(`${kind}/`));
      // the orders and the lists come in three calls at most, with no deliveries among them but the first batch
      expect(calls.filter((held) => named(held, 'orders').length > 0).length).toBeLessThanOrEqual(
        3,
      );
      // a driver's waiting deliveries are read from the 90 days, five days to a call, newest first
      for (const held of calls) expect(named(held, 'deliveries').length).toBeLessThanOrEqual(5);
      // and no copy is asked for twice
      const names = calls.flatMap((held) => Object.keys(held));
      expect(new Set(names).size).toBe(names.length);
    },
    30_000,
  );
});
