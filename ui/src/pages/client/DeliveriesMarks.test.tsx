import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { madeOn } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
/** The day after the data set's today: the waiting deliveries of its today are late then. */
const NEXT_DAY = '2026-11-05';
const waiting = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.state === 'waiting');
const urgent = waiting.filter((one) => madeOn(one.id) === one.day);
const notUrgent = waiting.filter((one) => madeOn(one.id) !== one.day);

describe('the deliveries’ marks', () => {
  it('order-marks#2: on the day, the table says “Urgent” on a waiting delivery made for the day it was made and nothing late', async () => {
    atWidth('wide');
    openApp(deliveriesAddress(DEMO_TODAY), { as: 'EMP-0001' });
    await screen.findAllByRole('table', {}, SLOW);
    const row = (number: string) =>
      screen.getAllByRole('row').find((one) => within(one).queryByText(number, { exact: true }))!;
    expect(urgent.length).toBeGreaterThan(0);
    for (const one of urgent) {
      expect(within(row(one.number)).getByText(words.orders.urgent)).toBeTruthy();
    }
    for (const one of notUrgent) {
      expect(within(row(one.number)).queryByText(words.orders.urgent)).toBeNull();
    }
    expect(screen.queryByText(words.orders.late)).toBeNull();
  });

  it('order-marks#1: a day later the waiting ones of the day before are late, in the table', async () => {
    atWidth('wide');
    openApp(deliveriesAddress(DEMO_TODAY), { as: 'EMP-0001', today: NEXT_DAY });
    await screen.findAllByRole('table', {}, SLOW);
    expect(screen.getAllByText(words.orders.late)).toHaveLength(waiting.length);
  });

  it('order-marks#1: on a phone each waiting row of the day before carries “Late”, and “Urgent” where it is', async () => {
    atWidth('phone');
    openApp(deliveriesAddress(DEMO_TODAY), { as: 'EMP-0001', today: NEXT_DAY });
    await screen.findAllByText(words.orders.late, {}, SLOW);
    expect(screen.getAllByText(words.orders.late)).toHaveLength(waiting.length);
    expect(screen.getAllByText(words.orders.urgent)).toHaveLength(urgent.length);
  });
});
