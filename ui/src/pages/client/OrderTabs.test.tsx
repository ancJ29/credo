import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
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
  it('folds the customer’s block on a phone, its line the phone and the address, draws it open from 768, and draws none where the head says all', async () => {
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
    const fold = () => screen.queryByRole('button', { name: words.orders.customer });
    const open = (kept: boolean) =>
      openApp(`/orders/${unsent.id}`, { as: 'EMP-0001', language: 'vi', override: filled(kept) });

    atWidth('phone');
    // the head's card draws nothing, so the block holds the phone and the address the list has
    const view = open(false);
    const press = await screen.findByRole('button', { name: words.orders.customer });
    expect(press.getAttribute('aria-expanded')).toBe('false');
    const line = document.getElementById(press.getAttribute('aria-describedby')!)!;
    expect(line.textContent).toMatch(/^[\d-]+ · .+/);
    view.unmount();

    // the head says both already: nothing left but the code, so no block and no fold
    const said = open(true);
    await screen.findByRole('tab', { name: words.orders.tabInfo });
    await screen.findByRole('button', { name: words.orders.daysTitle });
    expect(fold()).toBeNull();
    said.unmount();

    // a walk-in buyer is marked in the fold, and its line says what they left alone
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
    const marked = await screen.findByRole('button', { name: words.orders.customer });
    expect(document.getElementById(marked.getAttribute('aria-describedby')!)!.textContent).toBe(
      ADDRESS,
    );
    buyer.unmount();

    atWidth('wide');
    open(false);
    await screen.findByText(words.lists.columns.address);
    expect(fold()).toBeNull();
    expect(screen.getAllByText(words.orders.customer).length).toBeGreaterThan(0);
  });

  it('open on the information whatever tab the address names, and on the one it names where there is one', async () => {
    atWidth('wide');
    openApp(`/orders/${order.id}?tab=nonsense`, { as: 'EMP-0001', language: 'vi' });
    const info = await screen.findByRole('tab', { name: words.orders.tabInfo });
    expect(info.getAttribute('aria-selected')).toBe('true');
    document.body.innerHTML = '';

    openApp(`/orders/${order.id}?tab=lines`, { as: 'EMP-0001', language: 'vi' });
    const lines = await screen.findByRole('tab', { name: words.orders.lines });
    expect(lines.getAttribute('aria-selected')).toBe('true');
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
      await screen.findByRole('tab', { name: words.orders.tabInfo });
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
    const field = (await screen.findByText(words.orders.deliverOn)).parentElement!;
    expect(within(field).getByText(shownDay(sent.request!.day, 'vi'))).toBeTruthy();
  });

  it('says the order’s own date in the information, no block of the customer’s code alone, the customer’s name, phone and address once (the head’s), and no note nor none word where none is written, phone and wide', async () => {
    for (const width of ['wide', 'phone'] as const) {
      atWidth(width);
      const view = openApp(`/orders/${unsent.id}`, { as: 'EMP-0001', language: 'vi' });
      await screen.findByRole('tab', { name: words.orders.tabInfo });
      for (const label of [words.orders.daysTitle, words.orders.day]) {
        expect((await screen.findAllByText(label)).length).toBeGreaterThan(0);
      }
      // the block would say the code alone: it is not drawn, and the box that held it is left empty
      const information = within(screen.getByRole('tabpanel'));
      expect(information.queryByText(words.orders.customer)).toBeNull();
      expect(screen.queryByText(/^KH-/)).toBeNull();
      expect(document.querySelector('[class*="customer"]:empty')).not.toBeNull();
      expect(screen.queryByText(words.orders.note)).toBeNull();
      expect(screen.queryByText(words.fields.noneChosen)).toBeNull();
      // the head says the name, the phone and the address: the tab keeps no row of them
      expect(screen.queryByText(words.lists.columns.phone)).toBeNull();
      expect(screen.queryByText(words.lists.columns.address)).toBeNull();
      expect(screen.queryAllByText(unsent.customer.name)).toHaveLength(1);
      view.unmount();
    }
  });

  it('says a written note in its own section, and the sections are closed folds on a phone and open from 768', async () => {
    const NOTE = 'Giao trước 9 giờ';
    const noted = planned((one) => ({ ...one, note: NOTE }));
    atWidth('phone');
    const view = openApp(`/orders/${unsent.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: noted,
    });
    for (const title of [
      words.orders.daysTitle,
      words.orders.sentTitle,
      words.payments.title,
      words.orders.note,
    ]) {
      const press = await screen.findByRole('button', { name: title });
      expect(press.getAttribute('aria-expanded')).toBe('false');
    }
    // the day section's grey line says the order's day and the planned one
    expect(
      (await screen.findAllByText(new RegExp(shownDay(PLANNED, 'vi')))).length,
    ).toBeGreaterThan(0);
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
    const rows = await screen.findAllByRole('listitem');
    expect(within(rows[0]).getByText(sent.lines[0].name, { exact: false })).toBeTruthy();
    expect(rows.at(-1)!.textContent).toContain(words.orders.total);
  });

  it('on a phone draws a draft’s goods while the products’ copy is still on its way', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}?tab=lines`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied) => spied.productsCopy.mockReturnValue(new Promise(() => undefined)),
    });
    const rows = await screen.findAllByRole('listitem');
    expect(within(rows[0]).getByText(draft.lines[0].name, { exact: false })).toBeTruthy();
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
