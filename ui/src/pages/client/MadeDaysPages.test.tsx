import { addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished } from 'vitest';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { growingLine, wholeLine, windowFor } from '../../../tests/deliveries';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { ApiError } from '../../api';
import { DAYS_A_BATCH } from '../../copies';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const LAN = 'EMP-0001';
const TUNG = DEMO_DELIVERIES.find((one) => one.driver.code === 'EMP-0005')!.driver;
/** A day nobody delivers on, whose list is the same last 90 days. */
const BRING = new RegExp(DICTIONARIES.en.orders.collectTotal);
const EMPTY = addDays(DEMO_TODAY, 5);
/** The days of the window newest first: the first batch is held, the others come when `rest` says. */
const window = [...windowFor(DEMO_TODAY)].reverse();
const inFirstBatch = (day: string) => window.indexOf(day) < DAYS_A_BATCH;

/** The days after the first batch are held back until they are let go, or fail. */
function held(spied: Spied, original: Api, rest: 'late' | 'failed') {
  let letGo: () => void = () => undefined;
  const late = new Promise<void>((resolve) => (letGo = resolve));
  spied.deliveriesCopy.mockImplementation(async (day, version) => {
    if (!inFirstBatch(day) && rest === 'failed') throw new ApiError(503);
    if (!inFirstBatch(day)) await late;
    return await original.deliveriesCopy(day, version);
  });
  return () => letGo();
}

describe('the office’s deliveries while the days are read five at a time', () => {
  it('a day’s list with one batch held says it is not whole: no “there is none”, and no count nor sum, until the last day is read', async () => {
    let letGo = () => undefined as void;
    const drawn = openApp(deliveriesAddress(EMPTY), {
      as: LAN,
      override: (spied, original) => {
        letGo = held(spied, original, 'late');
      },
    });

    // the line says how far back it is read, as a status; the list is drawn as far as it is read
    const line = await screen.findByRole('status');
    expect(line.textContent).toMatch(growingLine());
    expect(screen.getByLabelText(words.orders.sendDay)).toBeTruthy();
    expect(screen.queryByText(words.orders.noNotes)).toBeNull();
    expect(drawn.api.deliveriesCopy).toHaveBeenCalledTimes(2 * DAYS_A_BATCH);
    expect(screen.queryByText(BRING)).toBeNull();

    letGo();

    expect(await screen.findByText(words.orders.noNotes)).toBeTruthy();
    await wholeLine();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('draws the day’s groups as far as they are read, with no count in a group’s title and no cash to bring back, and draws both when every day is read', async () => {
    atWidth('phone');
    let letGo = () => undefined as void;
    openApp('/deliveries', {
      as: LAN,
      override: (spied, original) => {
        letGo = held(spied, original, 'late');
      },
    });

    const groups = await screen.findAllByRole('heading', { level: 3 });
    // the day's heading says its date alone until every day is read
    expect(groups.map((one) => one.textContent)).toEqual([
      shownDay(DEMO_TODAY, 'en'),
      'Võ Thanh Tùng',
      'Đặng Hoài Nam',
    ]);
    // no count beside a name, and no sum on the close row, until every day is read
    const COUNT = /^\d+ notes/;
    expect(screen.queryByText(COUNT)).toBeNull();
    const closeRows = () => screen.getAllByRole('link', { name: /^Reconcile/ });
    expect(closeRows().length).toBeGreaterThan(0);
    for (const row of closeRows()) expect(row.textContent).not.toContain('VND');

    letGo();
    await wholeLine();
    const count = (code: string) =>
      DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === code).length;
    expect(
      (await screen.findAllByRole('heading', { level: 3 })).map((one) => one.textContent),
    ).toEqual([
      `${shownDay(DEMO_TODAY, 'en')} · ${DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY).length}`,
      'Võ Thanh Tùng',
      'Đặng Hoài Nam',
    ]);
    for (const [name, code] of [
      ['Võ Thanh Tùng', 'EMP-0005'],
      ['Đặng Hoài Nam', 'EMP-0006'],
    ]) {
      expect(
        within(screen.getByRole('region', { name })).getByText(
          words.orders.notesOf.replace('{{n}}', String(count(code))),
        ),
      ).toBeTruthy();
    }
    expect(closeRows().some((row) => row.textContent.includes('VND'))).toBe(true);
  });

  it('stops at a batch that could not be read: the line says so with “Try again”, which reads on', async () => {
    openApp('/deliveries', {
      as: LAN,
      override: (spied, original) => {
        held(spied, original, 'failed');
      },
    });

    expect(
      await screen.findByText(/^Not all loaded: so far only deliveries made from/),
    ).toBeTruthy();
    expect(screen.queryByText(words.orders.noNotes)).toBeNull();
    expect(await screen.findByRole('button', { name: words.common.retry })).toBeTruthy();
  });
});

describe('a driver’s day while the days are read five at a time', () => {
  it('draws the requests read so far and says so, with no cash box and no close before the last batch, and offers both once every day is read', async () => {
    let letGo = () => undefined as void;
    openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, {
      as: LAN,
      override: (spied, original) => {
        letGo = held(spied, original, 'late');
      },
    });

    expect(await screen.findByRole('heading', { name: words.reconcile.open })).toBeTruthy();
    expect(await screen.findByText(new RegExp(`^${TUNG.name} · `))).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toMatch(growingLine());
    // no sum, no count, no cash box, no close, and no “none”
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
    expect(screen.queryByText(words.reconcile.noDelivered)).toBeNull();
    expect(screen.queryByText(words.reconcile.totalNotes.replace('{{n}}', '1'))).toBeNull();

    letGo();

    expect(await screen.findByLabelText(words.reconcile.cash)).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.reconcile.close })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(growingLine())).toBeNull());
  });

  it('says nobody carries anything on the day only once every day is read', async () => {
    let letGo = () => undefined as void;
    openApp(`/deliveries/${DEMO_TODAY}/drivers/${'0'.repeat(26)}`, {
      as: LAN,
      override: (spied, original) => {
        letGo = held(spied, original, 'late');
      },
    });

    expect((await screen.findByRole('status')).textContent).toMatch(growingLine());
    expect(screen.queryByText(words.reconcile.noRequests)).toBeNull();

    letGo();

    expect(await screen.findByText(words.reconcile.noRequests)).toBeTruthy();
  });
});

describe('the phone’s “For you to deliver” while the days are read five at a time', () => {
  it('has no count in its title and says how far it is read, until every day is read', async () => {
    atWidth('phone');
    // a driver who sees the orders too, whose phone lists what is his to deliver above them
    const driver = person('EMP-0005');
    const first = driver.permissions;
    driver.permissions = { 'orders.canView': true, 'deliveries.canView': true };
    onTestFinished(() => {
      driver.permissions = first;
    });
    let letGo = () => undefined as void;
    openApp('/orders', {
      as: 'EMP-0005',
      language: 'vi',
      override: (spied, original) => {
        letGo = held(spied, original, 'late');
      },
    });
    const vi = DICTIONARIES.vi;

    const region = await screen.findByRole('region', {
      name: new RegExp(`^${vi.myDeliveries.toDo}`),
    });
    expect(region.textContent).not.toMatch(/·\s*\d+$/);
    expect(screen.getByRole('status').textContent).toMatch(growingLine('vi'));

    letGo();
    await userEvent.setup().tab();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });
});
