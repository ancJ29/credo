import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const LAN = 'EMP-0001';
const note = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const order = DEMO_ORDERS.find((one) => one.id === note.order.id)!;

const without =
  (...rights: string[]) =>
  (
    spied: Spied,
    original: Parameters<NonNullable<Parameters<typeof openApp>[1]>['override'] & object>[1],
  ) => {
    spied.me.mockImplementation(async () => {
      const read = await original.me();
      const permissions = { ...read.user.permissions };
      for (const right of rights) Reflect.set(permissions, right, false);
      return { user: { ...read.user, root: false, permissions } };
    });
  };
/** A company that changes a note's driver, on top of what `rights` sets. */
const driversChange =
  (rights: ReturnType<typeof without> = () => undefined): ReturnType<typeof without> =>
  (spied, original) => {
    rights(spied, original);
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      return { ...read, config: { ...read.config, changeDriver: true } };
    });
  };
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
const press = (name: string) => screen.queryByRole('button', { name });
const tab = (name: string) => screen.queryByRole('tab', { name });

describe('an order’s card from 768', () => {
  const open = async (override?: ReturnType<typeof without>) => {
    openApp(`/orders/${order.id}?tab=info`, {
      as: LAN,
      language: 'vi',
      ...(override ? { override } : {}),
    });
    await screen.findByRole('link', { name: note.number });
  };

  it('holds the delivery, the day’s pencil and the money, with no information tab and the goods open', async () => {
    await open();

    expect(card().getByText(words.orders.driver)).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.orders.moveDay })).toBeTruthy();
    // the total stands in the goods' table alone
    expect(screen.getByText(words.orders.total)).toBeTruthy();
    expect(card().getByText(words.payments.title)).toBeTruthy();
    expect(tab(words.orders.tabInfo)).toBeNull();
    expect(tab(words.orders.lines)!.getAttribute('aria-selected')).toBe('true');
  });

  it('draws no pencil, press, sum or cancel to someone who may only read', async () => {
    await open(without('orders.canEdit', 'prices.canView', 'payments.canEdit'));

    expect(press(words.orders.moveDay)).toBeNull();
    expect(press(words.payments.record)).toBeNull();
    expect(press(words.orders.cancelOrder)).toBeNull();
    expect(screen.queryByText(words.orders.total)).toBeNull();
    expect(card().queryByText(words.payments.title)).toBeNull();
  });
});

describe('a delivery note’s card from 768', () => {
  const open = async (override?: ReturnType<typeof without>) => {
    openApp(`/deliveries/${note.id}`, {
      as: LAN,
      language: 'vi',
      ...(override ? { override } : {}),
    });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.requestTitle.replace('{{number}}', note.number),
    });
  };

  it('holds the day’s pencil, the driver’s, the memo’s and the order’s link, and the cancel', async () => {
    await open(driversChange());

    expect(await screen.findByRole('button', { name: words.orders.moveDay })).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: words.driverChange.change }),
    ).toBeTruthy();
    expect(
      press(note.driverNote ? words.orders.editDriverNote : words.orders.addDriverNote),
    ).toBeTruthy();
    expect(card().getByRole('link', { name: note.order.number })).toBeTruthy();
    expect(press(words.orders.cancelRequest)).toBeTruthy();
    expect(tab(words.orders.tabInfo)).toBeNull();
  });

  it('draws the goods’ prices only to whoever sees prices', async () => {
    await open();
    expect(screen.getByRole('columnheader', { name: words.orders.price })).toBeTruthy();
    cleanup();

    await open(without('prices.canView'));
    expect(screen.getByRole('columnheader', { name: words.orders.quantity })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: words.orders.price })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: words.orders.amount })).toBeNull();
  });

  it('draws no pencil or cancel to someone who may only read, and the order’s number as words to one who may not open orders', async () => {
    await open(driversChange(without('orders.canEdit', 'orders.canView', 'deliveries.canDelete')));

    for (const name of [
      words.orders.moveDay,
      words.driverChange.change,
      words.orders.editDriverNote,
      words.orders.addDriverNote,
      words.orders.cancelRequest,
    ])
      expect(press(name)).toBeNull();
    expect(card().getByText(note.order.number)).toBeTruthy();
    expect(card().queryByRole('link', { name: note.order.number })).toBeNull();
  });
});
