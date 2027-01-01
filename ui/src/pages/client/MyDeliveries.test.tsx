import type { OrderCustomer } from '@credo/shared';
import {
  addDays,
  customerIdOf,
  DAY_CLOSED,
  DEFAULT_FLOW,
  photoAddressRequestOf,
  normalisePhone,
  newFiledId,
  madeOn,
  statusWord,
  toCollectOf,
} from '@credo/shared';
import {
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
  demoId,
} from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { daysRead, holdRequests, versionAt, wholeLine, windowFor } from '../../../tests/deliveries';
import { DAYS_A_BATCH } from '../../copies';
import { changeCodes } from '../../../tests/codes';
import { openApp, person } from '../../../tests/open';
import { refusedWith } from '../../../tests/refused';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { dayOf, minuteOf, shownDay } from '../../day';

import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.en;
/** The word the badge draws for a status of a company that sets nothing: the default flow's own. */
const flowWord = (kind: 'order' | 'request', status: string) =>
  statusWord(DEFAULT_FLOW, kind, status, 'en')!;
const TUNG = 'EMP-0005';
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
const heading = (name: string | RegExp, level = 2) => screen.findByRole('heading', { level, name });

const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === TUNG);
const codeOfCustomer = (customer: OrderCustomer): string =>
  'code' in customer ? customer.code : '';

const waiting = todays.find((one) => one.state === 'waiting')!;
const delivered = todays.find((one) => one.state === 'delivered')!;
const cancelled = todays.find((one) => one.state === 'cancelled')!;
const mine = DEMO_DELIVERIES.filter((one) => one.driver.code === TUNG);
/** What the delivered and the not delivered tabs hold: the last seven days. */
const recent = (state: string) =>
  mine.filter((one) => one.state === state && one.day > addDays(DEMO_TODAY, -7));
/** The delivery's day as the driver's page says it (today is the demo's). */
const dayWords = (day: string) => {
  const date = shownDay(day, 'en');
  return day === DEMO_TODAY
    ? words.myDeliveries.forToday.replace('{{date}}', date)
    : day === addDays(DEMO_TODAY, 1)
      ? words.myDeliveries.forTomorrow.replace('{{date}}', date)
      : words.myDeliveries.forOtherDay.replace('{{date}}', date);
};
/** The warning that the office moved the day, the photo kept. */
const movedWords = (day: string) =>
  `${words.myDeliveries.dayMoved.replace('{{day}}', dayWords(day))} ${words.myDeliveries.dayMovedPress.replace('{{button}}', words.myDeliveries.send)}`;
/** The card of a request in the list, by its number. */
const cardOf = (number: string) =>
  screen.getByText(number).closest<HTMLElement>('[data-testid="driver-card"]')!;
/** A row's number where the row says its day too: the dot ends the number's piece. */
const dated = (number: string) => `${number} ·`;
/** The way back the page draws, apart from the menu's own link of the same name. */
const wayBack = () =>
  within(screen.getByRole('main')).getByRole('link', { name: words.myDeliveries.back });
const tabs = () => screen.findAllByRole('tab');
/** A tab of the driver's page: its word, then its count pill. */
const tab = (word: string, count: number) => screen.getByRole('tab', { name: `${word}${count}` });
/** The cards drawn: each a row, a link to the note, with the customer, the money to collect, the address and the number. */
const cardsOn = () => screen.findAllByTestId('driver-card');
/** The link of a card to its page: the card itself. */
const openOf = (card: HTMLElement) => card;
const at = (request: { day: string; id: string }) => `/my-deliveries/${request.id}`;

/** The picture the camera gives: the data set's drawn one, as a file. */
const picture = () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  return new File([bytes], 'photo.png', { type: 'image/png' });
};
const cameraField = () => screen.findByLabelText<HTMLInputElement>(words.myDeliveries.photoField);
const take = async () => {
  await userEvent.upload(await cameraField(), picture());
  return await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
};
const opened = () => screen.findByRole('button', { name: words.myDeliveries.deliver });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the driver’s landing', () => {
  it('A driver is a person of the staff whom the root allows to deliver: on a phone their menu holds Home and My deliveries; the root, and anyone not allowed to deliver, has no such page', async () => {
    const drawn = openApp('/my-deliveries', { as: TUNG });

    expect(await heading(words.nav.myDeliveries)).toBeTruthy();
    expect(
      menu()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([words.nav.home, words.nav.myDeliveries]);
    // the last 90 days, each once, five at a time from the newest
    await waitFor(() => expect([...daysRead(drawn.api)].sort()).toEqual(windowFor(DEMO_TODAY)));
    expect(daysRead(drawn.api).slice(0, 5)).toEqual(
      Array.from({ length: 5 }, (_, back) => addDays(DEMO_TODAY, 1 - back)),
    );
    drawn.unmount();

    // the root lands on orders and is refused the driver's pages by their addresses
    for (const path of ['/my-deliveries', at(waiting)]) {
      const root = openApp(path);
      expect(
        await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
        path,
      ).toBeTruthy();
      expect(root.api.deliveriesCopy, path).not.toHaveBeenCalled();
      expect(menu().queryByRole('link', { name: words.nav.myDeliveries }), path).toBeNull();
      root.unmount();
    }
    // the office holds no right to deliver: no such page in its menu, and none by its address
    const office = openApp('/my-deliveries', { as: 'EMP-0001' });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
    expect(menu().queryByRole('link', { name: words.nav.myDeliveries })).toBeNull();
    office.unmount();
    // a driver whom the root stopped allowing to deliver is allowed nothing
    openApp('/my-deliveries', { as: TUNG, noDrivers: true });
    expect(await heading(words.nothing.title)).toBeTruthy();
  });
});

describe('My deliveries', () => {
  it('My deliveries opens on the first tab holding a delivery, each tab saying how many it holds; a card has its number, customer, address and total to collect; another driver’s request is never listed', async () => {
    openApp('/my-deliveries', { as: TUNG });

    const cards = await cardsOn();
    const waits = mine.filter((one) => one.state === 'waiting');
    expect(cards.map((card) => openOf(card).getAttribute('href')).sort()).toEqual(
      waits.map((one) => at(one)).sort(),
    );
    const first = cards.find((card) => openOf(card).getAttribute('href') === at(waiting))!;
    expect(first.textContent).toBe(
      `${waiting.customer.name}${money(toCollectOf(waiting)!)}${waiting.customer.extra['address'] as string}${waiting.number}`,
    );
    await tabs();
    expect(tab(flowWord('request', 'waiting'), waits.length).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(tab(words.orders.state.delivered, recent('delivered').length)).toBeTruthy();
    expect(tab(words.myDeliveries.tabNot, recent('cancelled').length)).toBeTruthy();
    expect(
      screen.queryByText(DEMO_DELIVERIES.find((one) => one.driver.code === 'EMP-0006')!.number),
    ).toBeNull();
  });

  it('holds the open tab in the address; the delivered tab lists the last seven days, the newest first, a group a day; the not delivered tab says why a delivery was called off', async () => {
    const calledOff = {
      ...cancelled,
      id: newFiledId('deliveries', DEMO_TODAY, demoId(810)),
      number: 'GH-90010',
      cancelReason: 'Customer away',
    };
    const old = {
      ...delivered,
      id: newFiledId('deliveries', addDays(DEMO_TODAY, -9), demoId(811)),
      number: 'GH-90011',
      day: addDays(DEMO_TODAY, -9),
    };
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => holdRequests(spied, [...mine, calledOff, old]),
    });
    await cardsOn();
    await userEvent.click(await screen.findByRole('tab', { name: /^Delivered\d+/ }));
    const done = await screen.findAllByTestId('driver-card');
    expect(done.map((card) => openOf(card).getAttribute('href'))).not.toContain(at(old));
    const days = [...new Set(recent('delivered').map((one) => one.day))].sort().reverse();
    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual(
      days.map((one) => {
        const shown = shownDay(one, 'en');
        if (one === DEMO_TODAY) return `${words.orders.dayToday} · ${shown}`;
        return one === addDays(DEMO_TODAY, -1) ? `${words.orders.dayYesterday} · ${shown}` : shown;
      }),
    );
    expect(screen.getAllByText(/^\d+ notes?$/).map((one) => one.textContent)).toEqual(
      days.map((one) =>
        words.orders.notesOf.replace(
          '{{n}}',
          String(recent('delivered').filter((row) => row.day === one).length),
        ),
      ),
    );
    expect(screen.queryByText(old.number)).toBeNull();
    await userEvent.click(
      screen.getByRole('tab', { name: new RegExp(`^${words.myDeliveries.tabNot}\\d+`) }),
    );
    expect(await screen.findByText(calledOff.number)).toBeTruthy();
    expect(
      screen.getByText(words.orders.cancelledWhy.replace('{{reason}}', 'Customer away')),
    ).toBeTruthy();
    // the empty tab says so
    document.body.innerHTML = '';
    openApp('/my-deliveries?tab=cancelled', {
      as: TUNG,
      override: (spied) => holdRequests(spied, [waiting]),
    });
    expect(await screen.findByText(words.myDeliveries.tabEmpty)).toBeTruthy();
  });

  it('groups a waiting tab late, today, tomorrow and later, each with its count, and marks a late or an urgent card', async () => {
    // "Gấp" is the order's own flag (a person marked it), never a rule on dates
    const make = (n: number, day: string, made: string, urgent = false) => ({
      ...waiting,
      id: newFiledId('deliveries', made, demoId(820 + n)),
      number: `GH-9002${n}`,
      day,
      order: { ...waiting.order, ...(urgent ? { urgent: true as const } : {}) },
    });
    const late = make(1, addDays(DEMO_TODAY, -2), addDays(DEMO_TODAY, -5));
    const today = make(2, DEMO_TODAY, DEMO_TODAY, true);
    const tomorrow = make(3, addDays(DEMO_TODAY, 1), addDays(DEMO_TODAY, -1));
    const later = make(4, addDays(DEMO_TODAY, 3), addDays(DEMO_TODAY, -1));
    expect(late.order.urgent).toBeUndefined();
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => holdRequests(spied, [late, today, tomorrow, later]),
    });
    await screen.findByText(dated(late.number));
    const heads = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(heads).toEqual([
      words.orders.late,
      words.orders.dayToday,
      words.orders.dayTomorrow,
      words.myDeliveries.later,
    ]);
    expect(screen.getAllByText(words.orders.notesOf.replace('{{n}}', '1'))).toHaveLength(4);
    // the late and the later groups hold more than one day, so their rows say which
    const card = (one: { number: string }) =>
      cardOf(one === late || one === later ? dated(one.number) : one.number);
    expect(within(card(late)).getByText(words.orders.late)).toBeTruthy();
    expect(within(card(today)).getByText(words.orders.urgent)).toBeTruthy();
    expect(within(card(tomorrow)).queryByText(words.orders.late)).toBeNull();
    expect(within(card(later)).queryByText(words.orders.urgent)).toBeNull();

    // "Lọc" narrows by the day, in a sheet of the days as radio rows; and "Chỉ gấp" by the urgent ones
    const filterDay = (day: string) =>
      screen.getByRole('button', { name: words.myDeliveries.filterDay.replace('{{day}}', day) });
    await userEvent.click(filterDay(words.myDeliveries.allDays));
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.late }));
    await waitFor(() => expect(screen.queryByText(today.number)).toBeNull());
    expect(screen.getByText(dated(late.number))).toBeTruthy();
    expect(screen.queryByText(tomorrow.number)).toBeNull();
    await userEvent.click(filterDay(words.orders.late));
    await userEvent.click(await screen.findByRole('radio', { name: words.myDeliveries.allDays }));
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.onlyUrgent }));
    expect(
      screen
        .getByRole('button', { name: words.myDeliveries.onlyUrgent })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText(today.number)).toBeTruthy();
    expect(screen.queryByText(dated(late.number))).toBeNull();
    // the tab's count stays the whole
    expect(tab(flowWord('request', 'waiting'), 4)).toBeTruthy();
  });

  it('says no status on a delivered row, which its tab says, and no day where the group is one day’s', async () => {
    openApp('/my-deliveries?tab=delivered', { as: TUNG });
    const done = await screen.findAllByTestId('driver-card');
    for (const card of done) {
      expect(within(card).queryByText(words.orders.state.delivered)).toBeNull();
      expect(within(card).queryByText(/^due /)).toBeNull();
    }
    document.body.innerHTML = '';

    const tomorrow = {
      ...waiting,
      id: newFiledId('deliveries', DEMO_TODAY, demoId(850)),
      day: addDays(DEMO_TODAY, 1),
    };
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => holdRequests(spied, [tomorrow]),
    });
    await screen.findByText(tomorrow.number);
    expect(within(cardOf(tomorrow.number)).queryByText(/^due /)).toBeNull();
  });

  it('says on a row of an earlier day from when it is, and puts an urgent note before the others of its group', async () => {
    const make = (n: number, urgent: boolean) => ({
      ...waiting,
      id: newFiledId('deliveries', DEMO_TODAY, demoId(840 + n)),
      number: `GH-9003${n}`,
      day: DEMO_TODAY,
      order: { ...waiting.order, ...(urgent ? { urgent: true as const } : {}) },
    });
    const plain = make(1, false);
    const urgent = make(2, true);
    const old = {
      ...make(3, false),
      day: addDays(DEMO_TODAY, -3),
      id: newFiledId('deliveries', addDays(DEMO_TODAY, -3), demoId(843)),
    };
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => holdRequests(spied, [plain, urgent, old]),
    });
    await cardsOn();

    const numbers = screen.getAllByText(/^GH-9003/).map((one) => one.textContent);
    expect(numbers).toEqual([dated(old.number), urgent.number, plain.number]);
    const day = shownDay(old.day, 'en');
    expect(
      within(cardOf(dated(old.number))).getByText(
        words.myDeliveries.sinceShort.replace('{{date}}', day),
      ),
    ).toBeTruthy();
    expect(within(cardOf(plain.number)).queryByText(/^due /)).toBeNull();
  });

  it('from 768 draws the days’ radios in a popover under the button, and on a phone in the sheet', async () => {
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const drawn = openApp('/my-deliveries', { as: TUNG });
      await cardsOn();
      const button = screen.getByRole('button', {
        name: words.myDeliveries.filterDay.replace('{{day}}', words.myDeliveries.allDays),
      });
      expect(button.getAttribute('aria-expanded')).toBe(width === 'wide' ? 'false' : null);
      await userEvent.click(button);
      const radio = await screen.findByRole('radio', { name: words.orders.dayToday });
      expect(radio.closest('.mantine-Drawer-content') === null).toBe(width === 'wide');
      await userEvent.click(radio);
      await waitFor(() =>
        expect(screen.queryByRole('radio', { name: words.orders.dayToday })).toBeNull(),
      );
      expect(
        screen.getByRole('button', {
          name: words.myDeliveries.filterDay.replace('{{day}}', words.orders.dayToday),
        }),
      ).toBeTruthy();
      drawn.unmount();
    }
  });

  it('closes the filter sheet without choosing, and keeps every day', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: TUNG });
    await cardsOn();
    const open = () =>
      screen.getByRole('button', {
        name: words.myDeliveries.filterDay.replace('{{day}}', words.myDeliveries.allDays),
      });

    await userEvent.click(open());
    expect(await screen.findByRole('radio', { name: words.orders.late })).toBeTruthy();
    await userEvent.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: words.orders.late })).toBeNull(),
    );
    expect(open()).toBeTruthy();
  });

  it('says it is empty on a day with none, reads a customer with no address as a blank line, and tries again after a failure', async () => {
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => holdRequests(spied, []),
    });
    expect(await screen.findByText(words.myDeliveries.tabEmpty)).toBeTruthy();
    document.body.innerHTML = '';

    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) =>
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra: {} } }]),
    });
    expect(await cardsOn()).toHaveLength(1);
    document.body.innerHTML = '';

    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied) => {
        for (let day = 0; day < DAYS_A_BATCH; day += 1) {
          spied.deliveriesCopy.mockRejectedValueOnce(new ApiError(503));
        }
      },
    });
    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await cardsOn()).toHaveLength(1);
  });

  it('draws what the days read so far hold as the batches come, the oldest day’s waiting request first; where a batch could not be read it stops there, says so with a press to try again, and never says there is none', async () => {
    // each made on the day it is for, but the oldest in a batch of its own: five days a batch, newest first
    const earlier = {
      ...waiting,
      id: newFiledId('deliveries', addDays(DEMO_TODAY, -1), demoId(801)),
      number: 'GH-90001',
      day: addDays(DEMO_TODAY, -1),
    };
    const oldest = {
      ...earlier,
      id: newFiledId('deliveries', addDays(DEMO_TODAY, -8), demoId(802)),
      number: 'GH-90002',
      day: addDays(DEMO_TODAY, -2),
    };
    // the same day as `earlier`, with a lower number and made in another list: the day first, then the number
    const tie = {
      ...earlier,
      id: newFiledId('deliveries', addDays(DEMO_TODAY, -7), demoId(803)),
      number: 'GH-90000',
    };
    const todays = {
      ...waiting,
      id: newFiledId('deliveries', DEMO_TODAY, demoId(800)),
      day: DEMO_TODAY,
    };
    const first = (day: string) => day > addDays(DEMO_TODAY, 1 - DAYS_A_BATCH);
    /** The page where only the first batch is read, until the rest are let go or fail. */
    const opened = (rest: 'late' | 'failed') => {
      let letGo: () => void = () => undefined;
      const late = new Promise<void>((resolve) => (letGo = resolve));
      openApp('/my-deliveries', {
        as: TUNG,
        override: (spied) => {
          holdRequests(spied, [todays, earlier, oldest, tie]);
          const read = spied.deliveriesCopy.getMockImplementation()!;
          spied.deliveriesCopy.mockImplementation(async (day, version) => {
            if (!first(day) && rest === 'failed') throw new ApiError(503);
            if (!first(day)) await late;
            return await read(day, version);
          });
        },
      });
      return letGo;
    };

    const letGo = opened('late');
    expect(await screen.findByText(waiting.number)).toBeTruthy();
    expect(screen.getByText(dated(earlier.number))).toBeTruthy();
    expect(screen.queryByText(dated(oldest.number))).toBeNull();
    // the list is drawn and says it grows, how far back it is read
    expect((await screen.findByRole('status')).textContent).toContain(
      words.madeDays.growing
        .replace('{{noun}}', words.madeDays.noun.deliveries)
        .replace('{{day}}', '1 Nov 2026'),
    );
    letGo();
    expect(await screen.findByText(dated(oldest.number))).toBeTruthy();
    // the earlier days' waiting requests, the oldest day first
    expect((await screen.findAllByText(/^GH-9000/)).map((one) => one.textContent)).toEqual([
      dated(oldest.number),
      dated(tie.number),
      dated(earlier.number),
    ]);
    await wholeLine();
    expect(screen.queryByTestId('copy-failed')).toBeNull();
    document.body.innerHTML = '';

    opened('failed');
    expect(await screen.findByText(dated(earlier.number))).toBeTruthy();
    // the reading stopped at the first day of the second batch: its press is there, and no "none"
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(
      screen.getByText(
        words.madeDays.stopped
          .replace('{{noun}}', words.madeDays.noun.deliveries)
          .replace('{{day}}', '1 Nov 2026'),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(dated(oldest.number))).toBeNull();
    expect(screen.queryByText(words.myDeliveries.tabEmpty)).toBeNull();
  });
});

describe('a request’s address', () => {
  it('names none where it is no delivery’s id, or the address of before with the day in it, and asks no list', async () => {
    const drawn = openApp(`/my-deliveries/${demoId(999)}`, { as: TUNG });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
    expect(wayBack().getAttribute('href')).toBe('/my-deliveries');
    expect(daysRead(drawn.api)).toEqual([]);
    drawn.unmount();

    openApp(`/my-deliveries/${DEMO_TODAY}/${demoId(998)}`, { as: TUNG });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
  });
});

/** The page's head: "Delivery note <number>", whole, as its heading. */
const numbered = (number: string) =>
  screen.findByRole('heading', { name: words.orders.requestTitle.replace('{{number}}', number) });
/** The goods of the page: a row a line, its name with its code, then the quantity and the unit. */
const goodsRows = () =>
  [
    ...screen.getByRole('heading', { level: 2, name: words.myDeliveries.goods }).nextElementSibling!
      .children,
  ] as HTMLElement[];

describe('a request opened on the phone', () => {
  it('A request opened on the phone shows the customer’s name, phone (a tap calls it) and address, each product with its unit and quantity, the total to collect, and one button, Delivered', async () => {
    openApp(at(waiting), { as: TUNG });

    expect(await numbered(waiting.number)).toBeTruthy();
    expect(screen.getByText(waiting.customer.name)).toBeTruthy();
    const phone = waiting.customer.extra['phone'] as string;
    expect(screen.getByRole('link', { name: words.myDeliveries.call }).getAttribute('href')).toBe(
      `tel:${normalisePhone(phone)}`,
    );
    expect(screen.getByText(waiting.customer.extra['address'] as string)).toBeTruthy();
    // the goods as rows, no price and no amount for a driver: the name and the code, the quantity and the unit
    expect(goodsRows().map((row) => row.textContent)).toEqual(
      waiting.lines.map(
        (line) =>
          `${line.name}${line.code}${new Intl.NumberFormat('en').format(line.quantity)} ${line.unit}`,
      ),
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(words.myDeliveries.collectLabel)).toBeTruthy();
    expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
    expect(screen.getByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
  });

  it('A request opened on a phone draws the same page: the goods as rows without a price or an amount, and the money to collect last of the figures', async () => {
    atWidth('phone');
    openApp(at(waiting), { as: TUNG });

    await numbered(waiting.number);
    expect(screen.queryByRole('table')).toBeNull();
    const rows = goodsRows();
    expect(rows).toHaveLength(waiting.lines.length);
    waiting.lines.forEach((line, at) => {
      expect(rows[at].textContent).toContain(`${line.name}${line.code}`);
      expect(rows[at].textContent).toContain(
        `${new Intl.NumberFormat('en').format(line.quantity)} ${line.unit}`,
      );
      expect(rows[at].textContent).not.toContain(money(line.amount!));
    });
    expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
  });

  it('reads a customer with no phone and no address, and says so of a request that is not there, another driver’s the same', async () => {
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra: {} } }]),
    });
    expect(await numbered(waiting.number)).toBeTruthy();
    // nothing to call or to open: one line says so, and no press is drawn greyed
    expect(screen.getByText(words.contact.none)).toBeTruthy();
    for (const name of [words.myDeliveries.call, words.myDeliveries.mapButton]) {
      expect(screen.queryByRole('link', { name })).toBeNull();
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    document.body.innerHTML = '';

    const another = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.code !== TUNG,
    )!;
    for (const id of [newFiledId('deliveries', DEMO_TODAY, demoId(999)), another.id]) {
      const drawn = openApp(at({ day: DEMO_TODAY, id }), { as: TUNG });
      expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
      expect(wayBack().getAttribute('href')).toBe('/my-deliveries');
      expect(screen.queryByText(another.number)).toBeNull();
      drawn.unmount();
    }
  });
});

describe('a request opened on the phone, as a card', () => {
  it('draws the card (the way back, the number whole with its status and the day), the customer with the call and the map, the money, the goods open under their title, and the main press', async () => {
    atWidth('phone');
    openApp(at(waiting), { as: TUNG });

    expect(await numbered(waiting.number)).toBeTruthy();
    const bar = wayBack();
    expect(bar.getAttribute('href')).toBe('/my-deliveries');
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    expect(
      screen.getByText(
        words.myDeliveries.forToday.replace('{{date}}', shownDay('2026-11-04', 'en')),
      ),
    ).toBeTruthy();
    expect(screen.getByText(waiting.customer.name)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.myDeliveries.mapButton })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: words.myDeliveries.goods })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.goods })).toBeNull();
    expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
    // the bar holds the way back and the main press; the photo's presses take its place
    await userEvent.upload(await cameraField(), picture());
    await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    for (const name of [words.myDeliveries.send, words.myDeliveries.addPhoto]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('a delivered one of an open day opens its proof with no fold, and a quiet press for a photo forgotten beside the way back', async () => {
    atWidth('phone');
    openApp(at(delivered), { as: TUNG });

    expect(await numbered(delivered.number)).toBeTruthy();
    expect(screen.getByText(new RegExp(words.orders.deliveredAt.split('{{')[0]))).toBeTruthy();
    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.proofTitle })).toBeNull();
    expect(screen.getByRole('button', { name: words.myDeliveries.addPhoto })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
  });

  it('says when a delivered note was delivered beside its badge, and only that it is where the time was not kept', async () => {
    atWidth('phone');
    openApp(at(delivered), { as: TUNG });
    expect(
      (await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0]))).textContent,
    ).toMatch(/^Delivered at \d/);
    document.body.innerHTML = '';

    openApp(at(delivered), {
      as: TUNG,
      override: (spied) => holdRequests(spied, [{ ...delivered, deliveredAt: undefined }]),
    });
    expect(await screen.findByText(words.orders.state.delivered)).toBeTruthy();
    expect(screen.queryByText(new RegExp(words.orders.deliveredAt.split('{{')[0]))).toBeNull();
  });

  it('marks an urgent waiting request “Gấp” beside its number, and says there is nothing to collect where the total is nothing', async () => {
    atWidth('phone');
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        holdRequests(spied, [
          { ...waiting, collect: 0, order: { ...waiting.order, urgent: true as const } },
        ]),
    });

    expect(await numbered(waiting.number)).toBeTruthy();
    expect(screen.getByText(words.orders.urgent)).toBeTruthy();
    expect(screen.getByText(words.myDeliveries.noCollect)).toBeTruthy();
  });

  it('draws the copy of the number as its own button where it is the note’s only act, waiting or delivered, no “⋯”', async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    atWidth('phone');
    for (const note of [waiting, delivered]) {
      const drawn = openApp(at(note), { as: TUNG });
      await numbered(note.number);

      expect(screen.queryByRole('button', { name: words.orders.requestActs })).toBeNull();
      await user.click(screen.getByRole('button', { name: words.orders.menuCopy }));
      expect(copy).toHaveBeenLastCalledWith(note.number);
      drawn.unmount();
    }
  });

  it('on a PC the page is the same card: the number, the customer, the goods and the main press', async () => {
    openApp(at(waiting), { as: TUNG });

    await numbered(waiting.number);
    expect(screen.getByText(waiting.customer.name)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
  });
});

describe('Delivered', () => {
  it('Delivered opens the phone’s camera; the photo is shown before it is sent, to send or to take again; the phone makes it smaller first; without a photo nothing is delivered', async () => {
    const drawn = openApp(at(waiting), { as: TUNG });
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click');
    const camera = await cameraField();
    expect(camera.getAttribute('capture')).toBe('environment');
    expect(camera.getAttribute('accept')).toBe('image/*');

    await userEvent.click(await opened());
    expect(clicked).toHaveBeenCalledTimes(1);
    clicked.mockClear();
    // nothing is chosen yet: nothing is sent, and there is no Send
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(drawn.api.deliver).not.toHaveBeenCalled();

    // the picture is shown, with Send and a way to take another
    const preview = await take();
    expect(preview.getAttribute('src')).toBe(DEMO_WALK_PROOF);
    // the line under it counts the photos, and says no more
    expect(screen.getByText('Photo 1/5')).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    clicked.mockClear();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.addPhoto }));
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('A picture the phone cannot use asks for another photo and sends nothing; a chosen file with none given is ignored', async () => {
    const drawn = openApp(at(waiting), {
      as: TUNG,
      language: 'en',
    });
    const camera = await cameraField();
    fireEvent.change(camera, { target: { files: [] } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    // a stand-in that cannot read the picture, as the browser's can fail on a file it does not read
    document.body.innerHTML = '';
    const failing = openApp(at(waiting), {
      as: TUNG,
      shrink: () => Promise.reject(new Error('no')),
    });
    await userEvent.upload(await cameraField(), picture());
    expect((await screen.findByRole('alert')).textContent).toBe(words.myDeliveries.unusable);
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(failing.api.deliver).not.toHaveBeenCalled();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
  });

  it('several photos to one note: each shot is added and counted, one is drawn whole and the others are thumbnails, a × lets one go, the sixth is not offered, and the send puts each kept photo in turn then names the kept ids', async () => {
    const drawn = openApp(at(waiting), { as: TUNG });
    await take();
    expect(screen.getByText('Photo 1/5')).toBeTruthy();
    // no thumbnails while there is one
    expect(screen.queryByRole('img', { name: 'Photo 1' })).toBeNull();
    for (let at = 2; at <= 3; at++) await userEvent.upload(await cameraField(), picture());
    expect(await screen.findByText('Photo 3/5')).toBeTruthy();
    // the newest is drawn whole, the two before it are thumbnails
    expect(screen.getAllByRole('img', { name: words.myDeliveries.photoAlt })).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Photo 1' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Photo 2' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Photo 3' })).toBeNull();
    // a press on a thumbnail draws that one whole, the newest becoming a thumbnail
    await userEvent.click(screen.getByRole('img', { name: 'Photo 1' }));
    expect(screen.getByRole('img', { name: 'Photo 3' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Photo 1' })).toBeNull();
    // a thumbnail's × lets that photo go
    await userEvent.click(
      screen.getAllByRole('button', { name: words.myDeliveries.removePhoto })[1],
    );
    expect(await screen.findByText('Photo 2/5')).toBeTruthy();
    // the shown one's × falls back to the newest
    await userEvent.click(
      screen.getAllByRole('button', { name: words.myDeliveries.removePhoto })[0],
    );
    expect(await screen.findByText('Photo 1/5')).toBeTruthy();
    // up to five, the add press gone at five
    for (let at = 2; at <= 5; at++) await userEvent.upload(await cameraField(), picture());
    expect(await screen.findByText('Photo 5/5')).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.addPhoto })).toBeNull();
    await userEvent.upload(await cameraField(), picture());
    expect(screen.getByText('Photo 5/5')).toBeTruthy();
    await userEvent.click(
      screen.getAllByRole('button', { name: words.myDeliveries.removePhoto })[0],
    );
    expect(await screen.findByRole('button', { name: words.myDeliveries.addPhoto })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
    expect(drawn.api.askPhotoAddress).toHaveBeenCalledTimes(4);
    expect(drawn.api.putPhoto).toHaveBeenCalledTimes(4);
    const ids = vi.mocked(drawn.api.askPhotoAddress).mock.calls.map(([, ask]) => ask.id);
    expect(new Set(ids).size).toBe(4);
    expect(drawn.api.deliver).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version: expect.any(String) as string,
      photos: ids as string[],
    });
    // the office reads the four pictures
    const read = await drawn.api.getDeliveryPhoto(waiting.id);
    expect(read.photos).toHaveLength(4);
  });

  it('Delivered is the whole request, marked once: once sent, the phone reads Delivered with the photo and who took it and when, and the order is Fulfilled', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // the phone's clock when the picture reaches the page, which the ask carries as the photo's time
    const shot = Date.UTC(2026, 11, 19, 3, 42);
    vi.setSystemTime(shot);
    const drawn = openApp(at(waiting), { as: TUNG });
    await take();
    vi.setSystemTime(shot + 90_000);
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    // the photo first: an address is asked for, the picture goes to it, then the request is marked
    expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      ...photoAddressRequestOf(DEMO_WALK_PROOF),
      id: expect.any(String) as string,
      takenAt: shot,
      // a file chosen from 768, never a camera's shot: no place goes with it
      source: 'file',
      // the page says afterwards that the picture arrived
      confirm: true,
    });
    expect(drawn.api.putPhoto).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(
        new RegExp(`^https://photos.invalid/upload/${waiting.id}/[0-9A-Z]{26}$`),
      ) as string,
      DEMO_WALK_PROOF,
    );
    expect(drawn.api.deliver).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
      photos: [expect.any(String) as string],
    });
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.delivered)).toBeTruthy();
    // the photo is read back from the request's own route, and nothing is left to press
    const proof = await screen.findByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(proof.getAttribute('src')).toBe(DEMO_WALK_PROOF);
    expect(drawn.api.getDeliveryPhoto).toHaveBeenCalledWith(waiting.id);
    // one muted line under the picture: who sent it from a file, and when the phone said it was taken (not when it was sent)
    expect(
      screen.getByText(
        words.orders.proofTakenFile
          .replace('{{name}}', waiting.driver.name)
          .replace('{{time}}', minuteOf(shot, 'en'))
          .replace('{{day}}', dayOf(shot, 'en')),
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    // nothing is left to do: only the quiet press for a photo forgotten
    expect(await screen.findByRole('button', { name: words.myDeliveries.addPhoto })).toBeTruthy();
    // the list now holds it among the delivered
    await userEvent.click(screen.getByRole('link', { name: words.myDeliveries.toList }));
    const cards = await cardsOn();
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain(
      words.orders.state.delivered,
    );
    expect(cards.map((card) => card.textContent).join()).toContain(waiting.number);
  });

  it('A request already delivered opens with its photo and no button', async () => {
    openApp(at(delivered), { as: TUNG });

    const proofs = await screen.findAllByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(proofs.map((one) => one.getAttribute('src'))).toEqual(
      DEMO_DELIVERY_PHOTOS[delivered.id],
    );
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
  });
});

describe('Delivered, when it goes wrong', () => {
  it('A request the office cancelled before Delivered was sent tells the driver so, and nothing is delivered', async () => {
    const drawn = openApp(at(waiting), { as: TUNG, cue: 'deliver:409' });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect(await screen.findByText(words.orders.state.cancelled)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
    // the photo arrived before the refusal: none is held, and the cancelled note's photos are read
    expect(screen.queryByText(words.myDeliveries.notSent.replace('{{count}}', '1'))).toBeNull();
    await waitFor(() => expect(drawn.api.getDeliveryPhoto).toHaveBeenCalledWith(waiting.id));
  });

  it('A send that fails says so, keeps the photo on the phone, and sends it again on a tap', async () => {
    const drawn = openApp(at(waiting), { as: TUNG, cue: 'deliver:503' });
    await take();
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      `${words.myDeliveries.notReported}${words.myDeliveries.unsentAgain}`,
    );
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();

    // the press now reads Send again
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.resend }));

    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledTimes(2));
    expect(drawn.api.deliver).toHaveBeenLastCalledWith(waiting.id, {
      version,
      photos: [expect.any(String) as string],
    });
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();
  });

  it('A request whose delivery day was closed meanwhile is refused with the words that send the driver to the office, and the photo stays on the phone', async () => {
    const closed = refusedWith(DAY_CLOSED);
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) => spied.deliver.mockImplementation((...ask) => closed.deliver(...ask)),
    });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      `${words.myDeliveries.notReported}${words.myDeliveries.dayClosed}`,
    );
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
  });

  it('A photo that cannot be sent (no answer, or the store refused it) stays on the phone, says it was not sent, leaves the request waiting and marks nothing delivered, and Send again asks for a new address', async () => {
    for (const cue of ['putPhoto:silent', 'putPhoto:503']) {
      const drawn = openApp(at(waiting), { as: TUNG, cue });
      await take();
      const version = await versionAt(drawn.api, waiting.day, waiting.id);

      await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

      // the network is named only where no answer came
      expect((await screen.findByRole('alert')).textContent, cue).toBe(
        words.myDeliveries.notReported +
          words.myDeliveries[cue.endsWith('silent') ? 'unsentText' : 'unsentAgain'],
      );
      expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
      expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
      expect(drawn.api.deliver).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.resend }));

      expect(
        await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
      ).toBeTruthy();
      expect(drawn.api.askPhotoAddress).toHaveBeenCalledTimes(2);
      expect(drawn.api.putPhoto).toHaveBeenCalledTimes(2);
      expect(drawn.api.deliver).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        version,
        photos: [expect.any(String) as string],
      });
      document.body.innerHTML = '';
    }
  });

  it('A Delivered pressed over the old day, the office having moved the delivery meanwhile, is refused with the new day shown and the photo kept; pressed again it is delivered over the new version with that photo', async () => {
    const later = addDays(waiting.day, 2);
    const moved = { v: demoId(9000), record: { ...waiting, day: later } };
    const drawn = openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        spied.deliver.mockResolvedValueOnce({ kind: 'conflict', current: moved }),
    });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(movedWords(later));
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    // the head says the new day
    expect(screen.getByText(dayWords(later))).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledTimes(2));
    expect(drawn.api.deliver).toHaveBeenLastCalledWith(waiting.id, {
      version: moved.v,
      photos: [expect.any(String) as string],
    });
    expect(drawn.api.putPhoto).toHaveBeenCalledTimes(2);
  });

  it('A delivery the office moves while its photo waits is said over the press as soon as the phone takes the move in by its own ask, the photo kept, and the driver may still send it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const later = addDays(waiting.day, 2);
    const moved = { v: demoId(9001), record: { ...waiting, day: later } };
    let office = false;
    const drawn = openApp(at(waiting), {
      as: TUNG,
      override: (spied, original) =>
        spied.checkCopies.mockImplementation(async (held) => {
          const read = await original.checkCopies(held);
          const name = `deliveries/${madeOn(waiting.id)}`;
          return office && name in held
            ? {
                ...read,
                moved: {
                  ...read.moved,
                  [name]: { version: demoId(9002), data: { records: [moved] } },
                },
              }
            : read;
        }),
    });
    await take();
    expect(screen.queryByText(movedWords(later))).toBeNull();

    office = true;
    vi.setSystemTime(Date.now() + 61_000);
    window.dispatchEvent(new Event('visibilitychange'));

    // before any press
    expect(await screen.findByText(movedWords(later))).toBeTruthy();
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledOnce());
  });

  it('A report that met a newer note says it only until that note is shown', async () => {
    const later = addDays(waiting.day, 2);
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        spied.failDelivery.mockResolvedValue({
          kind: 'conflict',
          current: { v: demoId(9000), record: { ...waiting, day: later } },
        }),
    });
    await userEvent.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
    await userEvent.click(screen.getAllByRole('radio')[0]);
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));

    await userEvent.click(await screen.findByRole('button', { name: words.orders.showTheirs }));

    expect(await screen.findByText(dayWords(later))).toBeTruthy();
    expect(screen.queryByText(words.orders.conflict)).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.showTheirs })).toBeNull();
  });

  it('A move met while no photo is held names no press to report: the foot offers none', async () => {
    const later = addDays(waiting.day, 2);
    let office = false;
    vi.useFakeTimers({ toFake: ['Date'] });
    openApp(at(waiting), {
      as: TUNG,
      override: (spied, original) =>
        spied.checkCopies.mockImplementation(async (held) => {
          const read = await original.checkCopies(held);
          const name = `deliveries/${madeOn(waiting.id)}`;
          const moved = { v: demoId(9001), record: { ...waiting, day: later } };
          return office && name in held
            ? {
                ...read,
                moved: {
                  ...read.moved,
                  [name]: { version: demoId(9002), data: { records: [moved] } },
                },
              }
            : read;
        }),
    });
    await opened();

    office = true;
    vi.setSystemTime(Date.now() + 61_000);
    window.dispatchEvent(new Event('visibilitychange'));

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.dayMoved.replace('{{day}}', dayWords(later)),
    );
  });

  it('A move found by the asking for the photo’s address keeps the photo too', async () => {
    const later = addDays(waiting.day, 1);
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        spied.askPhotoAddress.mockResolvedValueOnce({
          kind: 'conflict',
          current: { v: demoId(9000), record: { ...waiting, day: later } },
        }),
    });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(movedWords(later));
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
  });

  it('A request that is no longer waiting gets no address: the page draws it as the refusal says it is and nothing is sent', async () => {
    const drawn = openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        spied.askPhotoAddress.mockResolvedValue({
          kind: 'conflict',
          current: { v: demoId(9000), record: { ...waiting, state: 'cancelled' } },
        }),
    });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect(await screen.findByText(words.orders.state.cancelled)).toBeTruthy();
    // the photo never went: it is still held, said so, with its own press to send it, named under the title
    expect(
      screen
        .getByText(words.myDeliveries.notSent.replace('{{count}}', '1'))
        .closest('[role=alert]')!.textContent,
    ).toBe(words.myDeliveries.notSent.replace('{{count}}', '1') + words.myDeliveries.unsentAgain);
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAltAny })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.myDeliveries.resend })).toBeTruthy();
    expect(drawn.api.putPhoto).not.toHaveBeenCalled();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
  });

  it('A request sent, the page left and opened again with the read held back, shows it delivered', async () => {
    // a tablet: the list's panel there leads to the page
    atWidth('rows');
    const drawn = openApp('/my-deliveries', { as: TUNG });
    const openFromTheList = async () => {
      await cardsOn();
      await userEvent.click(cardOf(waiting.number));
      const panel = await screen.findByRole('dialog', {
        name: words.orders.requestTitle.replace('{{number}}', waiting.number),
      });
      await userEvent.click(
        within(panel).getByRole('button', {
          name: new RegExp(`^(${words.parts.openPage}|${words.myDeliveries.open})$`),
        }),
      );
    };
    await openFromTheList();
    await take();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();

    drawn.api.deliveriesCopy.mockImplementation(() => new Promise(() => {}));
    await userEvent.click(screen.getByRole('link', { name: words.myDeliveries.toList }));
    await openFromTheList();

    expect(await screen.findByText(words.orders.state.delivered)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
  });
});

describe('a driver without the right to see the lists', () => {
  const item = waiting.lines[0];
  const moved = {
    override: (
      spied: Parameters<typeof changeCodes>[0],
      original: Parameters<typeof changeCodes>[1],
    ) =>
      changeCodes(spied, original, {
        customers: { [customerIdOf(waiting.customer)!]: 'KH-7001' },
        products: { [item.productId]: 'SP-7001' },
      }),
  };

  it('reads the codes the delivery kept on its page and asks for no list', async () => {
    const drawn = openApp(at(waiting), { as: TUNG, ...moved });

    expect(await screen.findByText(item.code)).toBeTruthy();
    expect(screen.queryByText('SP-7001')).toBeNull();
    expect(screen.queryByText('KH-7001')).toBeNull();
    expect(drawn.api.customersCopy).not.toHaveBeenCalled();
    expect(drawn.api.productsCopy).not.toHaveBeenCalled();
    expect(drawn.api.staffCopy).not.toHaveBeenCalled();
  });

  it('reads the kept codes in the list’s quick view too, and asks for no list', async () => {
    atWidth('wide');
    const drawn = openApp('/my-deliveries', { as: TUNG, ...moved });
    await cardsOn();
    await userEvent.click(cardOf(waiting.number));

    const sheet = within(await screen.findByRole('dialog'));
    // the driver reads what the delivery needs: no driver, no order's number, no customer's code
    expect(sheet.getByText(`${item.code} · ${item.name}`)).toBeTruthy();
    expect(sheet.queryByText(codeOfCustomer(waiting.customer))).toBeNull();
    expect(sheet.queryByText(waiting.driver.name)).toBeNull();
    expect(sheet.queryByText(waiting.order.number)).toBeNull();
    expect(drawn.api.customersCopy).not.toHaveBeenCalled();
    expect(drawn.api.productsCopy).not.toHaveBeenCalled();
    expect(drawn.api.staffCopy).not.toHaveBeenCalled();
  });
});

describe('a driver who is granted prices, and a place with a map link', () => {
  const driver = person(TUNG);
  const held = driver.permissions;
  const MAP = 'https://maps.app.goo.gl/abc123';
  afterEach(() => {
    driver.permissions = held;
  });
  const withMap = (spied: Parameters<typeof holdRequests>[0]) =>
    holdRequests(
      spied,
      todays.map((one) => ({
        ...one,
        customer: { ...one.customer, extra: { ...one.customer.extra, mapUrl: MAP } },
      })),
    );

  it('draws the goods as rows with no price and no amount, the right to see prices given or not: the driver’s page holds the quantity and the money to collect', async () => {
    driver.permissions = { ...held, 'prices.canView': true };
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const drawn = openApp(at(waiting), { as: TUNG });
      await numbered(waiting.number);
      expect(screen.queryByRole('table')).toBeNull();
      expect(goodsRows()[0].textContent).not.toContain(money(waiting.lines[0].amount!));
      expect(screen.getByText(money(toCollectOf(waiting)!))).toBeTruthy();
      drawn.unmount();
    }
  });

  it('a note with a map link opens it by “Bản đồ”, a customer’s own link first; with none it searches the address', async () => {
    openApp(at(waiting), { as: TUNG, override: withMap });
    await numbered(waiting.number);
    expect(
      screen.getByRole('link', { name: words.myDeliveries.mapButton }).getAttribute('href'),
    ).toBe(MAP);
    document.body.innerHTML = '';

    openApp(at(waiting), { as: TUNG });
    await numbered(waiting.number);
    expect(
      screen.getByRole('link', { name: words.myDeliveries.mapButton }).getAttribute('href'),
    ).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(waiting.customer.extra['address'] as string)}`,
    );
  });
});
