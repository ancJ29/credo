import { phoneShown } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const order = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
const unsent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request === null,
)!;
const sent = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.request !== null)!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const PLANNED = '2027-01-15';
/** The order's day as the page says it, planned for `PLANNED`. */
const planned =
  (change: (one: typeof unsent) => typeof unsent) =>
  (spied: Spied, original: Parameters<typeof changeOrders>[1]) =>
    changeOrders(spied, original, (doc) =>
      doc.record.id === unsent.id
        ? { ...doc, record: change({ ...doc.record, deliverOn: PLANNED }) }
        : doc,
    );
const PART = {
  id: sent.request!.id,
  number: sent.request!.number,
  day: sent.request!.day,
  lines: sent.lines,
};

beforeEach(hideByWidthNow);

describe('the order page’s tabs', () => {
  it('draws the customer’s card open at every width, with the phone and the address the order or else the list holds, a walk-in buyer marked', async () => {
    const PHONE = '0905123456';
    const ADDRESS = '12 Lê Lợi, Quận 1';
    /** The order without a phone or address of its own, its delivery’s customer holding both. */
    const filled =
      (kept: boolean) => (spied: Spied, original: Parameters<typeof changeOrders>[1]) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === unsent.id
            ? {
                ...doc,
                record: {
                  ...doc.record,
                  customer: {
                    ...doc.record.customer,
                    extra: kept ? { phone: PHONE, address: ADDRESS } : {},
                  },
                },
              }
            : doc,
        );
    const open = (kept: boolean) =>
      openApp(`/orders/${unsent.id}`, { as: 'EMP-0001', language: 'vi', override: filled(kept) });
    const card = () => within(screen.getByRole('main'));

    atWidth('phone');
    // the order holds neither: the card says the ones the list has, in view with no fold
    const view = open(false);
    await screen.findByText(unsent.customer.name);
    expect(screen.queryByRole('button', { name: words.orders.customer })).toBeNull();
    expect(await card().findByRole('link', { name: words.myDeliveries.call })).toBeTruthy();
    // the address too: a line with its way to the map
    expect(card().getByRole('link', { name: words.myDeliveries.mapButton })).toBeTruthy();
    view.unmount();

    // the order's own are read where it holds them
    const said = open(true);
    expect(await screen.findByText(ADDRESS, { exact: false })).toBeTruthy();
    expect(screen.getByText(phoneShown(PHONE), { exact: false })).toBeTruthy();
    said.unmount();

    // a walk-in buyer is marked on the card, which says what they left
    const buyer = openApp(`/orders/${unsent.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === unsent.id
            ? {
                ...doc,
                record: {
                  ...doc.record,
                  customer: { walkIn: true, name: 'Chị Hai', extra: { address: ADDRESS } },
                },
              }
            : doc,
        ),
    });
    expect(await screen.findByText(ADDRESS, { exact: false })).toBeTruthy();
    expect(screen.getByText(words.orders.walkIn)).toBeTruthy();
    buyer.unmount();

    // from 768 the facts' card names the customer and says the address in its own cell
    atWidth('wide');
    open(false);
    await screen.findByText(words.orders.addressHeading);
    expect(screen.queryByRole('button', { name: words.orders.customer })).toBeNull();
    expect(screen.getAllByText(words.orders.customer).length).toBeGreaterThan(0);
  });

  it('opens on the first tab whatever tab the address names, and on the one it names where there is one', async () => {
    const selected = async (name: string) =>
      (await screen.findByRole('tab', { name })).getAttribute('aria-selected');
    // from 768 the facts stand over the tabs, the goods first; a phone has one page and no tab
    atWidth('wide');
    const view = openApp(`/orders/${order.id}?tab=nonsense`, { as: 'EMP-0001', language: 'vi' });
    expect(await selected(words.orders.lines)).toBe('true');
    view.unmount();
    const named = openApp(`/orders/${order.id}?tab=history`, { as: 'EMP-0001', language: 'vi' });
    expect(await selected(words.history.title)).toBe('true');
    named.unmount();

    atWidth('phone');
    openApp(`/orders/${order.id}?tab=nonsense`, { as: 'EMP-0001', language: 'vi' });
    await screen.findByRole('heading', { level: 3, name: words.orders.lines });
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('says the planned delivery day in the information of an order with no delivery, nothing delivered, and not done, phone and wide', async () => {
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const view = openApp(`/orders/${unsent.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        override: planned((one) => one),
      });
      expect(await screen.findByText(words.orders.deliverOn, { exact: false })).toBeTruthy();
      expect(screen.getAllByText(/15/).length).toBeGreaterThan(0);
      view.unmount();
    }
  });

  it('says the not-chosen word for an order with no day, and no row once delivered with none live', async () => {
    atWidth('wide');
    const cases = [
      { change: (one: typeof unsent) => ({ ...one, delivered: [PART] }), row: null },
      { change: (one: typeof unsent) => ({ ...one, state: 'fulfilled' as const }), row: null },
      {
        change: (one: typeof unsent) => ({ ...one, deliverOn: undefined }),
        row: words.orders.deliverOnNone,
      },
    ];
    for (const { change, row } of cases) {
      const view = openApp(`/orders/${unsent.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        override: planned(change),
      });
      await screen.findByRole('tab', { name: words.orders.lines });
      const label = await screen.findAllByText(words.orders.day);
      expect(label.length).toBeGreaterThan(0);
      if (row === null) {
        expect(screen.queryByText(words.orders.deliverOn)).toBeNull();
      } else {
        const field = (await screen.findByText(words.orders.deliverOn)).parentElement!;
        expect(within(field).getByText(row)).toBeTruthy();
        expect(within(field).queryByText(shownDay(PLANNED, 'vi'))).toBeNull();
      }
      view.unmount();
    }
  });

  it('says the delivery’s own day, not a planned one, for an order with a live delivery', async () => {
    atWidth('wide');
    openApp(`/orders/${sent.id}`, { as: 'EMP-0001', language: 'vi' });
    const field = (await screen.findByText(words.orders.noteDay)).parentElement!;
    expect(within(field).getByText(shownDay(sent.request!.day, 'vi'))).toBeTruthy();
    // delivered: the day is the one it was, and no day planned stands beside it
    expect(screen.queryByText(words.orders.deliverOn)).toBeNull();
  });

  it('says the order’s own date, no customer code, the customer’s name once, and no note nor none word where none is written, phone and wide', async () => {
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const view = openApp(`/orders/${unsent.id}`, { as: 'EMP-0001', language: 'vi' });
      await screen.findAllByText(unsent.customer.name);
      await waitFor(() =>
        expect(screen.queryAllByText(words.orders.day).length > 0).toBe(width === 'wide'),
      );
      expect(screen.queryByText(/^KH-/)).toBeNull();
      expect(screen.queryByText(words.orders.note)).toBeNull();
      expect(screen.queryByText(words.fields.noneChosen)).toBeNull();
      // the card says the name, and the head and the tabs keep no row of it
      expect(await screen.findAllByText(unsent.customer.name)).toHaveLength(1);
      expect(screen.queryByText(words.lists.columns.name)).toBeNull();
      expect(screen.queryByText(words.lists.columns.phone)).toBeNull();
      view.unmount();
    }
  });

  it('says a written note in its own section, the payments a closed fold on a phone and open from 768', async () => {
    const NOTE = 'Giao trước 9 giờ';
    const noted = planned((one) => ({ ...one, note: NOTE }));
    atWidth('phone');
    const view = openApp(`/orders/${unsent.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: noted,
    });
    // the payments are a closed fold; the note stands in view
    const press = await screen.findByRole('button', { name: words.payments.title });
    expect(press.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('heading', { level: 3, name: words.orders.note })).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
    // the days are in view, the planned one among them
    expect(screen.getByText(words.orders.deliverOn).parentElement!.textContent).toContain(
      shownDay(PLANNED, 'vi'),
    );
    view.unmount();

    atWidth('wide');
    openApp(`/orders/${unsent.id}`, { as: 'EMP-0001', language: 'vi', override: noted });
    expect(await screen.findByText(NOTE)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.payments.title })).toBeNull();
    expect(screen.getAllByText(words.orders.sentTitle).length).toBeGreaterThan(0);
  });

  it('on a phone draws the goods of an order without the prices for one who may not see them', async () => {
    atWidth('phone');
    openApp(`/orders/${sent.id}?tab=lines`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        }),
    });
    expect(await screen.findByText(sent.lines[0].name, { exact: false })).toBeTruthy();
    expect(screen.queryByText(words.orders.total)).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d\u00a0?đ(?![a-zà-ỹ])/i);
  });

  it('on a phone draws a draft’s goods while the products’ copy is still on its way', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}?tab=lines`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied) => spied.productsCopy.mockReturnValue(new Promise(() => undefined)),
    });
    expect(await screen.findByText(draft.lines[0].name, { exact: false })).toBeTruthy();
  });

  it.each(['phone', 'wide'] as const)(
    'at %s: each good links to its product for whoever may open products, and is words to anybody else',
    async (width) => {
      atWidth(width);
      const view = openApp(`/orders/${sent.id}?tab=lines`, { as: 'EMP-0001', language: 'vi' });
      for (const line of sent.lines) {
        const link = await screen.findByRole('link', { name: new RegExp(line.name) });
        expect(link.getAttribute('href')).toBe(`/products/${line.productId}`);
      }
      view.unmount();
      openApp(`/orders/${sent.id}?tab=lines`, {
        as: 'EMP-0001',
        language: 'vi',
        override: (spied) =>
          spied.me.mockResolvedValue({
            user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
          }),
      });
      expect(await screen.findByText(sent.lines[0].name, { exact: false })).toBeTruthy();
      expect(screen.queryByRole('link', { name: new RegExp(sent.lines[0].name) })).toBeNull();
    },
  );
});
