import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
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

  it('says no planned day for an order with a delivery, with a part delivered, or delivered whole', async () => {
    atWidth('wide');
    const cases = [
      (one: typeof unsent) => ({ ...one, request: sent.request }),
      (one: typeof unsent) => ({ ...one, delivered: [PART] }),
      (one: typeof unsent) => ({ ...one, state: 'fulfilled' as const }),
    ];
    for (const change of cases) {
      const view = openApp(`/orders/${unsent.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        override: planned(change),
      });
      await screen.findByRole('tab', { name: words.orders.tabInfo });
      expect(screen.queryByText(words.orders.deliverOn, { exact: false })).toBeNull();
      view.unmount();
    }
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
});
