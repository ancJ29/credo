import type { OrderCustomer } from '@credo/shared';
import {
  addDays,
  customerIdOf,
  DAY_CLOSED,
  DEFAULT_FLOW,
  photoAddressRequestOf,
  normalisePhone,
  phoneShown,
  newFiledId,
  madeOn,
  statusWord,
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
import { afterEach, describe, expect, it, vi } from 'vitest';
import { daysRead, holdRequests, versionAt, wholeLine, windowFor } from '../../../tests/deliveries';
import { DAYS_A_BATCH } from '../../copies';
import { changeCodes } from '../../../tests/codes';
import { openApp, person } from '../../../tests/open';
import { refusedWith } from '../../../tests/refused';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { dayOf, minuteOf, shownDay } from '../../day';

import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
/** The word the badge draws for a status of a company that sets nothing: the default flow's own. */
const flowWord = (kind: 'order' | 'request', status: string) =>
  statusWord(DEFAULT_FLOW, kind, status, 'en')!;
/** A word at the start of a label, the star of a required field allowed after it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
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
const collect = (total: number) => words.orders.collect.replace('{{total}}', money(total));
const mine = DEMO_DELIVERIES.filter((one) => one.driver.code === TUNG);
/** What the delivered and the not delivered tabs hold: the last seven days. */
const recent = (state: string) =>
  mine.filter((one) => one.state === state && one.day > addDays(DEMO_TODAY, -7));
const tabs = () => screen.findAllByRole('tab');
const tab = (word: string, count: number) =>
  screen.getByRole('tab', { name: `${word} · ${count}` });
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

    const cards = await screen.findAllByRole('link', { name: /^GH-/ });
    const waits = mine.filter((one) => one.state === 'waiting');
    expect(cards.map((card) => card.getAttribute('href')).sort()).toEqual(
      waits.map((one) => at(one)).sort(),
    );
    const first = cards.find((card) => card.getAttribute('href') === at(waiting))!;
    expect(first.textContent).toBe(
      `${waiting.number}${flowWord('request', 'waiting')}${waiting.customer.name}${waiting.customer.extra['address'] as string}${collect(waiting.total)}`,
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
    await screen.findAllByRole('link', { name: /^GH-/ });
    await userEvent.click(await screen.findByRole('tab', { name: /^Delivered/ }));
    const done = await screen.findAllByRole('link', { name: /^GH-/ });
    expect(done.map((card) => card.getAttribute('href'))).not.toContain(at(old));
    const days = [...new Set(recent('delivered').map((one) => one.day))].sort().reverse();
    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual(
      days.map(
        (one) =>
          `${shownDay(one, 'en')} · ${recent('delivered').filter((row) => row.day === one).length}`,
      ),
    );
    expect(screen.queryByText(old.number)).toBeNull();
    await userEvent.click(
      screen.getByRole('tab', { name: new RegExp(`^${words.myDeliveries.tabNot}`) }),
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
    await screen.findByText(late.number);
    const heads = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(heads).toEqual([
      `${words.orders.late} · 1`,
      `${words.orders.dayToday} · 1`,
      `${words.orders.dayTomorrow} · 1`,
      `${words.myDeliveries.later} · 1`,
    ]);
    const card = (one: { number: string }) => screen.getByText(one.number).closest('a')!;
    expect(within(card(late)).getByText(words.orders.late)).toBeTruthy();
    expect(within(card(today)).getByText(words.orders.urgent)).toBeTruthy();
    expect(within(card(tomorrow)).queryByText(words.orders.late)).toBeNull();
    expect(within(card(later)).queryByText(words.orders.urgent)).toBeNull();

    // "Lọc" narrows by the day and to the urgent ones
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) }),
    );
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.late }));
    await userEvent.click(screen.getByRole('button', { name: /^Show 1/ }));
    expect(screen.queryByText(today.number)).toBeNull();
    expect(screen.getByText(late.number)).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) }),
    );
    await userEvent.click(await screen.findByRole('button', { name: words.staff.filtersClear }));
    await userEvent.click(await screen.findByRole('radio', { name: words.orders.onlyUrgent }));
    await userEvent.click(screen.getByRole('button', { name: /^Show 1/ }));
    expect(screen.getByText(today.number)).toBeTruthy();
    expect(screen.queryByText(late.number)).toBeNull();
    // the tab's count stays the whole
    expect(tab(flowWord('request', 'waiting'), 4)).toBeTruthy();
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
    expect(await screen.findByRole('link', { name: /^GH-/ })).toBeTruthy();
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
    expect(await screen.findAllByRole('link', { name: /^GH-/ })).toHaveLength(1);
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
    expect(screen.getByText(earlier.number)).toBeTruthy();
    expect(screen.queryByText(oldest.number)).toBeNull();
    // the list is drawn and says it grows, how far back it is read
    expect((await screen.findByRole('status')).textContent).toContain(
      words.madeDays.growing
        .replace('{{noun}}', words.madeDays.noun.deliveries)
        .replace('{{day}}', '1 Nov 2026'),
    );
    letGo();
    expect(await screen.findByText(oldest.number)).toBeTruthy();
    // the earlier days' waiting requests, the oldest day first
    expect((await screen.findAllByText(/^GH-9000/)).map((one) => one.textContent)).toEqual([
      oldest.number,
      tie.number,
      earlier.number,
    ]);
    await wholeLine();
    expect(screen.queryByTestId('copy-failed')).toBeNull();
    document.body.innerHTML = '';

    opened('failed');
    expect(await screen.findByText(earlier.number)).toBeTruthy();
    // the reading stopped at the first day of the second batch: its press is there, and no "none"
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(
      screen.getByText(
        words.madeDays.stopped
          .replace('{{noun}}', words.madeDays.noun.deliveries)
          .replace('{{day}}', '1 Nov 2026'),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(oldest.number)).toBeNull();
    expect(screen.queryByText(words.myDeliveries.tabEmpty)).toBeNull();
  });
});

describe('a request’s address', () => {
  it('names none where it is no delivery’s id, or the address of before with the day in it, and asks no list', async () => {
    const drawn = openApp(`/my-deliveries/${demoId(999)}`, { as: TUNG });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.myDeliveries.back }).getAttribute('href')).toBe(
      '/my-deliveries',
    );
    expect(daysRead(drawn.api)).toEqual([]);
    drawn.unmount();

    openApp(`/my-deliveries/${DEMO_TODAY}/${demoId(998)}`, { as: TUNG });
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
  });
});

describe('a request opened on the phone', () => {
  it('A request opened on the phone shows the customer’s name, phone (a tap calls it) and address, each product with its unit and quantity, the total to collect, and one button, Delivered', async () => {
    openApp(at(waiting), { as: TUNG });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(screen.getByText(waiting.customer.name)).toBeTruthy();
    const phone = waiting.customer.extra['phone'] as string;
    expect(
      screen
        .getByRole('link', {
          name: words.phone.call.replace('{{phone}}', phoneShown(phone)),
        })
        .getAttribute('href'),
    ).toBe(`tel:${normalisePhone(phone)}`);
    expect(
      screen.getByText(
        words.orders.address.replace('{{address}}', waiting.customer.extra['address'] as string),
      ),
    ).toBeTruthy();
    const lines = within(screen.getByRole('table'))
      .getAllByRole('row')
      .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
    // a driver is drawn no price and no amount: the table holds the product, the unit and the quantity
    expect(lines[0]).toEqual([words.orders.product, words.orders.unit, words.orders.quantity]);
    expect(lines.slice(1, -1).map((row) => [row[0], row[1], row[2]])).toEqual(
      waiting.lines.map((line) => [
        `${line.code} · ${line.name}`,
        line.unit,
        new Intl.NumberFormat('en').format(line.quantity),
      ]),
    );
    expect(screen.getByText(collect(waiting.total))).toBeTruthy();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toContain(
      words.myDeliveries.deliver,
    );
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
  });

  it('A request opened on a phone reads its goods as rows: each line’s quantity, unit and price under its name, its amount at the end, and the total last', async () => {
    atWidth('phone');
    openApp(at(waiting), { as: TUNG });

    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    expect(screen.queryByRole('table')).toBeNull();
    const first = `${waiting.lines[0].code} · ${waiting.lines[0].name}`;
    const goods = screen
      .getAllByRole('list')
      .filter((one) => one.textContent.includes(first))
      .pop()!;
    const rows = within(goods).getAllByRole('listitem');
    expect(rows).toHaveLength(waiting.lines.length + 1);
    waiting.lines.forEach((line, at) => {
      expect(rows[at].textContent).toContain(`${line.code} · ${line.name}`);
      // no price and no amount for a driver: the quantity and the unit alone
      expect(rows[at].textContent).toContain(
        `${new Intl.NumberFormat('en').format(line.quantity)} ${line.unit}`,
      );
      expect(rows[at].textContent).not.toContain(money(line.amount));
    });
    expect(rows[rows.length - 1].textContent).toBe(`${words.orders.total}${money(waiting.total)}`);
  });

  it('reads a customer with no phone and no address, and says so of a request that is not there, another driver’s the same', async () => {
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) =>
        holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra: {} } }]),
    });
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(
      screen.queryByRole('link', {
        name: starting(words.phone.call.replace('{{phone}}', '')),
      }),
    ).toBeNull();
    expect(
      screen.queryByText(starting(words.orders.address.replace('{{address}}', ''))),
    ).toBeNull();
    document.body.innerHTML = '';

    const another = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.code !== TUNG,
    )!;
    for (const id of [newFiledId('deliveries', DEMO_TODAY, demoId(999)), another.id]) {
      const drawn = openApp(at({ day: DEMO_TODAY, id }), { as: TUNG });
      expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
      expect(screen.getByRole('link', { name: words.myDeliveries.back }).getAttribute('href')).toBe(
        '/my-deliveries',
      );
      expect(screen.queryByText(another.number)).toBeNull();
      drawn.unmount();
    }
  });
});

describe('a request opened on the phone, as a card', () => {
  it('draws the card (the way back, the title whole, the day its line), the customer and the goods open under their titles with nothing folded, the money bold, and the main press full width', async () => {
    atWidth('phone');
    openApp(at(waiting), { as: TUNG });

    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number)),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.back })).toBeNull();
    const dock = within(screen.getByTestId('record-dock'));
    expect(dock.getByRole('button', { name: words.dock.back })).toBeTruthy();
    expect(dock.getByRole('link', { name: words.nav.myDeliveries }).getAttribute('href')).toBe(
      '/my-deliveries',
    );
    for (const title of [words.orders.customer, words.orders.lines]) {
      expect(await heading(title, 3)).toBeTruthy();
      expect(screen.queryByRole('button', { name: title })).toBeNull();
    }
    expect(screen.getByText(collect(waiting.total))).toBeTruthy();
    expect(screen.getByRole('button', { name: words.myDeliveries.deliver }).style.width).toBe(
      '100%',
    );
    // The photo's presses are full width as well.
    await userEvent.upload(await cameraField(), picture());
    await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    for (const name of [words.myDeliveries.send, words.myDeliveries.again]) {
      expect(screen.getByRole('button', { name }).style.width).toBe('100%');
    }
  });

  it('a delivered one opens its proof with no fold', async () => {
    atWidth('phone');
    openApp(at(delivered), { as: TUNG });

    expect(await heading(words.orders.proofTitle, 3)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.proofTitle })).toBeNull();
    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
  });

  it('on a PC the day and the customer share one frame and the main press is not stretched', async () => {
    openApp(at(waiting), { as: TUNG });

    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    expect(screen.queryByRole('heading', { level: 3, name: words.orders.customer })).toBeNull();
    expect(screen.getByRole('button', { name: words.myDeliveries.deliver }).style.width).toBe(
      'fit-content',
    );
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
    // drawn whole, at most 280 px or half the screen's height
    expect(preview.style.maxHeight).toContain('50dvh');
    expect(
      screen.getByRole('heading', { level: 3, name: words.myDeliveries.photoTitle }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    clicked.mockClear();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.again }));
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
      takenAt: shot,
      // a file chosen from 768, never a camera's shot: no place goes with it
      source: 'file',
    });
    expect(drawn.api.putPhoto).toHaveBeenCalledExactlyOnceWith(
      `https://photos.invalid/upload/${waiting.id}`,
      DEMO_WALK_PROOF,
    );
    expect(drawn.api.deliver).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      version,
    });
    expect((await screen.findByRole('status')).textContent).toBe(words.myDeliveries.done);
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
    expect(screen.queryByLabelText(words.myDeliveries.photoField)).toBeNull();
    // the list now holds it among the delivered
    await userEvent.click(screen.getByRole('link', { name: words.myDeliveries.back }));
    const cards = await screen.findAllByRole('link', { name: /^GH-/ });
    expect(cards.every((card) => card.textContent?.includes(words.orders.state.delivered))).toBe(
      true,
    );
  });

  it('A request already delivered opens with its photo and no button', async () => {
    openApp(at(delivered), { as: TUNG });

    const proof = await screen.findByRole('img', {
      name: words.orders.proofAlt,
    });
    expect(proof.getAttribute('src')).toBe(DEMO_DELIVERY_PHOTOS[delivered.id]);
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
  });
});

describe('Delivered, when it goes wrong', () => {
  it('A request the office cancelled before Delivered was sent tells the driver so, and nothing is delivered', async () => {
    const drawn = openApp(at(waiting), { as: TUNG, cue: 'deliver:409' });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.myDeliveries.cancelled);
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
    expect(drawn.api.getDeliveryPhoto).not.toHaveBeenCalled();
  });

  it('A send that fails says so, keeps the photo on the phone, and sends it again on a tap', async () => {
    const drawn = openApp(at(waiting), { as: TUNG, cue: 'deliver:503' });
    await take();
    const version = await versionAt(drawn.api, waiting.day, waiting.id);

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.sendFailed.replace('{{button}}', words.myDeliveries.send),
    );
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledTimes(2));
    expect(drawn.api.deliver).toHaveBeenLastCalledWith(waiting.id, {
      version,
    });
    expect((await screen.findByRole('status')).textContent).toBe(words.myDeliveries.done);
  });

  it('A request whose delivery day was closed meanwhile is refused with the words that send the driver to the office, and the photo stays on the phone', async () => {
    const closed = refusedWith(DAY_CLOSED);
    openApp(at(waiting), {
      as: TUNG,
      override: (spied) => spied.deliver.mockImplementation((...ask) => closed.deliver(...ask)),
    });
    await take();

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.myDeliveries.dayClosed);
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
  });

  it('A photo that cannot be sent (no answer, or the store refused it) stays on the phone, says it was not sent, leaves the request waiting and marks nothing delivered, and Send again asks for a new address', async () => {
    for (const cue of ['putPhoto:silent', 'putPhoto:503']) {
      const drawn = openApp(at(waiting), { as: TUNG, cue });
      await take();
      const version = await versionAt(drawn.api, waiting.day, waiting.id);

      await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

      expect((await screen.findByRole('alert')).textContent, cue).toBe(
        words.myDeliveries.sendFailed.replace('{{button}}', words.myDeliveries.send),
      );
      expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
      expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
      expect(drawn.api.deliver).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

      expect((await screen.findByRole('status')).textContent).toBe(words.myDeliveries.done);
      expect(drawn.api.askPhotoAddress).toHaveBeenCalledTimes(2);
      expect(drawn.api.putPhoto).toHaveBeenCalledTimes(2);
      expect(drawn.api.deliver).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        version,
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

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.dayMoved
        .replace('{{day}}', shownDay(later, 'en'))
        .replace('{{button}}', words.myDeliveries.send),
    );
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(screen.getByText(flowWord('request', 'waiting'))).toBeTruthy();
    expect(
      (await screen.findAllByText(words.orders.forDay.replace('{{day}}', shownDay(later, 'en'))))
        .length,
    ).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));

    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledTimes(2));
    expect(drawn.api.deliver).toHaveBeenLastCalledWith(waiting.id, { version: moved.v });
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
    expect(
      screen.queryByText(
        words.myDeliveries.dayMoved
          .replace('{{day}}', shownDay(later, 'en'))
          .replace('{{button}}', words.myDeliveries.send),
      ),
    ).toBeNull();

    office = true;
    vi.setSystemTime(Date.now() + 61_000);
    window.dispatchEvent(new Event('visibilitychange'));

    // before any press
    expect(
      await screen.findByText(
        words.myDeliveries.dayMoved
          .replace('{{day}}', shownDay(later, 'en'))
          .replace('{{button}}', words.myDeliveries.send),
      ),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledOnce());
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

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.dayMoved
        .replace('{{day}}', shownDay(later, 'en'))
        .replace('{{button}}', words.myDeliveries.send),
    );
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

    expect((await screen.findByRole('alert')).textContent).toBe(words.myDeliveries.cancelled);
    expect(drawn.api.putPhoto).not.toHaveBeenCalled();
    expect(drawn.api.deliver).not.toHaveBeenCalled();
  });

  it('A request sent, the page left and opened again with the read held back, shows it delivered', async () => {
    const drawn = openApp('/my-deliveries', { as: TUNG });
    const openFromTheList = async () => {
      await userEvent.click(await screen.findByRole('link', { name: new RegExp(waiting.number) }));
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
    expect((await screen.findByRole('status')).textContent).toBe(words.myDeliveries.done);

    drawn.api.deliveriesCopy.mockImplementation(() => new Promise(() => {}));
    await userEvent.click(screen.getByRole('link', { name: words.myDeliveries.back }));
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

    expect(await screen.findByText(codeOfCustomer(waiting.customer))).toBeTruthy();
    expect(screen.getByText(`${item.code} · ${item.name}`)).toBeTruthy();
    expect(screen.queryByText('KH-7001')).toBeNull();
    expect(drawn.api.customersCopy).not.toHaveBeenCalled();
    expect(drawn.api.productsCopy).not.toHaveBeenCalled();
    expect(drawn.api.staffCopy).not.toHaveBeenCalled();
  });

  it('reads the kept codes in the list’s quick view too, and asks for no list', async () => {
    atWidth('wide');
    const drawn = openApp('/my-deliveries', { as: TUNG, ...moved });
    await userEvent.click(await screen.findByRole('link', { name: new RegExp(waiting.number) }));

    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText(codeOfCustomer(waiting.customer))).toBeTruthy();
    expect(sheet.getByText(`${item.code} · ${item.name}`)).toBeTruthy();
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

  it('reads each line’s price and amount in the table and on the phone once the right to see prices is given', async () => {
    driver.permissions = { ...held, 'prices.canView': true };
    atWidth('wide');
    const wide = openApp(at(waiting), { as: TUNG });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    const lines = within(screen.getByRole('table'))
      .getAllByRole('row')
      .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
    expect(lines[0]).toEqual([
      words.orders.product,
      words.orders.unit,
      words.orders.price,
      words.orders.quantity,
      words.orders.amount,
    ]);
    wide.unmount();

    atWidth('phone');
    openApp(at(waiting), { as: TUNG });
    await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
    expect(
      (
        await screen.findAllByText(
          new RegExp(money(waiting.lines[0].amount).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('a card with an address and a map link shows the link, and a press on it opens no card', async () => {
    openApp('/my-deliveries', { as: TUNG, override: withMap });
    const link = (await screen.findAllByRole('link', { name: words.places.view }))[0];
    expect(link.getAttribute('href')).toBe(MAP);
    await userEvent.click(link);
    expect(screen.queryByRole('heading', { level: 2, name: /^GH-/ })).toBeNull();
    expect(screen.getAllByRole('link', { name: /^GH-/ }).length).toBeGreaterThan(0);
  });
});
