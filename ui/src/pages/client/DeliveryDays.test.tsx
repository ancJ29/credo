import { addDays, toCollectOf } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { daysRead, holdRequests, wholeLine, windowFor } from '../../../tests/deliveries';
import { openApp } from '../../../tests/open';
import { encodeState } from '../../../tests/address';
import { boxDays, pickDays } from '../../../tests/typeDay';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { DAYS_A_BATCH } from '../../copies';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';
import type { PageProps } from '../../page';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { deliveriesBack } from './DeliveriesPage';

const words = DICTIONARIES.en;
const LAN = 'EMP-0001';
const FIRST = addDays(DEMO_TODAY, -6);
const week = DEMO_DELIVERIES.filter((one) => one.day >= FIRST && one.day <= DEMO_TODAY);
const weekDays = [...new Set(week.map((one) => one.day))].sort();
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const box = () => screen.findByLabelText(words.orders.sendDay);
const tooMany = (n: number) =>
  words.fields.daysTooMany.replace('{{most}}', '31').replace('{{n}}', String(n));

beforeEach(hideByWidthNow);

describe('the delivery requests of a range of days', () => {
  it('From 768 a range is a card for each day that has requests, oldest first, each table naming the driver, with no “Open day” and no sum; the quick view opens from a number', async () => {
    const drawn = openApp(deliveriesAddress(FIRST, DEMO_TODAY), { as: LAN });

    expect((await box()).textContent).toBe(boxDays(FIRST, DEMO_TODAY));
    await wholeLine();
    expect(weekDays).toHaveLength(7);
    const cards = await screen.findAllByRole('heading', { level: 3 });
    expect(cards.map((one) => one.textContent)).toEqual(weekDays.map((day) => shownDay(day, 'en')));
    // no driver's day, no close, no sum
    expect(screen.queryByRole('link', { name: new RegExp(words.reconcile.open) })).toBeNull();
    expect(screen.queryByText(words.orders.total, { selector: 'td' })).toBeNull();
    const last = weekDays.at(-1)!;
    const table = screen.getByRole('table', { name: shownDay(last, 'en') });
    // the six columns of a code that names its day need room at a tablet's width: the table is drawn in the tight frame
    expect(table.closest('[class*="tight"]')).not.toBeNull();
    const rows = within(table).getAllByRole('row');
    expect([...rows[0].querySelectorAll('th')].map((cell) => cell.textContent)).toEqual([
      words.orders.requestNumber,
      words.orders.driver,
      words.orders.customer,
      words.orders.addressHeading,
      words.orders.orderNumber,
      words.orders.collectTotal,
      words.orders.stateHeading,
    ]);
    const mine = week
      .filter((one) => one.day === last)
      .sort(
        (a, b) => a.driver.code.localeCompare(b.driver.code) || a.number.localeCompare(b.number),
      );
    expect(rows).toHaveLength(mine.length + 1);
    expect([...rows[1].querySelectorAll('td')].slice(0, 6).map((cell) => cell.textContent)).toEqual(
      [
        mine[0].number,
        mine[0].driver.name,
        mine[0].customer.name,
        mine[0].customer.extra['address'],
        mine[0].order.number,
        money(toCollectOf(mine[0])!),
      ],
    );
    // the days read are the range's window, and no closed day is asked for
    expect([...new Set(daysRead(drawn.api))].sort()).toEqual(windowFor(FIRST, DEMO_TODAY));
    expect(drawn.api.closedDaysCopy).not.toHaveBeenCalled();
    // a plain press on a number opens the quick view
    await userEvent.click(within(table).getByRole('link', { name: mine[0].number }));
    expect(
      await screen.findByRole('dialog', {
        name: words.orders.requestTitle.replace('{{number}}', mine[0].number),
      }),
    ).toBeTruthy();
  });

  it('On a phone a range is a group for each day with its count once whole, rows with the total and the driver, and no driver’s day row', async () => {
    atWidth('phone');
    openApp(deliveriesAddress(FIRST, DEMO_TODAY), { as: LAN });

    expect(await screen.findByText(new RegExp(`^${shownDay(FIRST, 'en')}`))).toBeTruthy();
    await wholeLine();
    for (const day of weekDays) {
      const count = week.filter((one) => one.day === day).length;
      expect(screen.getByText(`${shownDay(day, 'en')} · ${count}`)).toBeTruthy();
    }
    const one = week.filter((request) => request.day === DEMO_TODAY)[0];
    expect(
      screen.getAllByText(
        (_, element) =>
          element?.tagName === 'SPAN' &&
          element.textContent ===
            `${one.number} · ${money(toCollectOf(one)!)} · ${one.driver.name}`,
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(words.reconcile.open)).toBeNull();
    expect(screen.queryByText(/^Bring back/)).toBeNull();
  });

  it('On a phone one day stands under a heading written as a range’s, with its count, today and another day alike, over the empty day’s words and the “no match” words too; from 768 there is none', async () => {
    atWidth('phone');
    const headings = () =>
      screen.queryAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    for (const day of [DEMO_TODAY, addDays(DEMO_TODAY, -1), addDays(DEMO_TODAY, 40)]) {
      const count = DEMO_DELIVERIES.filter((one) => one.day === day).length;
      const drawn = openApp(deliveriesAddress(day), { as: LAN });
      await wholeLine();
      // no count of none
      const counted = count > 0 ? ` · ${count}` : '';
      await waitFor(() => expect(headings()[0]).toBe(`${shownDay(day, 'en')}${counted}`));
      drawn.unmount();
    }
    const none = openApp(`/deliveries?day=${DEMO_TODAY}&f=${encodeState({ q: 'zzzz' })}`, {
      as: LAN,
    });
    // a search alone says the words searched
    expect(
      await screen.findByText(words.staff.noMatchSearch.replace('{{q}}', 'zzzz')),
    ).toBeTruthy();
    await waitFor(() => expect(headings()).toEqual([shownDay(DEMO_TODAY, 'en')]));
    none.unmount();

    atWidth('wide');
    openApp(deliveriesAddress(DEMO_TODAY), { as: LAN });
    await wholeLine();
    await screen.findAllByRole('table');
    expect(headings()).not.toContainEqual(expect.stringContaining(shownDay(DEMO_TODAY, 'en')));
  });

  it('On a phone one day’s heading says its date alone until every day is read', async () => {
    atWidth('phone');
    openApp(deliveriesAddress(DEMO_TODAY), {
      as: LAN,
      override: (spied) => holdRequests(spied, []),
    });
    expect(
      await screen.findByRole('heading', { level: 3, name: shownDay(DEMO_TODAY, 'en') }),
    ).toBeTruthy();
  });

  it('takes `day` and `to` from the address, writes them at a pick and drops `to` for one day', async () => {
    const Where = () => <output data-testid="where">{useLocation().search}</output>;
    openApp(deliveriesAddress(FIRST, DEMO_TODAY), { as: LAN, beside: <Where /> });
    const field = await box();
    await pickDays(field, addDays(DEMO_TODAY, -3), DEMO_TODAY, 'en');
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe(
        `?day=${addDays(DEMO_TODAY, -3)}&to=${DEMO_TODAY}`,
      ),
    );
    expect((await box()).textContent).toBe(boxDays(addDays(DEMO_TODAY, -3), DEMO_TODAY));
    await pickDays(await box(), DEMO_TODAY, undefined, 'en');
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(`?day=${DEMO_TODAY}`));
  });

  it('reads a `to` that is no day as that one day', async () => {
    openApp(`/deliveries?day=${DEMO_TODAY}&to=nonsense`, { as: LAN });
    expect((await box()).textContent).toBe(`${words.history.today} · ${boxDays(DEMO_TODAY)}`);
  });

  it('reads a `to` that is not after `day` as that one day', async () => {
    openApp(`/deliveries?day=${DEMO_TODAY}&to=${addDays(DEMO_TODAY, -2)}`, { as: LAN });
    expect((await box()).textContent).toBe(`${words.history.today} · ${boxDays(DEMO_TODAY)}`);
  });

  it('opens a link of more than 31 days on its first day alone, and says why under the box until the next pick', async () => {
    const to = addDays(FIRST, 39);
    const drawn = openApp(deliveriesAddress(FIRST, to), { as: LAN });

    expect((await box()).textContent).toBe(boxDays(FIRST));
    expect(screen.getByText(tooMany(40))).toBeTruthy();
    await wholeLine();
    expect([...new Set(daysRead(drawn.api))].sort()).toEqual(windowFor(FIRST));
    await pickDays(await box(), addDays(FIRST, 1), addDays(FIRST, 2), 'en');
    await waitFor(() => expect(screen.queryByText(tooMany(40))).toBeNull());
  });

  it('says nothing was scheduled in those days only once every day is read', async () => {
    const drawn = openApp(deliveriesAddress(FIRST, DEMO_TODAY), {
      as: LAN,
      override: (spied) => holdRequests(spied, []),
    });
    expect(await box()).toBeTruthy();
    expect(screen.queryByText(words.orders.noRequestsDays)).toBeNull();
    expect(
      await screen.findByText(words.orders.noRequestsDays, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(drawn.api.closedDaysCopy).not.toHaveBeenCalled();
  });

  it('tries the days again from a failed read, without asking for the closed days', async () => {
    const drawn = openApp(deliveriesAddress(FIRST, DEMO_TODAY), {
      as: LAN,
      override: (spied) => {
        for (let day = 0; day < DAYS_A_BATCH; day += 1) {
          spied.deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
        }
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    await wholeLine();
    expect(drawn.api.closedDaysCopy).not.toHaveBeenCalled();
  });

  it('a request opened in a range goes back to the range, and one outside it to its own day', async () => {
    openApp(deliveriesAddress(FIRST, DEMO_TODAY), { as: LAN });
    await wholeLine();
    const mine = week.filter((one) => one.day === DEMO_TODAY)[0];
    const table = screen.getByRole('table', { name: shownDay(DEMO_TODAY, 'en') });
    // the number opens the request's page in a new tab by a press with a modifier; the page is reached by its address here
    await userEvent.click(within(table).getByRole('link', { name: mine.number }));
    await userEvent.click(await screen.findByRole('button', { name: words.parts.openPage }));
    const back = await within(screen.getByRole('main')).findByRole('link', {
      name: words.reconcile.back,
    });
    expect(back.getAttribute('href')).toBe(deliveriesAddress(FIRST, DEMO_TODAY));
    await userEvent.click(back);
    expect((await box()).textContent).toBe(boxDays(FIRST, DEMO_TODAY));
  });

  it('a request opened from one day goes back to that day, the one day keeping no range', async () => {
    openApp(deliveriesAddress(DEMO_TODAY), { as: LAN });
    await wholeLine();
    const mine = week.filter((one) => one.day === DEMO_TODAY)[0];
    // a day's tables have five columns and need no more room
    expect(screen.getAllByRole('table')[0].closest('[class*="tight"]')).toBeNull();
    await userEvent.click(await screen.findByRole('link', { name: mine.number }));
    await userEvent.click(await screen.findByRole('button', { name: words.parts.openPage }));
    const back = await within(screen.getByRole('main')).findByRole('link', {
      name: words.reconcile.back,
    });
    expect(back.getAttribute('href')).toBe(deliveriesAddress(DEMO_TODAY));
  });

  it('goes back to the kept range only where the request’s day is in it, and to the request’s own day for a range that is not readable or not kept', () => {
    const keep = (state: Record<string, unknown> | null) =>
      ({ read: () => state, write: () => undefined }) as unknown as PageProps['lists'];
    const range = { day: '2026-11-01', to: '2026-11-05' };
    expect(deliveriesBack(keep(range), '2026-11-01')).toBe(
      deliveriesAddress('2026-11-01', '2026-11-05'),
    );
    expect(deliveriesBack(keep(range), '2026-11-05')).toBe(
      deliveriesAddress('2026-11-01', '2026-11-05'),
    );
    expect(deliveriesBack(keep(range), '2026-11-06')).toBe(deliveriesAddress('2026-11-06'));
    expect(deliveriesBack(keep(range), '2026-10-31')).toBe(deliveriesAddress('2026-10-31'));
    expect(deliveriesBack(keep({ day: 'x', to: '2026-11-05' }), '2026-11-03')).toBe(
      deliveriesAddress('2026-11-03'),
    );
    expect(deliveriesBack(keep({ day: '2026-11-01' }), '2026-11-03')).toBe(
      deliveriesAddress('2026-11-03'),
    );
    expect(deliveriesBack(keep(null), '2026-11-03')).toBe(deliveriesAddress('2026-11-03'));
    expect(deliveriesBack(undefined, '2026-11-03')).toBe(deliveriesAddress('2026-11-03'));
  });
});
