import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const sent = DEMO_ORDERS.find(
  (one) =>
    one.state === 'confirmed' &&
    one.request !== null &&
    typeof one.customer.extra['phone'] === 'string',
)!;
const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
const titleOf = (number: string) => words.orders.orderTitle.replace('{{number}}', number);
const heading = (number: string) =>
  screen.findByRole('heading', { level: 2, name: titleOf(number) });

beforeEach(hideByWidthNow);
afterEach(() => vi.unstubAllGlobals());

describe('an order’s page: the “⋯” menu on a phone', () => {
  it('copies the order into a new one, from the menu’s “copy”', async () => {
    atWidth('phone');
    openApp(`/orders/${sent.id}`, { as: LAN, language: 'vi' });
    await heading(sent.number);

    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    const menu = within(await screen.findByRole('dialog', { name: words.person.moreActs }));
    await user.click(menu.getByRole('button', { name: words.orders.copy }));

    expect(await screen.findByRole('heading', { name: words.orders.newTitle })).toBeTruthy();
  });

  it('holds no change of the delivery’s day, which its pencil opens in a window that Escape closes, and calls the customer', async () => {
    atWidth('phone');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    openApp(`/orders/${sent.id}`, { as: LAN, language: 'vi' });
    await heading(sent.number);

    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    const menu = await screen.findByRole('dialog', { name: words.person.moreActs });
    expect(within(menu).queryByRole('button', { name: words.orders.moveDay })).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByRole('button', { name: words.orders.daysTitle }));
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
    expect(await screen.findByRole('dialog', { name: words.orders.moveDay })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    await user.click(
      within(await screen.findByRole('dialog', { name: words.person.moreActs })).getByRole(
        'button',
        { name: words.staff.call },
      ),
    );
    expect(assign).toHaveBeenCalledOnce();
    expect(String(assign.mock.calls[0][0])).toMatch(/^tel:/);
  });
});

describe('an order’s page', () => {
  it('names the order it was copied from, as a link to it', async () => {
    atWidth('wide');
    const origin = DEMO_ORDERS.find((one) => one.id !== draft.id)!;
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === draft.id
            ? {
                ...doc,
                record: { ...doc.record, copiedFrom: { id: origin.id, number: origin.number } },
              }
            : doc,
        ),
    });
    await heading(draft.number);

    const link = await screen.findByRole('link', {
      name: words.orders.copiedFrom.replace('{{number}}', origin.number),
    });
    expect(link.getAttribute('href')).toBe(`/orders/${origin.id}`);
  });

  it('stops the editing of a draft on a phone at the press of “Stop editing”', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi' });
    await heading(draft.number);

    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    await user.click(
      within(await screen.findByRole('dialog', { name: words.person.moreActs })).getByRole(
        'button',
        { name: words.orders.correct },
      ),
    );
    // the title row's own “Hủy” is the first of the page’s: the take-away of the order is the last
    const stops = await screen.findAllByRole('button', { name: words.person.stopEdit });
    await user.click(stops[0]);

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: words.person.stopEdit })).toHaveLength(
        stops.length - 1,
      ),
    );
  });
});
