import { addDays, type Reconciliation } from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { deliveriesAddress } from '../../parts/DayDeliveries';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = person('EMP-0005');
const NAM = person('EMP-0006');
const YESTERDAY = addDays(DEMO_TODAY, -1);
/** A driver's card's close row or pill. */
const closeOf = (name: string) =>
  screen.queryByRole('link', { name: words.reconcile.openFor.replace('{{name}}', name) });
const card = (name: string) => screen.findByRole(name === '' ? 'main' : 'region', { name });
const press = (name: string) => user.click(screen.getByRole('link', { name }));
const turn = async () => {
  await press('settings');
  await user.click(await screen.findByRole('switch', { name: words.settings.reconcile.switch }));
  await user.click(screen.getByRole('button', { name: words.settings.save }));
  await screen.findByRole('status');
};

/** The line of the day's list after a close refused because the switch went off. */
const offLine = `${words.settings.reconcile.switch}: ${words.settings.reconcile.off}`;

beforeEach(hideByWidthNow);

describe('The root turns reconciling off and on again in Cài đặt › Đối soát', () => {
  it.each([
    ['1280', 'wide'],
    ['390', 'phone'],
  ] as const)(
    'reconcile-toggle#6: at %s off, the notes, the home and a driver’s day show no Đối soát while each note keeps its sum, and on again a day closed before reads closed',
    async (_name, width) => {
      atWidth(width);
      const drawn = openApp('/deliveries', {
        language: 'vi',
        beside: (
          <>
            <Link to="/settings/reconcile">settings</Link>
            <Link to="/deliveries">today</Link>
            <Link to={deliveriesAddress(YESTERDAY)}>yesterday</Link>
            <Link to="/home">home</Link>
            <Link to={`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`}>driverDay</Link>
          </>
        ),
      });
      await card(TUNG.name);
      await waitFor(() => expect(closeOf(TUNG.name)).toBeTruthy());

      await turn();
      const asked = drawn.api.closedDaysCopy.mock.calls.length;

      await press('today');
      const tung = await card(TUNG.name);
      await waitFor(() => expect(tung.textContent).toContain('47.400.000'));
      expect(closeOf(TUNG.name)).toBeNull();
      expect(screen.queryByText(words.reconcile.dayOpen)).toBeNull();

      // the day the data set closed: no row says so either
      await press('yesterday');
      await card(NAM.name);
      expect(closeOf(NAM.name)).toBeNull();
      expect(
        screen.queryByText(words.reconcile.rowClosedAt.split(' {{')[0], { exact: false }),
      ).toBeNull();

      await press('home');
      const row = (await screen.findByText(TUNG.name)).closest<HTMLElement>('a, button')!;
      expect(screen.queryByText(words.reconcile.closedTitle)).toBeNull();
      expect(screen.queryByText(words.home.open)).toBeNull();
      // its row opens the day's notes list, not the driver's day
      await user.click(row);
      await card(TUNG.name);
      expect(screen.queryByRole('heading', { name: words.reconcile.open })).toBeNull();

      // a kept address of a driver's day is the day's list
      await press('driverDay');
      await card(TUNG.name);
      expect(screen.queryByRole('heading', { name: words.reconcile.open })).toBeNull();
      expect(screen.queryByText(offLine)).toBeNull();
      expect(drawn.api.closedDaysCopy.mock.calls.length).toBe(asked);

      // on again: the row is back, and the day closed before reads closed
      await turn();
      await press('yesterday');
      await card(NAM.name);
      await waitFor(() =>
        expect(closeOf(NAM.name)?.textContent).toContain(
          words.reconcile.rowClosedAt.split(' {{')[0],
        ),
      );
    },
    30_000,
  );

  it('reconcile-toggle#6: a driver’s home says all is delivered with the cash to hand in, and asks for no close, though the day was closed before', async () => {
    atWidth('phone');
    const closed = {
      id: TUNG.id,
      day: DEMO_TODAY,
      driver: { id: TUNG.id, code: TUNG.code, name: TUNG.name },
      requests: [],
      closedBy: { id: null, code: null, name: 'root' },
      closedAt: 0,
    } as unknown as Reconciliation;
    const override = (spied: Spied, original: Api) => {
      spied.deliveriesCopy.mockImplementation(async (day, version) => {
        const reply = await original.deliveriesCopy(day, version);
        return !reply.changed
          ? reply
          : {
              ...reply,
              data: {
                ...reply.data,
                records: reply.data.records.map((doc) => ({
                  ...doc,
                  record: { ...doc.record, state: 'delivered', deliveredAt: 0 },
                })),
              },
            };
      });
      spied.closedDaysCopy.mockResolvedValue({
        changed: true,
        version: 'v1',
        data: { records: [{ v: 'c', record: closed }] },
      });
    };
    const off = openApp('/home', {
      as: TUNG.code,
      language: 'vi',
      reconcile: 'off',
      override,
    });
    expect(await screen.findByText(words.home.allDone)).toBeTruthy();
    expect(screen.queryByText(words.reconcile.closedTitle)).toBeNull();
    expect(off.api.closedDaysCopy).not.toHaveBeenCalled();
  });

  it('reconcile-toggle#6: a notes list none of whose days could be read, with reconciling off, tries again without asking for a close', async () => {
    atWidth('wide');
    let down = true;
    const off = openApp('/deliveries', {
      language: 'vi',
      reconcile: 'off',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation((day, version) =>
          down ? Promise.reject(new ApiError(503)) : original.deliveriesCopy(day, version),
        ),
    });
    const retry = await screen.findByRole('button', { name: words.common.retry });
    down = false;
    await user.click(retry);
    await card(TUNG.name);
    expect(off.api.closedDaysCopy).not.toHaveBeenCalled();
  });

  it('the line of a refused close, kept in the address’s history, is drawn only while reconciling reads off', async () => {
    atWidth('wide');
    openApp('/deliveries', {
      language: 'vi',
      beside: (
        <>
          <Link to="/settings/reconcile">settings</Link>
          <Link to="/deliveries" state={{ reconcileOff: true }}>
            kept
          </Link>
        </>
      ),
    });
    await card(TUNG.name);

    // on: a reload or Back brings the state again, and nothing is said of it
    await press('kept');
    await card(TUNG.name);
    expect(screen.queryByText(offLine)).toBeNull();

    await turn();
    await press('kept');
    expect(await screen.findByText(offLine)).toBeTruthy();
  }, 30_000);

  it('a close refused because reconciling went off under the open app reads the settings again, goes to the day’s list and says why', async () => {
    atWidth('wide');
    const drawn = openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, { language: 'vi' });
    await user.type(await screen.findByLabelText(words.reconcile.cash), '47400000');
    // turned off elsewhere: this app holds the settings it opened with
    const doc = await drawn.api.getConfig();
    await drawn.api.saveConfig({ ...doc.config, reconcile: false }, doc.version);
    const read = drawn.api.getConfig.mock.calls.length;

    await user.click(screen.getByRole('button', { name: words.reconcile.close }));
    await user.click(await screen.findByRole('button', { name: words.reconcile.closeConfirm }));

    expect(await screen.findByText(offLine)).toBeTruthy();
    await card(TUNG.name);
    expect(screen.queryByRole('heading', { name: words.reconcile.open })).toBeNull();
    expect(closeOf(TUNG.name)).toBeNull();
    expect(drawn.api.getConfig.mock.calls.length).toBe(read + 1);
  });

  it('a close refused so whose settings cannot be read again keeps the page, saying the close failed', async () => {
    atWidth('wide');
    const drawn = openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, { language: 'vi' });
    await user.type(await screen.findByLabelText(words.reconcile.cash), '47400000');
    const doc = await drawn.api.getConfig();
    await drawn.api.saveConfig({ ...doc.config, reconcile: false }, doc.version);
    drawn.api.getConfig.mockRejectedValueOnce(new ApiError(503));

    await user.click(screen.getByRole('button', { name: words.reconcile.close }));
    await user.click(await screen.findByRole('button', { name: words.reconcile.closeConfirm }));

    expect(await screen.findByText(words.reconcile.failed)).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.reconcile.open })).toBeTruthy();
    expect(screen.queryByText(offLine)).toBeNull();
  });
});
