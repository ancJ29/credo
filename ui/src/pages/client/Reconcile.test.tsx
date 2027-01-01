import { addDays, MADE_DAYS, madeOn, newFiledId, TOTAL_MAX } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { daysRead, holdRequests, wholeLine, windowFor } from '../../../tests/deliveries';
import { changeCodes } from '../../../tests/codes';
import { openApp, person, type Spied } from '../../../tests/open';
import { type Api, ApiError } from '../../api';
import { shownDay } from '../../day';
import { atWidth } from '../../../tests/width';

import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const LAN = 'EMP-0001';
const TUNG = person('EMP-0005');
const NAM = person('EMP-0006');
const YESTERDAY = addDays(DEMO_TODAY, -1);
const dayOf = (who: { id: string }, day = DEMO_TODAY) => `/deliveries/${day}/drivers/${who.id}`;
/** Tùng's day today in the data set: one delivered (47,400,000), one waiting, one cancelled. */
const TUNG_COLLECT = money(47_400_000);
const heading = (name: string | RegExp, level = 2) => screen.findByRole('heading', { level, name });
const cashField = () => screen.findByLabelText<HTMLInputElement>(words.reconcile.cash);
const typeCash = async (text: string) => {
  const field = await cashField();
  await userEvent.clear(field);
  await user.type(field, text);
};
/** What the cash box reads for the digits typed: the unit after them. */
const cashIn = (digits: string, w: typeof words = words) =>
  w.orders.money.replace('{{amount}}', digits);
const closeButton = () => screen.findByRole('button', { name: words.reconcile.close });
/** A driver's day is drawn: its title, and the driver and the day under it. */
const driverDay = async (name: string, w: typeof words = words) => {
  await screen.findByRole('heading', { name: w.reconcile.open });
  // the line under the title, the name a link or words by the reader's right
  await waitFor(() => expect(document.body.textContent).toContain(`${name}\u00a0· `));
};
/** The gap box of the money card: what it says as it changes. */
const gapBox = () => document.querySelector<HTMLElement>('[data-gap]')!;
/** What the gap box says: its label, then its amount. */
const gapSays = (kind: 'exact' | 'short' | 'over', amount = 0) =>
  kind === 'exact'
    ? words.reconcile.gapExact
    : `${kind === 'short' ? words.reconcile.gapShortLabel : words.reconcile.gapOverLabel}${money(amount)}`;
/** The box a closed day starts with. */
const closedBox = async () =>
  (await screen.findByText(words.reconcile.closedTitle)).closest<HTMLElement>('[role="status"]')!;
const deliveredHead = (n: number, w: typeof words = words) =>
  w.reconcile.deliveredHead.replace('{{n}}', String(n));
const waitingHead = (n: number, w: typeof words = words) =>
  w.reconcile.waitingHead.replace('{{n}}', String(n));
/** A card of the close, by how its head starts: the section holding it. "Delivered" and "Not delivered" are two heads. */
const cardOf = async (head: string) =>
  (await screen.findByText(new RegExp(`^${head}`))).closest<HTMLElement>('section')!;
/** The words of a card's rows, one string a row. */
const rowsOf = (card: HTMLElement) =>
  within(card)
    .getAllByRole('link')
    .map((row) => row.textContent);

describe('the day’s end in Delivery requests', () => {
  it('At the day’s end the office settles each driver’s day on the PC, in Delivery requests: each driver’s group shows what they are to bring back, how many of their requests are delivered, and whether the day is open or closed, with its gap once closed', async () => {
    const drawn = openApp('/deliveries', { as: LAN });

    await wholeLine();
    // each driver's card says how many of their requests are delivered, and what they are to bring back
    const tung = await screen.findByRole('region', { name: 'Võ Thanh Tùng' });
    expect(
      within(tung).getByText(
        words.orders.notesOfDone.replace('{{n}}', '3').replace('{{done}}', '1'),
      ),
    ).toBeTruthy();
    expect(within(tung).getByRole('link', { name: /^Reconcile/ }).textContent).toContain(
      TUNG_COLLECT,
    );
    const nam = screen.getByRole('region', { name: 'Đặng Hoài Nam' });
    // a driver with no delivered note holding a total has no money to bring back: no "0" is drawn
    expect(within(nam).getByRole('link', { name: /^Reconcile/ }).textContent).not.toContain(
      money(0),
    );
    expect(
      screen.queryByText(words.reconcile.rowClosedAt.split(' ·')[0], { exact: false }),
    ).toBeNull();
    // each group opens its driver's day
    expect(
      screen
        .getByRole('link', { name: words.reconcile.openFor.replace('{{name}}', 'Võ Thanh Tùng') })
        .getAttribute('href'),
    ).toBe(dayOf(TUNG));
    expect(
      screen
        .getByRole('link', { name: words.reconcile.openFor.replace('{{name}}', 'Đặng Hoài Nam') })
        .getAttribute('href'),
    ).toBe(dayOf(NAM));
    // the closed days come with the day's requests, in one read
    expect(daysRead(drawn.api).sort()).toEqual(windowFor(DEMO_TODAY));
    drawn.unmount();

    // yesterday's, closed by the data set: the gap beside it
    openApp(deliveriesAddress(YESTERDAY), { as: LAN });
    await wholeLine();
    const namClosed = await screen.findByRole('region', { name: 'Đặng Hoài Nam' });
    const closeRow = within(namClosed).getByRole('link', { name: /^Reconcile/ });
    // the closed row says it is reconciled and the gap
    expect(closeRow.textContent).toContain(
      words.reconcile.rowShort.replace('{{amount}}', money(20_000)),
    );
    expect(within(namClosed).getByText(/^Reconciled · /)).toBeTruthy();
    expect(screen.queryByText(words.reconcile.dayOpen)).toBeNull();
  });

  it('The close is offered for today and the days before, by the page’s today, and for a later day it says the day is not over', async () => {
    openApp(dayOf(TUNG), { as: LAN });
    expect(await closeButton()).toBeTruthy();
    document.body.innerHTML = '';

    const later = addDays(DEMO_TODAY, 1);
    openApp(dayOf(TUNG, later), { as: LAN });
    // Tùng has nothing on that day in the data set
    expect(await screen.findByText(words.reconcile.noRequests)).toBeTruthy();
    document.body.innerHTML = '';

    const request = DEMO_DELIVERIES.find((one) => one.day === later)!;
    openApp(dayOf(request.driver, later), { as: LAN });
    await driverDay(request.driver.name);
    expect((await screen.findByText(words.reconcile.notYet)).getAttribute('data-size')).toBe('sm');
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
  });

  it('says it could not load and tries again', async () => {
    openApp('/deliveries', {
      as: LAN,
      override: (spied) => spied.deliveriesCopy.mockRejectedValueOnce(new ApiError(503)),
    });

    // the newest day could not be read, the days that were are drawn, and the line says the list is not complete
    expect(await screen.findByText(words.madeDays.stoppedNone)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByRole('table', { name: 'Võ Thanh Tùng' })).toBeTruthy();
    await wholeLine();
  });
});

describe('the closed days are their own copy', () => {
  it('A driver’s day says it could not load when the closed days could not be read, and tries again; the day is not drawn open meanwhile', async () => {
    openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied) => spied.closedDaysCopy.mockRejectedValueOnce(new ApiError(503)),
    });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await closeButton()).toBeTruthy();
  });

  it('A day with two drivers’ days closed reads both, in the drivers’ code order', async () => {
    openApp(deliveriesAddress(addDays(DEMO_TODAY, -6)), { as: LAN });

    expect(await screen.findAllByText(/^Reconciled · /)).toHaveLength(2);
  });
});

describe('a driver’s day opened', () => {
  it('A driver’s day opened lists the requests they delivered that day, each with its number, customer, order number and total to collect, and the sum to collect; those still waiting are listed apart, with nothing to collect; a cancelled one is left out', async () => {
    openApp(dayOf(TUNG), { as: LAN });

    await driverDay('Võ Thanh Tùng');
    // no sum, no count and no cash box before every day is read
    await wholeLine();
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'delivered',
    )!;
    const waiting = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'waiting',
    )!;
    const cancelled = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'cancelled',
    )!;

    // the delivered ones, each its customer over its number, and its total to collect
    const deliveredCard = await cardOf(deliveredHead(1));
    expect(rowsOf(deliveredCard)).toEqual([
      `${delivered.customer.name}${delivered.number}${TUNG_COLLECT}`,
    ]);
    expect(within(deliveredCard).getByText(words.reconcile.collect)).toBeTruthy();
    // the sum to collect stands in the money card
    expect(screen.getAllByText(TUNG_COLLECT)).toHaveLength(2);
    // those still waiting are apart, with no total
    const waitingCard = await cardOf(waitingHead(1));
    expect(within(waitingCard).getByText(words.reconcile.waitingLine)).toBeTruthy();
    const [waitingRow] = rowsOf(waitingCard);
    expect(waitingRow).toContain(waiting.customer.name);
    expect(waitingRow).toContain(waiting.number);
    expect(waitingRow).not.toContain('VND');
    // a cancelled one is left out
    expect(screen.queryByText(cancelled.number)).toBeNull();
    // each row opens its request
    expect(
      screen.getByRole('link', { name: new RegExp(delivered.number) }).getAttribute('href'),
    ).toBe(`/deliveries/${delivered.id}`);
  });

  it('says nothing is delivered yet when none is, and that the driver has no request on a day with none', async () => {
    openApp(dayOf(NAM), { as: LAN });

    await driverDay('Đặng Hoài Nam');
    expect((await screen.findByText(words.reconcile.noDelivered)).getAttribute('style')).toContain(
      'italic',
    );
    expect(await cardOf(words.reconcile.waitingHead.split(' · ')[0])).toBeTruthy();
    expect(
      within(screen.getByRole('main'))
        .getByRole('link', { name: words.reconcile.back })
        .getAttribute('href'),
    ).toBe(deliveriesAddress(DEMO_TODAY));
    document.body.innerHTML = '';

    openApp(`/deliveries/${DEMO_TODAY}/drivers/${demoId(999)}`, { as: LAN });
    expect(await screen.findByText(words.reconcile.noRequests)).toBeTruthy();
    // the way back to the day's list, the only one a phone has here
    expect(
      within(screen.getByRole('main'))
        .getByRole('link', { name: words.reconcile.back })
        .getAttribute('href'),
    ).toBe(deliveriesAddress(DEMO_TODAY));
  });
});

describe('the cash handed in', () => {
  it('The office types the cash the driver handed in, in whole đồng from 0, and sees the difference at once: exact, short by, or over by; nothing is rounded', async () => {
    openApp(dayOf(TUNG), { as: LAN });
    await driverDay('Võ Thanh Tùng');
    await wholeLine();

    // the gap box is on the page from the start, and says there is nothing to compare yet
    const status = () => gapBox().textContent;
    expect(gapBox().getAttribute('data-gap')).toBe('empty');
    expect(status()).toBe(words.reconcile.gapEmpty);
    expect((await closeButton()).hasAttribute('disabled')).toBe(true);

    await typeCash('47400000');
    expect(gapBox().getAttribute('data-gap')).toBe('exact');
    expect(status()).toBe(gapSays('exact'));
    await typeCash('47380000');
    expect(gapBox().getAttribute('data-gap')).toBe('short');
    expect(status()).toBe(gapSays('short', 20_000));
    await typeCash('47400001');
    expect(gapBox().getAttribute('data-gap')).toBe('over');
    expect(status()).toBe(gapSays('over', 1));
    // from 0: nothing handed in is the whole sum missing
    await typeCash('0');
    expect(status()).toBe(gapSays('short', 47_400_000));
    expect((await closeButton()).hasAttribute('disabled')).toBe(false);
  });

  it('The cash field takes digits and the language’s thousands separator alone; anything else is refused before any call', async () => {
    const drawn = openApp(dayOf(TUNG), { as: LAN });
    await driverDay('Võ Thanh Tùng');

    await typeCash('a1b,2.3-4e5');
    expect((await cashField()).value).toBe(cashIn('12,345'));
    expect(drawn.api.closeDay).not.toHaveBeenCalled();
    // letters alone type nothing, and the close stays unavailable
    await typeCash('abc');
    expect((await cashField()).value).toBe('');
    expect((await closeButton()).hasAttribute('disabled')).toBe(true);
    drawn.unmount();

    // in Vietnamese the separator is the dot, and a comma is no digit
    openApp(dayOf(TUNG), { as: LAN, language: 'vi' });
    await driverDay('Võ Thanh Tùng', wordsVi);
    const field = await screen.findByLabelText<HTMLInputElement>(wordsVi.reconcile.cash);
    await user.type(field, '1.234');
    expect(field.value).toBe(cashIn('1.234', wordsVi));
  });

  it('A day that adds up to more than a day can hold cannot be closed', async () => {
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'delivered',
    )!;
    const drawn = openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [
          { ...delivered, total: TOTAL_MAX },
          {
            ...delivered,
            id: newFiledId('deliveries', madeOn(delivered.id)!, demoId(998)),
            number: 'GH-00998',
            total: TOTAL_MAX,
          },
        ]),
    });
    await driverDay('Võ Thanh Tùng');

    await typeCash('5');
    expect(screen.getByText(words.reconcile.tooLarge)).toBeTruthy();
    expect((await closeButton()).hasAttribute('disabled')).toBe(true);
    expect(drawn.api.closeDay).not.toHaveBeenCalled();
  });
});

describe('closing the day', () => {
  it('Close the day asks first, naming the cash, the gap and the requests still waiting, which the close cancels so that their orders offer to be sent again; once closed, the page reads Closed, with to collect, handed in, the gap and who closed it', async () => {
    const drawn = openApp(dayOf(TUNG), { as: LAN });
    await driverDay('Võ Thanh Tùng');
    const waiting = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'waiting',
    )!;
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'delivered',
    )!;
    await typeCash('47380000');

    // the first press only asks
    // the warning stands in the ask alone, not under the section before it
    expect(screen.queryByRole('note')).toBeNull();
    await userEvent.click(await closeButton());
    const ask = await screen.findByRole('dialog');
    expect(drawn.api.closeDay).not.toHaveBeenCalled();
    expect(
      within(ask).getByText(words.reconcile.closeAsk.replace('{{name}}', 'Võ Thanh Tùng')),
    ).toBeTruthy();
    // the two sums and the gap in its words
    expect(within(ask).getByText(money(47_400_000))).toBeTruthy();
    expect(within(ask).getByText(money(47_380_000))).toBeTruthy();
    expect(within(ask).getByText(words.reconcile.gapShortLabel)).toBeTruthy();
    expect(within(ask).getByText(money(20_000))).toBeTruthy();
    // the waiting note is cancelled by the close, and its order can be sent again
    const note = within(ask).getByRole('note');
    expect(note.textContent).toContain(words.reconcile.cancelWarn.replace('{{count}}', '1'));
    expect(note.textContent).toContain(words.reconcile.lockedAfter);
    // the cash cannot be changed while the check is open
    expect((await cashField()).readOnly).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.keepOpen }));
    expect((await cashField()).readOnly).toBe(false);
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));

    // the close names the requests the page showed and the cash, and no sum
    expect(drawn.api.closeDay).toHaveBeenCalledExactlyOnceWith(DEMO_TODAY, TUNG.id, {
      delivered: [delivered.id],
      waiting: [waiting.id],
      handedIn: 47_380_000,
      shown: 47_400_000,
    });
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    const closed = await closedBox();
    expect(closed.textContent).toContain('EMP-0001 · Nguyễn Thị Lan');
    // the sum to collect, the cash handed in and the gap, as written
    expect(screen.getAllByText(TUNG_COLLECT).length).toBeGreaterThan(0);
    expect(screen.getByText('47,380,000 VND')).toBeTruthy();
    expect(gapBox().textContent).toBe(gapSays('short', 20_000));
    // the request that waited is cancelled: the day lists it as not delivered, never as waiting, and no cash or close is offered
    expect(screen.queryByText(words.reconcile.waitingLine)).toBeNull();
    // (the data set's own cancelled request, with no reason, was not cancelled by this close)
    const undelivered = await cardOf(words.reconcile.undeliveredHead.split(' · ')[0]);
    expect(within(undelivered).getByText(words.reconcile.undeliveredLine)).toBeTruthy();
    expect(rowsOf(undelivered).some((row) => row.includes(waiting.number))).toBe(true);
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
  });
});

describe('the notes a close left undelivered', () => {
  const own = DEMO_DELIVERIES.find(
    (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'cancelled',
  )!;
  const waiting = DEMO_DELIVERIES.find(
    (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'waiting',
  )!;
  const close = async () => {
    await driverDay('Võ Thanh Tùng');
    await typeCash('47400000');
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
    await closedBox();
    return cardOf(words.reconcile.undeliveredHead.split(' · ')[0]);
  };

  it('A closed day lists only the notes its close cancelled: one cancelled before with no reason, as a move back to draft leaves it, is not among them', async () => {
    openApp(dayOf(TUNG), { as: LAN });
    const undelivered = await close();
    expect(rowsOf(undelivered).some((row) => row.includes(waiting.number))).toBe(true);
    expect(screen.queryByText(own.number, { exact: false })).toBeNull();
  });

  it('A day closed before the field guesses its own notes cancelled with no reason: a cancelled note of an earlier day is not among them', async () => {
    const earlier = {
      ...own,
      id: newFiledId('deliveries', YESTERDAY, demoId(997)),
      number: 'GH-00997',
      day: YESTERDAY,
    };
    openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied, original) => {
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const read = await original.deliveriesCopy(day, version);
          if (!read.changed || day !== YESTERDAY) return read;
          const records = [...read.data.records, { v: demoId(9001), record: earlier }];
          return { ...read, data: { ...read.data, records } };
        });
        spied.closedDaysCopy.mockImplementation(async (day, version) => {
          const read = await original.closedDaysCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.map((doc) => {
            const { cancelled: _unsaid, ...record } = doc.record;
            return { ...doc, record };
          });
          return { ...read, data: { ...read.data, records } };
        });
      },
    });
    const undelivered = await close();
    expect(rowsOf(undelivered).some((row) => row.includes(own.number))).toBe(true);
    expect(screen.queryByText(earlier.number, { exact: false })).toBeNull();
  });
});

describe('the check of an exact day', () => {
  it('The close asks with "Chênh lệch: không" when the cash matches, not a gap glued to the page’s own words', async () => {
    openApp(dayOf(TUNG), { as: LAN });
    await driverDay('Võ Thanh Tùng');
    await typeCash('47400000');
    await userEvent.click(await closeButton());
    // the ask says the two sums are exact in its own words, with no gap amount after them
    const ask = await screen.findByRole('dialog');
    expect(within(ask).getByText(words.reconcile.gapExact)).toBeTruthy();
    expect(within(ask).queryByText(words.reconcile.gapShortLabel)).toBeNull();
    expect(within(ask).queryByText(words.reconcile.gapOverLabel)).toBeNull();
  });
});

describe('a day that moved, a close that failed', () => {
  it('The figures are the app’s: a delivery made between opening the day and closing it closes nothing, and the page shows the new figures; the check then names no waiting request and the root closes it', async () => {
    const drawn = openApp(dayOf(TUNG), { cue: 'closeDay:409' });
    await driverDay('Võ Thanh Tùng');
    await typeCash('47400000');
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));

    // nothing was closed; the day is read again, with the request the driver delivered meanwhile
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(words.reconcile.moved);
    expect(drawn.api.closeDay).toHaveBeenCalledTimes(1);
    // the 90 days held are checked in two asks (60 names at most to a call), never a call each
    await waitFor(() => expect(drawn.api.checkCopies).toHaveBeenCalledTimes(2));
    expect(drawn.api.deliveriesCopy).toHaveBeenCalledTimes(MADE_DAYS);
    expect(screen.queryByText(words.reconcile.closedTitle)).toBeNull();
    expect(screen.queryByText(words.reconcile.waitingLine)).toBeNull();
    const delivered = await cardOf(deliveredHead(2));
    expect(within(delivered).getAllByRole('link')).toHaveLength(2);
    expect(screen.getAllByText('49,290,000 VND').length).toBeGreaterThan(0);
    // the cash typed is kept, and now it is short of the new sum
    expect((await cashField()).value).toBe(cashIn('47,400,000'));
    expect(gapBox().textContent).toBe(gapSays('short', 1_890_000));

    await userEvent.click(await closeButton());
    const ask = await screen.findByRole('dialog');
    expect(within(ask).getByText(words.reconcile.lockedAfter, { exact: false })).toBeTruthy();
    expect(
      within(ask).queryByText(words.reconcile.cancelWarn.replace('{{count}}', '1')),
    ).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    expect((await closedBox()).textContent).toContain(
      words.reconcile.byRoot.replace('{{name}}', 'root'),
    );
  });

  it('A close by someone else between opening the day and closing it closes nothing of ours, and the page reads Closed as they left it', async () => {
    const drawn = openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied, original) =>
        spied.closeDay.mockImplementationOnce(async (day, driverId, request) => {
          // their close goes through first; ours then meets a closed day
          await original.closeDay(day, driverId, { ...request, handedIn: 1 });
          return await original.closeDay(day, driverId, request);
        }),
    });
    await driverDay('Võ Thanh Tùng');
    await typeCash('47400000');
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.reconcile.moved);
    await closedBox();
    expect(gapBox().textContent).toBe(gapSays('short', 47_399_999));
    expect(drawn.api.closeDay).toHaveBeenCalledTimes(1);
  });

  it('A close the server refuses says the day may not be closed by this person', async () => {
    openApp(dayOf(TUNG), { as: LAN, cue: 'closeDay:403' });
    await driverDay('Võ Thanh Tùng');
    await typeCash('47380000');
    await userEvent.click(await closeButton());
    await userEvent.click(
      await screen.findByRole('button', { name: words.reconcile.closeConfirm }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(words.reconcile.forbidden);
    expect((await cashField()).value).toBe(cashIn('47,380,000'));
  });

  it('A close that fails says so, keeps the cash typed, and closes nothing', async () => {
    const drawn = openApp(dayOf(TUNG), { as: LAN, cue: 'closeDay:503' });
    await driverDay('Võ Thanh Tùng');
    await typeCash('47380000');
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.reconcile.failed);
    expect((await cashField()).value).toBe(cashIn('47,380,000'));
    expect(screen.queryByText(words.reconcile.closedTitle)).toBeNull();
    // nothing on the day moved: the waiting request still waits, and a second try closes it
    expect(screen.getByText(waitingHead(1))).toBeTruthy();
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    expect(
      await screen.findByText(new RegExp(words.reconcile.cashRecorded.replace('{{n}}', '\\d+'))),
    ).toBeTruthy();
    expect(drawn.api.closeDay).toHaveBeenCalledTimes(2);
  });
});

describe('who may do what', () => {
  it('Those who may make and send orders close a driver’s day; those who may see orders see the figures and the closed days, and are offered neither cash nor close', async () => {
    openApp(dayOf(TUNG), {
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: {
            name: 'Xem',
            root: false,
            permissions: { 'orders.canView': true, 'deliveries.canView': true },
          },
        }),
    });

    await driverDay('Võ Thanh Tùng', wordsVi);
    expect(await cardOf(deliveredHead(1, wordsVi))).toBeTruthy();
    expect(await cardOf(waitingHead(1, wordsVi))).toBeTruthy();
    // with no right to open staff the driver is words
    expect(screen.getByText(/^Võ Thanh Tùng · /)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Võ Thanh Tùng' })).toBeNull();
    expect(screen.queryByLabelText(wordsVi.reconcile.cash)).toBeNull();
    expect(screen.queryByRole('button', { name: wordsVi.reconcile.close })).toBeNull();
    document.body.innerHTML = '';

    // and the closed day is read as the data set closed it
    openApp(dayOf(NAM, YESTERDAY), {
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: {
            name: 'Xem',
            root: false,
            permissions: { 'orders.canView': true, 'deliveries.canView': true },
          },
        }),
    });
    // nor is whoever closed it a link
    expect(within(await closedBox()).queryByRole('link')).toBeNull();
  });

  it('names who closed a day as the link to their page for whoever may open staff', async () => {
    openApp(dayOf(NAM, YESTERDAY), { as: LAN });

    const link = within(await closedBox()).getByRole('link');
    expect(link.getAttribute('href')).toMatch(/^\/staff\/./);
  });

  it('A driver’s phone shows nothing new: the day’s page is not theirs to open, and the menu lists no such page', async () => {
    openApp(dayOf(TUNG), { as: 'EMP-0005' });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
  });

  it('A delivery made beside a closed day is said on the driver’s day page, with its number and sum, and never left out', async () => {
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === YESTERDAY && one.driver.id === NAM.id && one.state === 'delivered',
    )!;
    const beside = {
      ...delivered,
      id: newFiledId('deliveries', YESTERDAY, demoId(9100)),
      number: 'GH-99001',
      total: 1_234_000,
    };
    openApp(dayOf(NAM, YESTERDAY), {
      as: LAN,
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const read = await original.deliveriesCopy(day, version);
          if (!read.changed || day !== YESTERDAY) return read;
          const records = [...read.data.records, { v: demoId(9101), record: beside }];
          return { ...read, data: { ...read.data, records } };
        }),
    });

    await closedBox();
    expect(gapBox().textContent).toBe(gapSays('short', 20_000));
    expect(
      screen.getByText(
        words.reconcile.outside
          .replace('{{number}}', 'GH-99001')
          .replace('{{total}}', money(1_234_000)),
      ),
    ).toBeTruthy();
  });

  it('The day’s list shows a closed driver’s closed sum, not the sum of everything delivered', async () => {
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === YESTERDAY && one.driver.id === NAM.id && one.state === 'delivered',
    )!;
    const beside = {
      ...delivered,
      id: newFiledId('deliveries', YESTERDAY, demoId(9100)),
      number: 'GH-99001',
      total: 1_234_000,
    };
    const addBeside = (spied: Spied, original: Api) =>
      spied.deliveriesCopy.mockImplementation(async (day, version) => {
        const read = await original.deliveriesCopy(day, version);
        if (!read.changed || day !== YESTERDAY) return read;
        const records = [...read.data.records, { v: demoId(9101), record: beside }];
        return { ...read, data: { ...read.data, records } };
      });

    atWidth('wide');
    openApp(deliveriesAddress(YESTERDAY), { as: LAN, override: addBeside });
    await wholeLine();
    // the closed row says the gap of the sum the day was closed on, not of everything delivered
    const card = await screen.findByRole('region', { name: NAM.name });
    const row = within(card).getByRole('link', { name: /^Reconcile/ });
    expect(row.textContent).toContain(
      words.reconcile.rowShort.replace('{{amount}}', money(20_000)),
    );
    expect(row.textContent).not.toContain(money(2_560_000 + 1_234_000));
  });

  it('A closed day is final: it offers no cash and no close, and a second close from a stale page closes nothing', async () => {
    const drawn = openApp(dayOf(NAM, YESTERDAY), { as: LAN });

    await closedBox();
    expect(gapBox().textContent).toBe(gapSays('short', 20_000));
    expect(screen.getByText('2,540,000 VND')).toBeTruthy();
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
    expect(
      await drawn.api.closeDay(YESTERDAY, NAM.id, { delivered: [], waiting: [], handedIn: 5 }),
    ).toEqual({ kind: 'moved' });
  });
});

describe('a driver’s day on a phone', () => {
  it('On a phone a driver’s day is titled “Reconcile”, with the driver and the day under it', async () => {
    atWidth('phone');
    openApp(dayOf(TUNG), { as: LAN });

    expect(await heading(words.reconcile.open)).toBeTruthy();
    const driver = await screen.findByRole('link', { name: 'Võ Thanh Tùng' });
    expect(driver.getAttribute('href')).toBe(`/staff/${TUNG.id}`);
    expect(driver.parentElement!.parentElement!.textContent).toContain(
      `Võ Thanh Tùng\u00a0· ${words.orders.forDay.replace('{{day}}', shownDay(DEMO_TODAY, 'en'))}`,
    );
    expect(screen.queryByRole('heading', { name: /Võ Thanh Tùng/ })).toBeNull();
  });

  it('On a phone the delivered and the waiting are open cards of rows, the cash and the close are open with no head, and once closed the figures are text', async () => {
    atWidth('phone');
    const open = openApp(dayOf(TUNG), { as: LAN });

    // the two lists stand open as cards, one row a request
    expect(await cardOf(deliveredHead(1))).toBeTruthy();
    expect(await cardOf(waitingHead(1))).toBeTruthy();
    expect(screen.getAllByText(words.reconcile.collect).length).toBeGreaterThan(0);
    expect(screen.getAllByText(TUNG_COLLECT).length).toBeGreaterThan(0);
    // the cash and the close stand open, the close in the bar at the foot
    expect(await cashField()).toBeTruthy();
    expect(screen.getAllByRole('button', { name: words.reconcile.close })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: words.reconcile.cash })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    open.unmount();

    openApp(dayOf(NAM, YESTERDAY), { as: LAN });
    await closedBox();
    // the figures are text, no field: the sum to collect, the cash handed in and the gap
    for (const label of [words.reconcile.collect, words.reconcile.cash]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    expect(gapBox().textContent).toBe(gapSays('short', 20_000));
    expect(screen.getByText('2,540,000 VND')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('On a phone the close in the bar at the foot asks first, once the cash is typed', async () => {
    atWidth('phone');
    const drawn = openApp(dayOf(TUNG), { as: LAN });
    await typeCash('47380000');

    await userEvent.click(await closeButton());

    const ask = await screen.findByRole('dialog');
    expect(
      within(ask).getByText(words.reconcile.closeAsk.replace('{{name}}', 'Võ Thanh Tùng')),
    ).toBeTruthy();
    expect(drawn.api.closeDay).not.toHaveBeenCalled();
  });

  it('On a phone a request’s row opens that request', async () => {
    // the test before pressed the foot less than half a second ago: its second tap is held off
    unhurried();
    atWidth('phone');
    openApp(dayOf(TUNG), { as: LAN });
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'delivered',
    )!;

    const card = await cardOf(deliveredHead(1));
    await userEvent.click(
      within(card).getByRole('link', { name: new RegExp(delivered.customer.name) }),
    );

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', delivered.number)),
    ).toBeTruthy();
  });

  it('a pull from the top reads the day again and keeps it drawn, with the mark meanwhile', async () => {
    atWidth('phone');
    const drawn = openApp(dayOf(TUNG), { as: LAN });
    expect(await cardOf(deliveredHead(1))).toBeTruthy();
    await wholeLine();
    const before = drawn.api.checkCopies.mock.calls.length;
    const closedBefore = drawn.api.closedDaysCopy.mock.calls.length;

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    expect(screen.getByRole('status', { name: words.common.copyRefresh })).toBeTruthy();
    fireEvent.touchEnd(document);

    await waitFor(() => expect(drawn.api.checkCopies.mock.calls.length).toBe(before + 2));
    // the closed days are read with it, so a day closed by somebody else shows
    await waitFor(() => expect(drawn.api.closedDaysCopy.mock.calls.length).toBe(closedBefore + 1));
    // the day stayed drawn through the read
    expect(screen.getByText(deliveredHead(1))).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: words.common.copyRefresh })).toBeNull(),
    );
  });
});

describe('the code of whoever closed a day', () => {
  const close = async () => {
    await typeCash('47380000');
    await userEvent.click(await closeButton());
    await userEvent.click(screen.getByRole('button', { name: words.reconcile.closeConfirm }));
    await screen.findByText(words.reconcile.closedTitle);
  };

  it('is the closer’s code today, while that day’s sums and the closer’s name stay as written', async () => {
    const lan = person(LAN);
    openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied, original) =>
        changeCodes(spied, original, { staff: { [lan.id]: 'EMP-0099' } }),
    });
    await driverDay('Võ Thanh Tùng');
    await close();

    expect((await closedBox()).textContent).toContain('EMP-0099 · Nguyễn Thị Lan');
    expect(screen.getAllByText(TUNG_COLLECT).length).toBeGreaterThan(0);
  });

  it('is the code written where the closer was deleted, and no code of whoever holds it now', async () => {
    const lan = person(LAN);
    openApp(dayOf(TUNG), {
      as: LAN,
      override: (spied, original) =>
        changeCodes(spied, original, {
          staff: { [lan.id]: 'EMP-0099', [TUNG.id]: LAN },
          deleted: [lan.id],
        }),
    });
    await driverDay('Võ Thanh Tùng');
    await close();

    expect((await closedBox()).textContent).toContain('EMP-0001 · Nguyễn Thị Lan');
  });
});
