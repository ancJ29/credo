import type { PermissionId } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;

/** Someone who holds exactly these rights. */
const holding =
  (...ticked: PermissionId[]) =>
  (spied: Spied) => {
    spied.me.mockResolvedValue({
      user: {
        name: 'Quyền',
        root: false,
        permissions: Object.fromEntries(ticked.map((id) => [id, true])),
      },
    });
  };

const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
const sent = DEMO_ORDERS.find((one) => one.request !== null)!;
const waiting = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const orderAt = (order: { day: string; id: string }) => `/orders/${order.id}`;
const requestAt = (request: { day: string; id: string }) => `/deliveries/${request.id}`;
const heading = (name: string) => screen.findByRole('heading', { name });
const button = (name: string) => screen.findByRole('button', { name });
/** The status row's own presses: a draft's confirm and an order's take-away carry the company's act, here the default flow's. */
const CONFIRM = 'Place order';
const CANCEL = 'Cancel';
const confirmShown = () => screen.queryByRole('button', { name: CONFIRM });
const cancelShown = () => screen.queryByRole('button', { name: CANCEL });

describe('a record’s buttons follow its own right', () => {
  it.each(['customers', 'products'] as const)(
    'adds a %s only for whoever may add one, and shows the pencil only for whoever may change one',
    async (kind) => {
      atWidth('wide');
      const newButton = words.lists[kind].newButton;
      const seeAndChange = openApp(`/${kind}`, {
        as: 'EMP-0001',
        override: holding(`${kind}.canView`, `${kind}.canEdit`),
      });
      await screen.findByRole('table');
      expect(screen.queryByRole('link', { name: newButton })).toBeNull();
      seeAndChange.unmount();

      // a product is added with its price, so whoever may add one and may not see prices is not offered the add
      if (kind === 'products') {
        const noPrices = openApp(`/${kind}`, {
          as: 'EMP-0001',
          override: holding(`${kind}.canView`, `${kind}.canCreate`),
        });
        await screen.findByRole('table');
        expect(screen.queryByRole('link', { name: newButton })).toBeNull();
        noPrices.unmount();
      }

      const seeAndAdd = openApp(`/${kind}`, {
        as: 'EMP-0001',
        override: holding(`${kind}.canView`, `${kind}.canCreate`, 'prices.canView'),
      });
      await screen.findByRole('table');
      expect(screen.getByRole('link', { name: newButton })).toBeTruthy();
      seeAndAdd.unmount();

      // a customer is read first at every width, so its "Sửa" is drawn at both; a product's form is open from 768, so its pencil is a phone's
      const one = (kind === 'customers' ? DEMO_CUSTOMERS : DEMO_PRODUCTS)[0];
      for (const width of kind === 'customers'
        ? (['wide', 'phone'] as const)
        : (['phone'] as const)) {
        atWidth(width);
        const noPencil = openApp(`/${kind}/${one.id}`, {
          override: holding(`${kind}.canView`, `${kind}.canCreate`),
        });
        await heading(one.name);
        expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
        noPencil.unmount();

        const pencil = openApp(`/${kind}/${one.id}`, {
          override: holding(`${kind}.canView`, `${kind}.canEdit`),
        });
        await heading(one.name);
        expect(await screen.findByRole('button', { name: words.person.edit })).toBeTruthy();
        pencil.unmount();
      }
    },
  );

  it('makes a new order only for whoever may add orders', async () => {
    const changer = openApp('/orders', {
      as: 'EMP-0001',
      override: holding('orders.canView', 'orders.canEdit'),
    });
    await screen.findByRole('table');
    expect(screen.queryByRole('link', { name: words.orders.new })).toBeNull();
    changer.unmount();

    openApp('/orders', { as: 'EMP-0001', override: holding('orders.canView', 'orders.canCreate') });
    await screen.findByRole('table');
    expect(screen.getAllByRole('link', { name: words.orders.new }).length).toBeGreaterThan(0);
  });
});

describe('an order’s steps follow its own rights', () => {
  it('a person who changes orders and may not cancel meets the confirm and no cancel', async () => {
    openApp(orderAt(draft), {
      as: 'EMP-0001',
      override: holding('orders.canView', 'orders.canEdit', 'customers.canView'),
    });
    await button(CONFIRM);
    expect(cancelShown()).toBeNull();
  });

  it('a person who cancels orders and may not change them reads the draft with the cancel alone', async () => {
    openApp(orderAt(draft), {
      as: 'EMP-0001',
      override: holding('orders.canView', 'orders.canDelete'),
    });
    await button(CANCEL);
    expect(confirmShown()).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
  });

  it('a person who changes orders sees no cancel, and sends a confirmed order again, on a phone too', async () => {
    const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    atWidth('wide');
    const wide = openApp(orderAt(unsent), {
      as: 'EMP-0001',
      override: holding('orders.canView', 'orders.canEdit'),
    });
    await button(words.orders.sendAgain);
    expect(cancelShown()).toBeNull();
    wide.unmount();

    atWidth('phone');
    openApp(orderAt(unsent), {
      as: 'EMP-0001',
      override: holding('orders.canView', 'orders.canEdit'),
    });
    expect(await screen.findByRole('button', { name: words.orders.sendAgain })).toBeTruthy();
    expect(cancelShown()).toBeNull();
  });

  it('an order’s request is a link only for whoever may open delivery requests, and else its number in words', async () => {
    const number = sent.request!.number;
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const without = openApp(orderAt(sent), {
        as: 'EMP-0001',
        override: holding('orders.canView'),
      });
      await heading(words.orders.orderTitle.replace('{{number}}', sent.number));
      // the phone's folded row draws after the heading: wait for the number, then read that it is no link
      expect((await screen.findAllByText(new RegExp(number))).length).toBeGreaterThan(0);
      expect(screen.queryByRole('link', { name: number })).toBeNull();
      without.unmount();
    }
    atWidth('wide');
    openApp(orderAt(sent), {
      as: 'EMP-0001',
      override: holding('orders.canView', 'deliveries.canView'),
    });
    await heading(words.orders.orderTitle.replace('{{number}}', sent.number));
    // from 768 the card of facts: the number as the press, its day and driver facts of their own
    const row = await screen.findByRole('link', { name: new RegExp(number) });
    expect(row.getAttribute('href')).toBe(requestAt(sent.request!));
    expect(screen.getByRole('main').textContent).toMatch(
      new RegExp(`${words.orders.noteDay}\\d\\d:\\d\\d · ${shownDay(sent.request!.day, 'en')}`),
    );
    expect(screen.getAllByText(new RegExp(sent.request!.driver.name)).length).toBeGreaterThan(0);
  });
});

describe('a delivery request’s buttons follow its own rights', () => {
  it('cancels a waiting request only for whoever may cancel requests', async () => {
    const title = words.orders.requestTitle.replace('{{number}}', waiting.number);
    const changer = openApp(requestAt(waiting), {
      as: 'EMP-0001',
      override: holding('deliveries.canView', 'deliveries.canEdit', 'orders.canView'),
    });
    await heading(title);
    expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull();
    changer.unmount();

    openApp(requestAt(waiting), {
      as: 'EMP-0001',
      override: holding('deliveries.canView', 'deliveries.canDelete'),
    });
    await heading(title);
    expect(await button(words.orders.cancelRequest)).toBeTruthy();
  });

  it('a request’s order is a link only for whoever may open orders, and else its number in words', async () => {
    const title = words.orders.requestTitle.replace('{{number}}', waiting.number);
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const without = openApp(requestAt(waiting), {
        as: 'EMP-0001',
        override: holding('deliveries.canView'),
      });
      await heading(title);
      expect((await screen.findAllByText(new RegExp(waiting.order.number))).length).toBeGreaterThan(
        0,
      );
      expect(screen.queryByRole('link', { name: waiting.order.number })).toBeNull();
      without.unmount();
    }
    atWidth('wide');
    openApp(requestAt(waiting), {
      as: 'EMP-0001',
      override: holding('deliveries.canView', 'orders.canView'),
    });
    await heading(title);
    expect(await screen.findByRole('link', { name: waiting.order.number })).toBeTruthy();
  });

  it('after a cancel, the cancelled note’s order is a link only for whoever may open orders', async () => {
    atWidth('wide');
    const toOrders = () =>
      within(screen.getByRole('main'))
        .queryAllByRole('link')
        .filter((link) => link.getAttribute('href')!.startsWith('/orders'));
    const cancelled = async (...rights: PermissionId[]) => {
      const opened = openApp(requestAt(waiting), {
        as: 'EMP-0001',
        override: holding('deliveries.canView', 'deliveries.canDelete', ...rights),
      });
      await heading(words.orders.requestTitle.replace('{{number}}', waiting.number));
      await userEvent.click(
        await screen.findByRole('button', { name: words.orders.cancelRequest }),
      );
      await userEvent.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
      await userEvent.click(
        await screen.findByRole('button', { name: words.orders.cancelNoteConfirm }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: words.orders.cancelRequest })).toBeNull(),
      );
      expect(screen.getAllByText(new RegExp(waiting.order.number)).length).toBeGreaterThan(0);
      return opened;
    };
    const without = await cancelled();
    expect(toOrders()).toEqual([]);
    without.unmount();

    await cancelled('orders.canView');
    expect(toOrders().length).toBeGreaterThan(0);
  });
});

describe('a driver’s day', () => {
  it('is closed only by whoever may change delivery requests', async () => {
    const day = `/deliveries/${DEMO_TODAY}/drivers/${person('EMP-0005').id}`;
    const canceller = openApp(day, {
      as: 'EMP-0001',
      override: holding('deliveries.canView', 'deliveries.canDelete'),
    });
    expect(await screen.findByText(/^Võ Thanh Tùng · /)).toBeTruthy();
    await screen.findByRole('heading', { name: words.reconcile.open });
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
    canceller.unmount();

    openApp(day, { as: 'EMP-0001', override: holding('deliveries.canView', 'deliveries.canEdit') });
    expect(await screen.findByText(/^Võ Thanh Tùng · /)).toBeTruthy();
    await screen.findByRole('heading', { name: words.reconcile.open });
    expect(await screen.findByRole('button', { name: words.reconcile.close })).toBeTruthy();
  });
});
