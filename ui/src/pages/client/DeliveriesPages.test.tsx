import {
  addDays,
  DAY_CLOSED,
  madeOn,
  newFiledId,
  PAGE_BEHIND,
  phoneShown,
  SEND_AHEAD_DAYS,
  statusWord,
  DEFAULT_LINE,
  flowOfLine,
  toCollectOf,
} from '@credo/shared';
import {
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  daysRead,
  holdRequests,
  requestsOn,
  versionAt,
  wholeLine,
  windowFor,
} from '../../../tests/deliveries';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { choose, named } from '../../../tests/choose';
import { DAYS_A_BATCH } from '../../copies';
import { openApp, type Spied, saves } from '../../../tests/open';
import { refusedWith } from '../../../tests/refused';
import { boxDay, boxDays, pickDays, typeDay } from '../../../tests/typeDay';
import { openRecordPage } from '../../../tests/record';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError, type DeliveryResult } from '../../api';
import { dayOf, minuteOf, shownDay } from '../../day';

import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
/** The word the badge draws for a status of a company that sets nothing: the default flow's own. */
const flowWord = (kind: 'order' | 'request', status: string) =>
  statusWord(flowOfLine(DEFAULT_LINE), kind, status, 'en')!;
/** A word at the start of a label, the star of a required field allowed after it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const wordsVi = DICTIONARIES.vi;
const LAN = 'EMP-0001';
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));

const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const waiting = today.find((one) => one.state === 'waiting' && one.driver.code === 'EMP-0006')!;
const cancelled = today.find((one) => one.state === 'cancelled')!;
const at = (request: { day: string; id: string }) => `/deliveries/${request.id}`;
/** The line under a delivered request's photo: who took it and when, as the data set delivered it. */
const takenLine = (request: { driver: { name: string }; deliveredAt?: number | undefined }) =>
  words.orders.proofTaken
    .replace('{{name}}', request.driver.name)
    .replace('{{time}}', minuteOf(request.deliveredAt!, 'en'))
    .replace('{{day}}', dayOf(request.deliveredAt!, 'en'));

/** The text of each row of a table, cell by cell. */
const rowsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));

const requestTitle = (number: string) => words.orders.requestTitle.replace('{{number}}', number);

/** What the day box shows for a day near today: "Today", "Yesterday" or "Tomorrow" before the date. */
const boxed = (day: string) => {
  const near = new Map([
    [DEMO_TODAY, words.history.today],
    [addDays(DEMO_TODAY, -1), words.history.yesterday],
    [addDays(DEMO_TODAY, 1), words.orders.dayTomorrow],
  ]).get(day);
  return near === undefined ? boxDays(day) : `${near} · ${boxDays(day)}`;
};

const heading = (name: string | RegExp, level = 2) => screen.findByRole('heading', { level, name });
/** The way back the page draws, apart from the menu's own link of the same name. */
const wayBack = () =>
  within(screen.getByRole('main')).queryByRole('link', { name: words.reconcile.back });

describe('the delivery requests', () => {
  it('Delivery requests shows a day’s, today unless another is picked, one group per driver, each with its number, customer, address, order number, total and state; the office opens one to read it', async () => {
    const drawn = openApp('/deliveries', { as: LAN });

    expect(await heading(words.nav.deliveries)).toBeTruthy();
    // one card for each driver, in code order, titled by the driver's name
    const groups = await screen.findAllByRole('heading', { level: 3 });
    expect(groups.map((one) => one.textContent)).toEqual(['Võ Thanh Tùng', 'Đặng Hoài Nam']);
    await wholeLine();
    expect([...new Set(daysRead(drawn.api))].sort()).toEqual(windowFor(DEMO_TODAY));
    const mine = today.filter((one) => one.driver.code === 'EMP-0005');
    const table = screen.getByRole('table', { name: 'Võ Thanh Tùng' });
    expect(rowsOf(table)).toEqual([
      [
        words.orders.requestNumber,
        words.orders.customer,
        words.orders.addressHeading,
        words.orders.orderNumber,
        words.orders.collectTotal,
        words.orders.stateHeading,
      ],
      ...mine.map((one) => [
        one.number,
        one.customer.name,
        one.customer.extra['address'],
        one.order.number,
        // a cancelled note collects nothing
        one.state === 'cancelled' ? '' : money(toCollectOf(one)!),
        {
          waiting: flowWord('request', 'waiting'),
          delivered: words.orders.state.delivered,
          cancelled: words.orders.state.cancelled,
        }[one.state],
      ]),
    ]);

    // another day is picked in the day box: a press on a day, then the calendar closed
    const dayField = screen.getByLabelText(words.orders.sendDay);
    expect(dayField.textContent).toBe(boxed(DEMO_TODAY));
    await pickDays(dayField, addDays(DEMO_TODAY, -1), undefined, 'en');
    await waitFor(() =>
      expect([...new Set(daysRead(drawn.api))].sort()).toEqual(
        [...new Set([...windowFor(DEMO_TODAY), ...windowFor(addDays(DEMO_TODAY, -1))])].sort(),
      ),
    );
    expect(await screen.findByRole('table', { name: 'Đặng Hoài Nam' })).toBeTruthy();
    expect(screen.getByLabelText(words.orders.sendDay).textContent).toBe(
      boxed(addDays(DEMO_TODAY, -1)),
    );

    // a half pick closed is that day: nothing more is asked for the window it already read
    const asked = drawn.api.deliveriesCopy.mock.calls.length;
    await pickDays(screen.getByLabelText(words.orders.sendDay), DEMO_TODAY, undefined, 'en');
    expect(screen.getByLabelText(words.orders.sendDay).textContent).toBe(boxed(DEMO_TODAY));
    expect(drawn.api.deliveriesCopy.mock.calls.length).toBe(asked);

    // one is opened from its number
    const open = (await screen.findAllByRole('link', { name: /^GH-/ }))[0];
    expect(open.getAttribute('href')).toMatch(/^\/deliveries\/D20261103/);
  });

  it('on a tablet the day box sits under the title, not in the header, and the requests are still read', async () => {
    atWidth('rows');
    openApp('/deliveries', { as: LAN });

    expect(await heading(words.nav.deliveries)).toBeTruthy();
    expect(screen.getByLabelText(words.orders.sendDay)).toBeTruthy();
    expect(await screen.findAllByRole('heading', { level: 3 })).not.toHaveLength(0);
  });

  it('keeps a request’s code, its order’s code, its amount and its state on one line, so a tablet’s table leaves the customer and the address to wrap', async () => {
    openApp('/deliveries', { as: LAN });
    const table = await screen.findByRole('table', { name: 'Võ Thanh Tùng' });
    const [, first] = within(table).getAllByRole('row');
    const [number, customer, address, order, total, state] = [...first.querySelectorAll('td')];
    for (const cell of [number, order, total, state]) {
      expect(cell.style.whiteSpace).toBe('nowrap');
    }
    for (const cell of [customer, address]) expect(cell.style.whiteSpace).toBe('');
    const headings = [...within(table).getAllByRole('columnheader')];
    expect(headings.map((one) => one.style.whiteSpace)).toEqual([
      'nowrap',
      '',
      '',
      'nowrap',
      'nowrap',
      'nowrap',
    ]);
  });

  it('says there are none on a day with none, takes the day from the address, and falls back to today for a day that is no date', async () => {
    const drawn = openApp(deliveriesAddress(addDays(DEMO_TODAY, 5)), { as: LAN });

    expect(await screen.findByText(words.orders.noNotes)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.orders.pickOtherDay })).toBeTruthy();
    expect([...new Set(daysRead(drawn.api))].sort()).toEqual(windowFor(addDays(DEMO_TODAY, 5)));
    drawn.unmount();

    const bad = openApp(deliveriesAddress('2026-02-30'), { as: LAN, language: 'vi' });
    expect(await screen.findByRole('table', { name: 'Võ Thanh Tùng' })).toBeTruthy();
    await wholeLine('vi');
    expect([...new Set(daysRead(bad.api))].sort()).toEqual(windowFor(DEMO_TODAY));
    // the driver's card says how many of its notes there are and how many are delivered, under the name
    const tung = today.filter((one) => one.driver.code === 'EMP-0005');
    const delivered = wordsVi.orders.notesOfDone
      .replace('{{n}}', String(tung.length))
      .replace('{{done}}', String(tung.filter((one) => one.state === 'delivered').length));
    expect(screen.getByText(delivered)).toBeTruthy();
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

  it('says it could not load where not one day could be read, and tries again', async () => {
    openApp('/deliveries', {
      as: LAN,
      override: (spied) => {
        for (let day = 0; day < DAYS_A_BATCH; day += 1) {
          spied.deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
        }
      },
    });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByRole('table', { name: 'Võ Thanh Tùng' })).toBeTruthy();
  });

  it('shows a customer with no address as an empty cell', async () => {
    openApp('/deliveries', {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra: {} } }]),
    });

    const table = await screen.findByRole('table', { name: waiting.driver.name });
    expect(rowsOf(table)[1]?.[2]).toBe('');
  });
});

describe('a delivery request opened', () => {
  it('A delivery request carries the order’s number, its customer with their phone and address as at the order, its lines and quantities, and the total to collect; an order has one at a time', async () => {
    openApp(at(waiting), { as: LAN });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    expect(screen.getByRole('link', { name: waiting.order.number }).getAttribute('href')).toBe(
      `/orders/${waiting.order.id}`,
    );
    expect(screen.getByText(waiting.customer.name)).toBeTruthy();
    // the customer's card: the address and the phone each on its own line
    expect(screen.getByText(waiting.customer.extra['address'] as string)).toBeTruthy();
    expect(screen.getByText(phoneShown(waiting.customer.extra['phone'] as string))).toBeTruthy();
    // the driver is a field of the information, under its name
    expect(screen.getByText(words.orders.driver)).toBeTruthy();
    expect(screen.getByText(waiting.driver.name)).toBeTruthy();
    // the money to collect, in the first tab
    expect(screen.getByText(words.orders.collectTotal)).toBeTruthy();
    expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
    // the lines, in their tab: from 768 the order's table, a row a line and then the total
    await userEvent.click(screen.getByRole('tab', { name: words.orders.lines }));
    const count = (value: number) => new Intl.NumberFormat('en').format(value);
    expect(rowsOf(screen.getByRole('table')).slice(1)).toEqual([
      ...waiting.lines.map((line) => [
        `${line.code} · ${line.name}`,
        line.unit,
        count(line.price!),
        count(line.quantity),
        count(line.amount!),
      ]),
      ['', '', '', words.orders.total, money(waiting.total!)],
    ]);
  });

  it('reads a request with no phone and no address, and one that is cancelled offers no cancel', async () => {
    openApp(at(cancelled), {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [{ ...cancelled, customer: { ...cancelled.customer, extra: {} } }]),
    });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', cancelled.number)),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.call })).toBeNull();
    expect(screen.queryByText(cancelled.customer.extra['address'] as string)).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull();
  });

  it('offers no cancel to someone who may only see, and says so when it is not there', async () => {
    openApp(at(waiting), {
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
    expect(
      await heading(wordsVi.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.orders.cancelRequest })).toBeNull();
    document.body.innerHTML = '';

    openApp(`/deliveries/${newFiledId('deliveries', DEMO_TODAY, demoId(999))}`, {
      as: LAN,
    });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
    expect(wayBack()!.getAttribute('href')).toBe('/deliveries');
    // an id that says no day names no list: it is not there, and no day's list was read for it
    document.body.innerHTML = '';
    const none = openApp(`/deliveries/${demoId(999)}`, { as: LAN });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
    expect(daysRead(none.api)).toEqual([]);
    // the address of before, with the day in it, which a kept link may hold: it is not there either, never a blank page
    document.body.innerHTML = '';
    openApp(`/deliveries/${DEMO_TODAY}/${demoId(999)}`, { as: LAN });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
  });
});

describe('a delivery request opened on a phone', () => {
  const title = (request: { number: string }) =>
    words.orders.requestTitle.replace('{{number}}', request.number);

  it('is a card and a register: its title whole, the badge and the order open, the tabs of its information and its goods, and the cancel the last row', async () => {
    atWidth('phone');
    const drawn = openApp(at(waiting), { as: LAN });

    expect(await heading(title(waiting))).toBeTruthy();
    // the phone has its way back in the top row and no link above the title
    const back = within(screen.getByTestId('record-top')).getByRole('link');
    expect(
      within(screen.getByRole('main')).getAllByRole('link', { name: words.reconcile.back }),
    ).toEqual([back]);
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    // the "⋯" menu, a sheet on a phone, holds the driver's call and the copy of the number
    await userEvent.click(screen.getByRole('button', { name: words.orders.requestActs }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(await sheet.findByRole('button', { name: words.orders.menuCall })).toBeTruthy();
    expect(sheet.getByRole('button', { name: words.orders.menuCopy })).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    // the day and the driver stand in the information tab, and the card holds the call and the map
    expect(screen.getByText(shownDay(waiting.day, 'en'))).toBeTruthy();
    expect(screen.getByText(waiting.driver.name)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: words.myDeliveries.call }).getAttribute('href'),
    ).toMatch(/^tel:/);
    expect(screen.getByRole('link', { name: words.myDeliveries.mapButton })).toBeTruthy();
    // Nothing is folded: the information tab is open, the goods are the next tab.
    expect(screen.queryByRole('button', { name: words.orders.customer })).toBeNull();
    expect(
      screen.getByRole('tab', { name: words.orders.tabInfo }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
    await userEvent.click(screen.getByRole('tab', { name: words.orders.lines }));
    expect(screen.getByText(waiting.lines[0].name, { exact: false })).toBeTruthy();
    // No proof of a request not delivered, and the cancel is the page's last press (no danger zone).
    expect(screen.queryByRole('tab', { name: words.orders.proofTitle })).toBeNull();
    expect(screen.queryByRole('button', { name: words.parts.dangerZone })).toBeNull();
    expect(screen.getByRole('button', { name: words.orders.cancelRequest })).toBeTruthy();
    // The press on the order opens it.
    await userEvent.click(screen.getByRole('link', { name: waiting.order.number }));
    expect(
      await heading(words.orders.orderTitle.replace('{{number}}', waiting.order.number)),
    ).toBeTruthy();
    expect(daysRead(drawn.api)).toContain(madeOn(waiting.id));
  });

  it('keeps the call out where the customer has no number, and the cancel out of a cancelled one', async () => {
    atWidth('phone');
    openApp(at(cancelled), {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [{ ...cancelled, customer: { ...cancelled.customer, extra: {} } }]),
    });

    expect(await heading(title(cancelled))).toBeTruthy();
    expect(within(screen.getByTestId('record-top')).getByRole('link')).toBeTruthy();
    expect(screen.queryByRole('group', { name: words.orders.requestActs })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull();
  });

  it('a delivered note of the demo that holds two pictures shows both on its proof tab, in the order kept', async () => {
    atWidth('phone');
    const two = DEMO_DELIVERIES.find(
      (one) => one.state === 'delivered' && DEMO_DELIVERY_PHOTOS[one.id].length === 2,
    )!;
    openApp(at(two), { as: LAN });

    const pictures = await screen.findAllByRole('img', { name: words.orders.proofAlt });
    expect(pictures.map((one) => one.getAttribute('src'))).toEqual(DEMO_DELIVERY_PHOTOS[two.id]);
    expect(DEMO_DELIVERY_PHOTOS[two.id][0]).not.toBe(DEMO_DELIVERY_PHOTOS[two.id][1]);
  });

  it('a delivered one opens on its proof tab and shows the photo, the information beside it', async () => {
    atWidth('phone');
    const delivered = today.find((one) => one.state === 'delivered')!;
    openApp(at(delivered), { as: LAN });

    expect(await heading(title(delivered))).toBeTruthy();
    const proof = screen.getByRole('tab', { name: words.orders.proofTitle });
    expect(proof.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: words.orders.tabInfo })).toBeTruthy();
    const pictures = await screen.findAllByRole('img', { name: words.orders.proofAlt });
    expect(pictures.map((one) => one.getAttribute('src'))).toEqual(
      DEMO_DELIVERY_PHOTOS[delivered.id],
    );
  });
});

describe('a delivery request opened on a PC', () => {
  it('has the way back to that day’s deliveries above its title, and its facts in one frame', async () => {
    openApp(at(waiting), { as: LAN });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(wayBack()!.getAttribute('href')).toBe(deliveriesAddress(waiting.day));
    expect(screen.queryByRole('button', { name: words.orders.customer })).toBeNull();
  });
});

describe('a delivered request', () => {
  const delivered = today.find((one) => one.state === 'delivered')!;

  it('The office sees a delivered request in Orders, Delivery requests, the request with its photo and its order Fulfilled, when it next opens or reloads one', async () => {
    openApp(at(delivered), { as: LAN });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', delivered.number)),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.delivered)).toBeTruthy();
    expect(screen.getByRole('tab', { name: words.orders.proofTitle })).toBeTruthy();
    const proofs = await screen.findAllByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(proofs.map((one) => one.getAttribute('src'))).toEqual(
      DEMO_DELIVERY_PHOTOS[delivered.id],
    );
    // who took it and when, in one line under the picture
    expect(await screen.findByText(takenLine(delivered))).toBeTruthy();
    // no cancel is offered after it
    expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull();
    document.body.innerHTML = '';

    // its order reads Fulfilled, with the request it names
    const order = DEMO_ORDERS.find((one) => one.id === delivered.order.id)!;
    openApp(`/orders/${order.id}`, { as: LAN });
    expect(await heading(words.orders.orderTitle.replace('{{number}}', order.number))).toBeTruthy();
    expect(
      screen.getAllByText(words.orders.state.fulfilled).some((one) => one.closest('[data-status]')),
    ).toBe(true);
    expect(screen.getByRole('link', { name: new RegExp(delivered.number) })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3, name: words.orders.cancelOrder })).toBeNull();
  });

  it('A photo sent before its record existed has no line under it, only the picture', async () => {
    openApp(at(delivered), {
      as: LAN,
      override: (spied, original) =>
        spied.getDeliveryPhoto.mockImplementation(async (id) => ({
          photos: [{ url: (await original.getDeliveryPhoto(id)).photos[0].url }],
        })),
    });

    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    expect(screen.queryByText(takenLine(delivered))).toBeNull();
    expect(screen.queryByText(/^Taken by/)).toBeNull();
  });

  it('A delivered request whose picture never arrived shows the office “No photo”, never a broken picture', async () => {
    const lost = DEMO_DELIVERIES.filter(
      (one) => one.state === 'delivered' && one.day < DEMO_TODAY && one.driver.code !== 'EMP-0005',
    ).at(-1)!;
    openApp(`/deliveries/${lost.id}`, { as: LAN });

    // the address is given, and the picture is not there: the browser's own error on it
    const picture = await screen.findByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(picture.getAttribute('src')).toBe(`https://photos.invalid/never-arrived/${lost.id}/1`);
    fireEvent.error(picture);

    expect(await screen.findByText(words.orders.photoNone)).toBeTruthy();
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
    expect(screen.queryByRole('button', { name: words.common.retry })).toBeNull();
  });

  it('The walk’s fifteenth screen: the second driver’s request delivered with no picture sent, opened from the list as the office does, says “No photo”', async () => {
    openApp('/deliveries', { as: LAN, photoLost: true });

    await openRecordPage(
      waiting.number,
      words.parts.openPage,
      userEvent,
      requestTitle(waiting.number),
    );
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.delivered)).toBeTruthy();
    const picture = await screen.findByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(picture.getAttribute('src')).toBe(
      `https://photos.invalid/never-arrived/${waiting.id}/1`,
    );
    fireEvent.error(picture);

    expect(await screen.findByText(words.orders.photoNone)).toBeTruthy();
  });

  it('says the photo could not be loaded, and tries again', async () => {
    openApp(at(delivered), {
      as: LAN,
      override: (spied, original) => {
        spied.getDeliveryPhoto.mockRejectedValueOnce(new ApiError(503));
        spied.getDeliveryPhoto.mockImplementation((id) => original.getDeliveryPhoto(id));
      },
    });

    await heading(words.orders.requestTitle.replace('{{number}}', delivered.number));
    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
  });
});

describe('cancelling a request', () => {
  const cancelButton = () => screen.findByRole('button', { name: words.orders.cancelRequest });

  it('The office cancels a waiting request after a check; the order stays confirmed and offers to send it again, to a driver and a day, as a new request with a new number', async () => {
    const drawn = openApp(at(waiting), { as: LAN });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    // the first press only asks
    await userEvent.click(await cancelButton());
    expect(drawn.api.cancelDelivery).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.orders.keepNote }));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      screen.getByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );

    expect(drawn.api.cancelDelivery).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
      reason: words.orders.reasonAway,
    });
    expect(
      await screen.findByText(
        words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonAway),
      ),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull();

    // the order stays confirmed, and offers to be sent again
    await userEvent.click(screen.getByRole('link', { name: waiting.order.number }));
    expect(
      await heading(words.orders.orderTitle.replace('{{number}}', waiting.order.number)),
    ).toBeTruthy();
    expect(
      screen
        .getAllByText(flowWord('order', 'confirmed'))
        .some((one) => one.closest('[data-status]')),
    ).toBe(true);
    // the give is a press of the status row now, which opens its dialog
    await userEvent.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    const give = await screen.findByRole('dialog');
    expect(
      within(give).getByText(words.orders.confirmSubmit, { selector: 'h2, h1, header *' }),
    ).toBeTruthy();
    // the order says which delivery was cancelled and why, in place of the plain notice
    expect(
      screen.getByText(
        `${words.orders.droppedWhy
          .replace('{{number}}', waiting.number)
          .replace('{{reason}}', words.orders.reasonAway)}`,
      ),
    ).toBeTruthy();
    await choose(
      userEvent,
      await screen.findByRole('combobox', { name: words.orders.driver }),
      named('Võ Thanh Tùng'),
    );
    await userEvent.click(within(give).getByRole('button', { name: words.orders.sendAgainSubmit }));
    const number = DEMO_NEXT_REQUEST_NUMBER;
    expect((await screen.findByRole('status')).textContent).toBe(
      words.orders.done.sent.replace('{{number}}', number),
    );
    expect(number).not.toBe(waiting.number);
  });

  it('on a phone the cancel sits in the status row: its press opens a sheet that asks once, Keep closes it, the main cancels', async () => {
    atWidth('phone');
    const drawn = openApp(at(waiting), { as: LAN });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));

    // the cancel is the status row's own press: no danger zone to open first
    expect(screen.queryByRole('button', { name: words.parts.dangerZone })).toBeNull();
    await userEvent.click(await cancelButton());
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(words.orders.cancelRequestText)).toBeTruthy();
    // the sheet's own close leaves it as Keep does
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(await cancelButton());
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.orders.keepNote,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.cancelDelivery).not.toHaveBeenCalled();
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );

    expect(drawn.api.cancelDelivery).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
      reason: words.orders.reasonAway,
    });
    expect(
      await screen.findByText(
        words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonAway),
      ),
    ).toBeTruthy();
  });

  it('on a phone the sheet stays up, its main running, until the cancel is answered, so a second press cannot happen', async () => {
    atWidth('phone');
    let answer: (result: DeliveryResult) => void = () => {};
    const drawn = openApp(at(waiting), {
      as: LAN,
      override: (spied) =>
        spied.cancelDelivery.mockImplementation(
          () => new Promise<DeliveryResult>((resolve) => (answer = resolve)),
        ),
    });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
      name: words.orders.cancelNoteConfirm,
    });
    await userEvent.click(confirm);

    await waitFor(() => expect(drawn.api.cancelDelivery).toHaveBeenCalledOnce());
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(confirm.hasAttribute('disabled') || confirm.getAttribute('aria-busy') === 'true').toBe(
      true,
    );
    await userEvent.click(confirm);
    expect(drawn.api.cancelDelivery).toHaveBeenCalledOnce();

    answer({ kind: 'conflict', current: { v: demoId(9000), record: waiting } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.conflict);
  });

  it('A request cancel the server refuses says the cancel is not allowed', async () => {
    openApp(at(waiting), { as: LAN, cue: 'cancelDelivery:403' });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      words.orders.cancelRequestForbidden,
    );
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
  });

  it('A cancel over someone else’s newer one is refused and theirs is offered; one that fails says so', async () => {
    openApp(at(waiting), { as: LAN, cue: 'cancelDelivery:409' });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      screen.getByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.conflict);
    await userEvent.click(screen.getByRole('button', { name: words.orders.showTheirs }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    document.body.innerHTML = '';

    openApp(at(waiting), { as: LAN, cue: 'cancelDelivery:503' });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      screen.getByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.cancelFailed);
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
  });

  it('A cancel from a page too old to save says to reload, not only that it failed', async () => {
    openApp(at(waiting), {
      as: LAN,
      override: (spied) => {
        spied.cancelDelivery.mockRejectedValue(new ApiError(412, true, null, PAGE_BEHIND));
      },
    });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelNoteConfirm }));
    expect(await screen.findByText(words.newVersion.failed)).toBeTruthy();
    expect(screen.queryByText(words.orders.cancelFailed)).toBeNull();
  });

  it('A request cancelled, the page left and opened again with the read held back, shows it cancelled', async () => {
    let real: Api | undefined;
    const drawn = openApp(at(waiting), {
      as: LAN,
      override: (_spied, original) => {
        real = original;
      },
    });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    await userEvent.click(await cancelButton());
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await userEvent.click(
      screen.getByRole('button', {
        name: words.orders.cancelNoteConfirm,
      }),
    );

    // the list the request is kept in is held back; the other days of the page are read as before
    drawn.api.deliveriesCopy.mockImplementation((day, version) =>
      day === madeOn(waiting.id) ? new Promise(() => {}) : real!.deliveriesCopy(day, version),
    );
    await userEvent.click(screen.getAllByRole('link', { name: words.nav.deliveries })[0]);
    await openRecordPage(
      waiting.number,
      words.parts.openPage,
      userEvent,
      requestTitle(waiting.number),
    );

    expect(await screen.findByText(words.orders.state.cancelled)).toBeTruthy();
  });
});

describe('a waiting delivery’s day changed on its own page', () => {
  const pencil = () => screen.findByRole('button', { name: words.orders.moveDay });
  const dialog = () => screen.findByRole('dialog', { name: words.orders.moveDay });
  /** The pencil pressed: the window it opens, and what the window holds. */
  const openWindow = async () => {
    await userEvent.click(await pencil());
    return within(await dialog());
  };
  const moveBox = async () =>
    within(await dialog()).findByLabelText<HTMLInputElement>(starting(words.orders.moveDayLabel));
  const press = async (name: string) => within(await dialog()).getByRole('button', { name });
  const saveButton = () => press(words.parts.save);
  const cancelButtonOf = () => press(words.parts.cancel);
  /** "Save" is drawn all the while and takes no press until another day, inside the days allowed, is chosen. */
  const waitsForDay = async () => {
    expect((await saveButton()).hasAttribute('disabled')).toBe(true);
  };
  const shut = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const later = addDays(waiting.day, 2);
  const last = addDays(madeOn(waiting.id) as string, SEND_AHEAD_DAYS);
  const movedWords = words.orders.dayMoved.replace('{{day}}', shownDay(later, 'en'));
  const dayLine = (day: string) => shownDay(day, 'en');
  const opened = async (options: Parameters<typeof openApp>[1] = { as: LAN }) => {
    const drawn = openApp(at(waiting), options);
    await heading(requestTitle(waiting.number));
    return drawn;
  };

  it('is a pencil right after the day for whoever may send an order, and a window with the day’s box, "Cancel" and a "Save" that waits until another day is chosen', async () => {
    const drawn = await opened();

    // no form stands open on the page that is read
    expect(screen.queryByLabelText(starting(words.orders.moveDayLabel))).toBeNull();
    expect(screen.getByText(dayLine(waiting.day)).parentElement!.contains(await pencil())).toBe(
      true,
    );
    await openWindow();
    const box = await moveBox();
    expect(box.value).toBe(boxDay(waiting.day));
    // the press of the day it already has is not offered
    await waitsForDay();
    typeDay(box, waiting.day);
    await waitsForDay();
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    typeDay(box, later);
    await userEvent.click(await saveButton());

    expect(drawn.api.moveDelivery).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
      day: later,
    });
    await shut();
    expect((await screen.findByRole('status')).textContent).toContain(movedWords);
    expect(await screen.findAllByText(dayLine(later))).not.toHaveLength(0);
    await openWindow();
    expect((await moveBox()).value).toBe(boxDay(later));
    await waitsForDay();
    await userEvent.click(await cancelButtonOf());
    await shut();
    // the delivery's list of the day it left no longer holds it, the one it came to does
    expect((await requestsOn(drawn.api, waiting.day)).map(({ id }) => id)).not.toContain(
      waiting.id,
    );
    expect((await requestsOn(drawn.api, later)).map(({ id }) => id)).toContain(waiting.id);
    // a next step on the note: what the move of the day said is not said of the note it left
    await userEvent.click(screen.getByRole('button', { name: 'Ship' }));
    await waitFor(() => expect(screen.queryByText(movedWords)).toBeNull());
  });

  it('takes no day outside the one a send allows: a typed day after the last says so with words and offers no press', async () => {
    const drawn = await opened();
    await openWindow();

    typeDay(await moveBox(), addDays(last, 1));

    expect(
      await screen.findByText(
        words.fields.afterDay
          .replaceAll('{{typed}}', boxDay(addDays(last, 1)))
          .replaceAll('{{day}}', boxDay(last)),
      ),
    ).toBeTruthy();
    await waitsForDay();
    // a box emptied offers none either, and a submit with nothing to move moves nothing
    const box = await moveBox();
    typeDay(box, '');
    await waitsForDay();
    fireEvent.submit(box.closest('form')!);
    expect(drawn.api.moveDelivery).not.toHaveBeenCalled();
  });

  it('drops the day chosen and what was said at "Cancel"', async () => {
    const drawn = await opened({ as: LAN, cue: 'moveDelivery:503' });
    await openWindow();
    typeDay(await moveBox(), later);
    await userEvent.click(await saveButton());
    await within(await dialog()).findByRole('alert');

    await userEvent.click(await cancelButtonOf());
    await shut();
    expect(screen.queryByRole('alert')).toBeNull();
    await openWindow();

    expect((await moveBox()).value).toBe(boxDay(waiting.day));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(drawn.api.moveDelivery).toHaveBeenCalledOnce();
  });

  it('has no pencil on a delivery that no longer waits, nor for someone who may not send an order; a phone has it too', async () => {
    const none = () => screen.queryByRole('button', { name: words.orders.moveDay });
    const done = today.find((one) => one.state === 'delivered')!;
    openApp(at(done), { as: LAN });
    await heading(requestTitle(done.number));
    expect(none()).toBeNull();
    document.body.innerHTML = '';

    openApp(at(cancelled), { as: LAN });
    await heading(requestTitle(cancelled.number));
    expect(none()).toBeNull();
    document.body.innerHTML = '';

    openApp(at(waiting), { as: 'EMP-0004' });
    await heading(requestTitle(waiting.number));
    expect(none()).toBeNull();
    document.body.innerHTML = '';

    // the phone's quick days are read from the clock: it stands at the data's day
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DEMO_TODAY}T10:00:00`) });
    onTestFinished(() => void vi.useRealTimers());
    atWidth('phone');
    await opened();
    await openWindow();
    // a phone's box is pressed, never typed: its sheet holds the quick days
    await userEvent.click(await moveBox());
    await userEvent.click(await screen.findByRole('button', { name: words.fields.presetTomorrow }));
    expect((await saveButton()).hasAttribute('disabled')).toBe(false);
  });

  it('says a refusal inside the window and keeps what was chosen: not allowed, failed, a day closed for the driver, and a newer record, which is offered', async () => {
    const refusedSays = async (said: string) => {
      await openWindow();
      typeDay(await moveBox(), later);
      await userEvent.click(await saveButton());
      expect((await within(await dialog()).findByRole('alert')).textContent).toContain(said);
      expect((await moveBox()).value).toBe(boxDay(later));
    };
    for (const [cue, said] of [
      ['moveDelivery:403', words.orders.moveForbidden],
      ['moveDelivery:503', words.orders.moveFailed],
    ] as const) {
      await opened({ as: LAN, cue });
      await refusedSays(said);
      document.body.innerHTML = '';
    }

    const closed = refusedWith(DAY_CLOSED);
    await opened({
      as: LAN,
      override: (spied) =>
        spied.moveDelivery.mockImplementation((...ask) => closed.moveDelivery(...ask)),
    });
    await refusedSays(words.orders.moveClosed);
    document.body.innerHTML = '';

    await opened({ as: LAN, cue: 'moveDelivery:409' });
    await refusedSays(words.orders.conflict);
    await userEvent.click(await press(words.orders.showTheirs));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect((await moveBox()).value).toBe(boxDay(later));
  });
});

describe('the memo for the driver on a delivery’s page', () => {
  const waiting = today.find((one) => one.state === 'waiting')!;
  const user = userEvent.setup({ delay: null });
  const press = async (name: string) => user.click(await screen.findByRole('button', { name }));

  it('is added by the worded act, saved through its window and said; then changed by its pencil, a newer note being offered at a conflict', async () => {
    const drawn = openApp(at(waiting), { as: LAN });
    await heading(requestTitle(waiting.number));
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await press(words.orders.addDriverNote);
    const box = () =>
      within(screen.getByRole('dialog')).getByRole('textbox', { name: words.orders.driverNote });
    await user.type(box(), 'Use the back gate');
    await press(words.parts.save);

    expect(drawn.api.setDriverNote).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
      driverNote: 'Use the back gate',
    });
    expect((await screen.findByRole('status')).textContent).toContain(words.orders.driverNoteSaved);
    expect(await screen.findByText('Use the back gate')).toBeTruthy();
    // somebody else changes it before the window's save
    await press(words.orders.editDriverNote);
    const now = await versionAt(drawn.api, waiting.day, waiting.id);
    await drawn.api.setDriverNote(waiting.id, { version: now, driverNote: 'Theirs' });
    await user.type(box(), ' first');
    await press(words.parts.save);
    await press(words.orders.showTheirs);

    expect(await screen.findByText('Theirs')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull();
  });
});

describe('a delivery’s page and list of someone who is drawn no sum, and of a company with its own steps', () => {
  /** Someone who may see deliveries and nothing of money: no prices, no delivering, no closing a day. */
  const seesNoMoney = (spied: Spied) =>
    spied.me.mockResolvedValue({
      user: { name: 'Xem', root: false, permissions: { 'deliveries.canView': true } },
    });
  const MAP = 'https://maps.app.goo.gl/abc123';
  /** The delivery as the order made it, with the place's map link. */
  const withMap = (spied: Spied) =>
    holdRequests(
      spied,
      today.map((one) => ({
        ...one,
        customer: { ...one.customer, extra: { ...one.customer.extra, mapUrl: MAP } },
      })),
    );

  it('draws no total column, no sum to bring back and no sum in a sheet; the day’s range and each driver’s phone rows carry none either', async () => {
    atWidth('wide');
    const wide = openApp('/deliveries', { as: LAN, override: seesNoMoney });
    const groups = await screen.findAllByRole('heading', { level: 3 });
    expect(groups.length).toBeGreaterThan(0);
    const table = screen.getByRole('table', { name: 'Võ Thanh Tùng' });
    expect(rowsOf(table)[0]).toEqual([
      words.orders.requestNumber,
      words.orders.customer,
      words.orders.addressHeading,
      words.orders.orderNumber,
      words.orders.stateHeading,
    ]);
    await wholeLine();
    // no sum of money at all, a note's or a driver's
    expect(document.body.textContent).not.toContain(words.orders.money.replace('{{amount}}', ''));
    wide.unmount();

    atWidth('phone');
    const phone = openApp('/deliveries', { as: LAN, override: seesNoMoney });
    await wholeLine();
    expect(await screen.findAllByRole('heading', { level: 3 })).not.toHaveLength(0);
    expect(document.body.textContent).not.toContain(money(today[0].total!));
    phone.unmount();

    openApp(deliveriesAddress(DEMO_TODAY, addDays(DEMO_TODAY, 1)), {
      as: LAN,
      override: seesNoMoney,
    });
    await wholeLine();
    expect(await screen.findAllByRole('heading', { level: 3 })).not.toHaveLength(0);
    expect(document.body.textContent).not.toContain(money(today[0].total!));
  });

  it('a request with a map link shows it beside its address in the table, and a press on the link does not open the sheet', async () => {
    atWidth('wide');
    openApp('/deliveries', { as: LAN, override: withMap });
    const table = await screen.findByRole('table', { name: 'Võ Thanh Tùng' });
    const links = within(table).getAllByRole('link', { name: words.places.view });
    expect(links[0].getAttribute('href')).toBe(MAP);
    await userEvent.click(links[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a note that holds no sum for them and no note for the driver still opens on its information: the day, the driver and the destination', async () => {
    openApp(at(waiting), {
      as: LAN,
      override: (spied) => {
        seesNoMoney(spied);
        holdRequests(spied, [{ ...waiting, note: undefined }]);
      },
    });
    await heading(requestTitle(waiting.number));

    // from 768 the facts are a card, always in view, and no tab
    expect(screen.queryByRole('tab', { name: words.orders.tabInfo })).toBeNull();
    expect(screen.getByText(words.orders.noteDay)).toBeTruthy();
    expect(screen.getByText(waiting.driver.name)).toBeTruthy();
    expect(screen.getByText(waiting.customer.extra['address'] as string)).toBeTruthy();
    expect(screen.queryByText(words.orders.collectTotal)).toBeNull();
    expect(screen.queryByText(words.orders.note)).toBeNull();
    expect(screen.queryByText(words.orders.driverNote)).toBeNull();
  });

  /** The waiting note with these places for its customer, read by someone who may see deliveries and open no customer. */
  const destination = async (extra: Record<string, unknown>, width: 'phone' | 'rows' | 'wide') => {
    atWidth(width);
    const drawn = openApp(at(waiting), {
      as: LAN,
      override: (spied) => {
        seesNoMoney(spied);
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra } }]);
      },
    });
    await heading(requestTitle(waiting.number));
    return drawn;
  };
  const map = () => screen.queryByRole('link', { name: words.myDeliveries.mapButton });
  const call = () => screen.queryByRole('link', { name: words.myDeliveries.call });
  const ADDRESS = 'Nhà xe An Phú, Bến xe Miền Tây, 395 Kinh Dương Vương';

  it('says the address on its own line with the map to the saved link, else to a search for the address, to a reader who may open no customer', async () => {
    const saved = await destination({ address: ADDRESS, mapUrl: MAP, phone: '0908500029' }, 'wide');
    expect(screen.getByText(ADDRESS)).toBeTruthy();
    expect(screen.queryByRole('link', { name: waiting.customer.name })).toBeNull();
    expect(map()!.getAttribute('href')).toBe(MAP);
    saved.unmount();

    await destination({ address: ADDRESS }, 'wide');
    expect(map()!.getAttribute('href')).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`,
    );
  });

  it('has no map where there is no address', async () => {
    await destination({ phone: '0908500029' }, 'phone');
    expect(call()).toBeTruthy();
    expect(map()).toBeNull();
  });

  it.each(['rows', 'wide'] as const)(
    'offers “Gọi khách” on a phone and not at the width %s',
    async (width) => {
      const places = { address: ADDRESS, phone: '0908500029' };
      const phone = await destination(places, 'phone');
      expect(call()!.getAttribute('href')).toBe('tel:0908500029');
      phone.unmount();

      await destination(places, width);
      expect(call()).toBeNull();
      expect(map()).toBeTruthy();
      expect(screen.getByText(phoneShown('0908500029'))).toBeTruthy();
    },
  );

  it('draws no press on a computer for a customer who holds a phone alone', async () => {
    await destination({ phone: '0908500029' }, 'wide');
    expect(screen.getByText(phoneShown('0908500029'))).toBeTruthy();
    expect(call()).toBeNull();
    expect(map()).toBeNull();
    expect(screen.queryByText(words.contact.none)).toBeNull();
  });

  it('keeps both presses on the driver’s own page at every width', async () => {
    const mine = today.find((one) => one.state === 'waiting' && one.driver.code === 'EMP-0005')!;
    openApp(`/my-deliveries/${mine.id}`, { as: 'EMP-0005' });
    expect(await screen.findByRole('link', { name: words.myDeliveries.call })).toBeTruthy();
    expect(map()).toBeTruthy();
  });

  it('reads a picked line on the driver’s own page as its table', async () => {
    const mine = today.find((one) => one.state === 'waiting' && one.driver.code === 'EMP-0005')!;
    const picks = {
      fields: [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }],
      cells: [{ of: { size: 'M' }, quantity: mine.lines[0].quantity }],
    };
    const [line, ...rest] = mine.lines;
    openApp(`/my-deliveries/${mine.id}`, {
      as: 'EMP-0005',
      override: (spied) => holdRequests(spied, [{ ...mine, lines: [{ ...line, picks }, ...rest] }]),
    });
    expect(await screen.findByRole('columnheader', { name: 'M' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Size' })).toBeTruthy();
  });

  it('draws no address in the quick view of a customer who holds none', async () => {
    atWidth('wide');
    openApp('/deliveries', {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra: {} } }]),
    });
    await userEvent.click(await screen.findByRole('link', { name: waiting.number }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.queryByText(words.lists.columns.address)).toBeNull();
    expect(sheet.queryByRole('link', { name: words.places.view })).toBeNull();
  });

  it('says the address in the quick view with the map under it', async () => {
    atWidth('wide');
    openApp('/deliveries', { as: LAN, override: withMap });
    await userEvent.click(await screen.findByRole('link', { name: waiting.number }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText(waiting.customer.extra['address'] as string)).toBeTruthy();
    expect(sheet.getByRole('link', { name: words.places.view }).getAttribute('href')).toBe(MAP);
  });

  it('a walk-in buyer’s request says so in its sheet', async () => {
    atWidth('wide');
    const request = today.find((one) => one.state === 'waiting')!;
    openApp('/deliveries', {
      as: LAN,
      override: (spied) =>
        holdRequests(spied, [
          {
            ...request,
            customer: { walkIn: true, name: 'Khách lẻ', extra: { address: '1 Lê Lợi' } },
          },
        ]),
    });
    await userEvent.click(await screen.findByRole('link', { name: request.number }));
    expect(
      await within(await screen.findByRole('dialog')).findByText(words.orders.walkIn),
    ).toBeTruthy();
  });

  it('a company with its own steps moves the delivery by the status row’s press, which saves the move', async () => {
    atWidth('wide');
    const drawn = openApp(at(waiting), { as: LAN, ownStatuses: true });
    await heading(requestTitle(waiting.number));
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await userEvent.click(await screen.findByRole('button', { name: 'Picked up' }));
    await waitFor(() =>
      expect(drawn.api.moveDeliveryStatus).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        version,
        status: 'left',
      }),
    );
    expect(await screen.findByText('On its way')).toBeTruthy();
  });

  it('a company that names the cancel’s act has it on the press and in the question’s confirm', async () => {
    atWidth('wide');
    openApp(at(waiting), {
      as: LAN,
      override: saves({
        ...DEFAULT_LINE,
        cancelled: {
          ...DEFAULT_LINE.cancelled,
          note: {
            word: { vi: 'Đã hủy', en: 'Cancelled' },
            act: { vi: 'Bỏ yêu cầu', en: 'Drop the request' },
          },
        },
      }),
    });
    await heading(requestTitle(waiting.number));
    await userEvent.click(await screen.findByRole('button', { name: 'Drop the request' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Drop the request' })).toBeTruthy();
    expect(dialog.getByText(`${waiting.number} · ${waiting.customer.name}`)).toBeTruthy();
  });
});
