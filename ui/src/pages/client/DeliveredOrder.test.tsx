import { addDays, customerIdOf, ORDER_LIST_DAYS, toCollectOf } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changeRequests, daysRead, deliveryAt, holdRequests } from '../../../tests/deliveries';
import { bareRequest } from '../../../tests/noPrices';
import { openApp, person, type Spied } from '../../../tests/open';
import { changeOrders, orderAt as heldOrder } from '../../../tests/orders';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { dayOf, minuteOf } from '../../day';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
/** A sentence whose name is its own link or bold part reads whole in the line that holds it. */
const sentence = (text: string | RegExp) => (_content: string, element: Element | null) =>
  element?.tagName === 'P' &&
  (typeof text === 'string' ? element.textContent === text : text.test(element.textContent ?? ''));
const user = userEvent.setup({ delay: null });
/** On a phone a section of the information tab is a closed fold: a press on its title opens it (left alone where it is open). */
const openFold = async (name: string) => {
  const press = await screen.findByRole('button', { name });
  if (press.getAttribute('aria-expanded') === 'false') await user.click(press);
};
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === TUNG);
const waitingOnes = todays.filter((one) => one.state === 'waiting');
const delivered = todays.find((one) => one.state === 'delivered')!;
const orderAt = (request: { order: { day: string; id: string } }) => `/orders/${request.order.id}`;
const driver = person(TUNG);
const first = driver.permissions;
const collect = (total: number) =>
  words.orders.collect.replace('{{total}}', `${new Intl.NumberFormat('vi').format(total)} đ`);

beforeEach(() => {
  atWidth('phone');
  driver.permissions = { 'orders.canView': true, 'deliveries.canView': true };
});
afterEach(() => {
  driver.permissions = first;
});

describe('for you to deliver, first in the orders', () => {
  it('stands over the list for his own waiting deliveries of today: the customer, then the number and the money to collect; a press opens the delivery', async () => {
    openApp('/orders', { as: TUNG, language: 'vi' });

    // the count waits for every day's batch: under a load it comes later than the first draw
    const group = await screen.findByRole(
      'region',
      { name: `${words.myDeliveries.toDo} · ${waitingOnes.length}` },
      { timeout: 5000 },
    );
    const rows = within(group).getAllByRole('button');
    expect(rows).toHaveLength(waitingOnes.length);
    expect(rows[0].textContent).toContain(waitingOnes[0].customer.name);
    expect(rows[0].textContent).toContain(waitingOnes[0].number);
    expect(rows[0].textContent.replace(/\s/g, ' ')).toContain(
      collect(toCollectOf(waitingOnes[0])!).replace(/\s/g, ' '),
    );
    await user.click(rows[0]);

    expect(
      await screen.findByRole('heading', {
        name: words.orders.requestTitle.replace('{{number}}', waitingOnes[0].number),
      }),
    ).toBeTruthy();
  });

  it('is not drawn on a PC, where the driver’s page is refused', async () => {
    atWidth('wide');
    openApp('/orders', { as: TUNG, language: 'vi' });
    await screen.findByRole('table', { name: words.nav.orders }, { timeout: 5000 });

    expect(
      screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
    ).toBeNull();
  });

  it('says where the days cannot all be read, with a press that reads them again', async () => {
    let down = true;
    openApp('/orders', {
      as: TUNG,
      language: 'vi',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation((day, version) =>
          down && day !== DEMO_TODAY
            ? Promise.reject(new Error('down'))
            : original.deliveriesCopy(day, version),
        ),
    });
    const retry = await screen.findByRole(
      'button',
      { name: words.common.retry },
      { timeout: 5000 },
    );
    down = false;
    await user.click(retry);

    await waitFor(() => expect(screen.queryByText(words.common.loadFailed)).toBeNull(), {
      timeout: 5000,
    });
  });

  it('says no money to collect on a note of products with no price: the customer and the number alone', async () => {
    openApp('/orders', {
      as: TUNG,
      language: 'vi',
      prices: 'none',
      override: (spied, original) =>
        changeRequests(spied, original, (request) => bareRequest(request)),
    });

    const group = await screen.findByRole(
      'region',
      { name: `${words.myDeliveries.toDo} · ${waitingOnes.length}` },
      { timeout: 5000 },
    );
    const rows = within(group).getAllByRole('button');
    expect(rows[0].textContent).toContain(waitingOnes[0].number);
    expect(rows[0].textContent).not.toContain(words.orders.collect.split(':')[0]);
  });

  it('says there is nothing to collect on a note paid whole', async () => {
    openApp('/orders', {
      as: TUNG,
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, (request) => ({ ...request, collect: 0 })),
    });

    const group = await screen.findByRole(
      'region',
      { name: `${words.myDeliveries.toDo} · ${waitingOnes.length}` },
      { timeout: 5000 },
    );
    const [first] = within(group).getAllByRole('button');
    expect(first.textContent).toContain(words.myDeliveries.noCollect);
  });

  it('is gone once everything is delivered, while something is typed in the search, and for anyone who may not open My deliveries', async () => {
    const searching = openApp('/orders', { as: TUNG, language: 'vi' });
    await screen.findByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) });
    await user.type(await screen.findByRole('textbox', { name: words.staff.search }), 'GH{Enter}');
    expect(
      screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
    ).toBeNull();
    searching.unmount();

    const none = openApp('/orders', {
      as: TUNG,
      language: 'vi',
      override: (spied) =>
        holdRequests(
          spied,
          todays.map((one) => ({ ...one, state: 'delivered', deliveredAt: 1 })),
        ),
    });
    await waitFor(() => expect(none.api.deliveriesCopy).toHaveBeenCalled());
    expect((await screen.findAllByText(/^DH-/, { exact: false })).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
    ).toBeNull();
    none.unmount();

    for (const as of [OFFICE, undefined]) {
      const other = openApp('/orders', { as, language: 'vi' });
      expect((await screen.findAllByText(/^DH-/, { exact: false })).length).toBeGreaterThan(0);
      expect(
        screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
      ).toBeNull();
      // the days of the orders still confirmed, and not a driver's week
      expect(new Set(daysRead(other.api)).size).toBeLessThan(ORDER_LIST_DAYS);
      other.unmount();
    }
  });
});

describe('a delivery of an earlier day still waiting', () => {
  const stillWaiting = waitingOnes[0];
  /** The phone's day after the data set's today: the data set's waiting ones are of the day before. */
  const NEXT = addDays(DEMO_TODAY, 1);
  const since = (request: { day: string }) =>
    words.myDeliveries.since.replace('{{day}}', request.day.split('-').reverse().join('/'));

  it('stands in the group "for you to deliver" with its day first, counted with the rest, and opens with one press', async () => {
    openApp('/orders', { as: TUNG, language: 'vi', today: NEXT });

    const group = await screen.findByRole('region', {
      name: `${words.myDeliveries.toDo} · ${waitingOnes.length}`,
    });
    const rows = within(group).getAllByRole('button');
    expect(rows).toHaveLength(waitingOnes.length);
    expect(rows[0].textContent).toContain(
      `${since(stillWaiting)} · ${stillWaiting.number} · ${collect(toCollectOf(stillWaiting)!)}`.replace(
        /\s/g,
        ' ',
      ),
    );
    await user.click(rows[0]);

    expect(
      await screen.findByRole('heading', {
        name: words.orders.requestTitle.replace('{{number}}', stillWaiting.number),
      }),
    ).toBeTruthy();
  });

  it('is gone from the group once it is delivered', async () => {
    openApp('/orders', { as: TUNG, language: 'vi', today: NEXT });
    const group = await screen.findByRole('region', {
      name: `${words.myDeliveries.toDo} · ${waitingOnes.length}`,
    });
    await user.click(within(group).getAllByRole('button')[0]);
    const file = new File([Uint8Array.from([137, 80, 78, 71])], 'a.png', { type: 'image/png' });
    await user.upload(await screen.findByLabelText(words.myDeliveries.photoField), file);
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));
    expect(
      await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
    ).toBeTruthy();

    await user.click(screen.getAllByRole('link', { name: words.nav.orders })[0]);

    expect(await screen.findAllByText(/^DH-/, { exact: false })).not.toHaveLength(0);
    expect(
      screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
    ).toBeNull();
    expect(screen.queryByText(new RegExp(stillWaiting.number))).toBeNull();
  });
});

describe('the order reads delivered', () => {
  const paths = [
    ['a phone', 'phone'],
    ['a PC', 'wide'],
  ] as const;

  it.each(paths)(
    'on %s: who delivered it and when, the photo, then the link to the delivery, with no other press',
    async (_name, width) => {
      atWidth(width);
      const drawn = openApp(orderAt(delivered), { language: 'vi' });

      const at = delivered.deliveredAt!;
      const said = words.orders.deliveredBy.replace('{{name}}', delivered.driver.name);
      const time = `${minuteOf(at, 'vi')} · ${dayOf(at, 'vi')}`;
      if (width === 'phone') {
        await openFold(words.orders.sentTitle);
        expect(await screen.findByText(sentence(said))).toBeTruthy();
        // the time is said once, by the delivery day above the fold
        expect(screen.getByText(time)).toBeTruthy();
        expect(screen.queryByText(new RegExp(`đã giao lúc`))).toBeNull();
      } else {
        // from 768 the driver is a fact of the head, the delivery day holds the time, and the photo its own tab
        expect(await screen.findByText(time)).toBeTruthy();
        const line = words.orders.deliveredAt
          .replace('{{time}}', minuteOf(at, 'vi'))
          .replace('{{day}}', dayOf(at, 'vi'));
        expect(screen.queryByText(line)).toBeNull();
        expect(screen.getByRole('link', { name: delivered.driver.name })).toBeTruthy();
        await user.click(await screen.findByRole('tab', { name: words.orders.proofTitle }));
      }
      expect(
        (await screen.findByRole('img', { name: words.orders.proofAlt })).getAttribute('src'),
      ).toBeTruthy();
      // under the photo, who took it and when
      expect(
        await screen.findByText(
          words.orders.proofTaken
            .replace('{{name}}', delivered.driver.name)
            .replace('{{time}}', minuteOf(at, 'vi'))
            .replace('{{day}}', dayOf(at, 'vi')),
        ),
      ).toBeTruthy();
      const link = screen.getByRole('link', { name: new RegExp(delivered.number) });
      expect(link.getAttribute('href')).toBe(`/deliveries/${delivered.id}`);
      // the fold, once opened, reads the delivery again beside the customer's block: the one day, read as often as the two parts ask
      expect([...new Set(daysRead(drawn.api))]).toEqual([delivered.day]);
      const proof = screen.getByRole('img', { name: words.orders.proofAlt });
      if (width === 'wide') {
        expect(proof.style.maxWidth).toContain('26.25rem');
        expect(proof.style.maxHeight).toBe('');
      } else {
        // a phone draws it whole at no more than half the screen's height
        expect(proof.style.maxHeight).toContain('50dvh');
      }
    },
  );

  it('a photo that never came says so', async () => {
    openApp(orderAt(delivered), { language: 'vi' });

    await openFold(words.orders.sentTitle);
    fireEvent.error(await screen.findByRole('img', { name: words.orders.proofAlt }));
    expect(await screen.findByText(words.orders.proofMissing)).toBeTruthy();
  });

  it('says today’s line and the order’s own customer while the day held is from before the delivery', async () => {
    const drawn = openApp(orderAt(delivered), {
      language: 'vi',
      override: (spied, original) =>
        changeRequests(spied, original, ({ deliveredAt: _not, ...one }) => ({
          ...one,
          state: 'waiting',
          customer: { ...one.customer, name: 'Từ ngày cũ' },
        })),
    });

    expect(await screen.findByText(new RegExp(`^${delivered.number}`))).toBeTruthy();
    await waitFor(() => expect(drawn.api.deliveriesCopy).toHaveBeenCalled());
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
    expect(screen.queryByText(/Từ ngày cũ/)).toBeNull();
  });

  it('someone who may not see deliveries reads today’s line and reads no delivery', async () => {
    const drawn = openApp(orderAt(delivered), {
      as: OFFICE,
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        }),
    });

    expect(await screen.findByText(new RegExp(`^${delivered.number}`))).toBeTruthy();
    expect(screen.queryByRole('img', { name: words.orders.proofAlt })).toBeNull();
    // the driver's name stays in the sent line, bold; the delivered line is not drawn
    expect(
      screen.queryByText(sentence(new RegExp(`^${delivered.driver.name} đã giao$`))),
    ).toBeNull();
    expect(drawn.api.deliveriesCopy).not.toHaveBeenCalled();
  });

  it('a confirmed order draws its empty phone and address from the list, for whoever may see and change customers', async () => {
    atWidth('wide');
    const waiting = waitingOnes[0];
    driver.permissions = {
      'orders.canView': true,
      'customers.canView': true,
      'customers.canEdit': true,
    };
    openApp(orderAt(waiting), {
      as: TUNG,
      language: 'vi',
      override: (spied: Spied, original) =>
        changeOrders(spied, original, ({ v, record }) => ({
          v,
          record: { ...record, customer: { ...record.customer, extra: {} } },
        })),
    });

    expect(
      await screen.findByText(waiting.customer.extra['address'] as string, { exact: false }),
    ).toBeTruthy();
  });
});

describe('the story on the phone', () => {
  it('Bình takes the delivery from the orders, adds the contact, marks it delivered, and the order then reads delivered, by him, with its photo and the contact he added', async () => {
    const waiting = waitingOnes[0];
    const copy = DEMO_DELIVERIES.find((one) => one.id === waiting.id)!;
    const record = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(waiting.customer)!)!;
    const was = { copy: copy.customer.extra, record: record.extra };
    copy.customer.extra = {};
    record.extra = {};
    try {
      driver.permissions = {
        'orders.canView': true,
        'deliveries.canView': true,
        'customers.canView': true,
        'customers.canEdit': true,
      };
      const drawn = openApp('/orders', { as: TUNG, language: 'vi' });
      const ordered = await heldOrder(drawn.api, waiting.order.day, waiting.order.id);
      const group = await screen.findByRole('region', {
        name: new RegExp(`^${words.myDeliveries.toDo}`),
      });
      await user.click(within(group).getAllByRole('button')[0]);
      await user.click(await screen.findByRole('button', { name: words.orders.requestActs }));
      await user.click(
        await within(await screen.findByRole('dialog')).findByRole('button', {
          name: words.contact.addBoth,
        }),
      );
      await user.type(
        await screen.findByRole('textbox', { name: words.lists.columns.phone }),
        '0903111001',
      );
      await user.type(
        screen.getByRole('textbox', { name: words.lists.columns.address }),
        '12 Nguyễn Trãi',
      );
      await user.click(screen.getByRole('button', { name: words.parts.save }));
      expect(await screen.findByRole('link', { name: words.myDeliveries.call })).toBeTruthy();

      const file = new File([Uint8Array.from([137, 80, 78, 71])], 'a.png', { type: 'image/png' });
      await user.upload(await screen.findByLabelText(words.myDeliveries.photoField), file);
      await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));
      expect(
        await screen.findByText(new RegExp(words.orders.deliveredAt.split('{{')[0])),
      ).toBeTruthy();
      // the press fixed where it went, on the delivery and nowhere else
      const kept = await deliveryAt(drawn.api, waiting.day, waiting.id);
      expect(kept.record.customer.extra).toEqual({
        phone: '0903111001',
        address: '12 Nguyễn Trãi',
      });
      expect(
        (await heldOrder(drawn.api, waiting.order.day, waiting.order.id)).record.customer.extra,
      ).toEqual(ordered.record.customer.extra);

      await user.click(screen.getAllByRole('link', { name: words.nav.orders })[0]);
      expect(
        screen.queryByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) }),
      ).toBeNull();
      await user.click(await screen.findByRole('link', { name: new RegExp(waiting.order.number) }));
      expect(
        await screen.findByText(sentence(new RegExp(`^${waiting.driver.name} đã giao$`))),
      ).toBeTruthy();
      await openFold(words.orders.sentTitle);
      expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    } finally {
      copy.customer.extra = was.copy;
      record.extra = was.record;
    }
  });
});
