import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Api } from '../../api';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
beforeEach(hideByWidthNow);
afterEach(() => atWidth('wide'));

/** The company saying pieces and products on its rows. */
const saying = (spied: Spied, original: Api) => {
  spied.getConfig.mockImplementation(async () => {
    const doc = await original.getConfig();
    return { ...doc, config: { ...doc.config, rowGoods: true } };
  });
};

/** The line of the delivery day a row says. */
const DAY = new RegExp(
  `^(${words.orders.noDeliverDay}|${words.orders.deliversToday}|${words.orders.deliversTomorrow}|Giao \\d{2}/\\d{2}/\\d{4})$`,
);

const rows = () => screen.getAllByRole('region').flatMap((day) => within(day).getAllByRole('link'));

describe('the orders’ rows and the company’s setting `rowGoods`', () => {
  it('say the delivery day on a phone’s rows only where it is on', async () => {
    atWidth('phone');
    const on = openApp('/orders', { language: 'vi', override: saying });
    expect((await screen.findAllByText(DAY)).length).toBeGreaterThan(0);
    on.unmount();

    openApp('/orders', { language: 'vi' });
    await screen.findAllByRole('region');
    expect(rows().length).toBeGreaterThan(0);
    expect(screen.queryByText(DAY)).toBeNull();
  });

  it('add a column of products to a computer’s table only where it is on', async () => {
    atWidth('wide');
    const column = () => screen.queryByRole('columnheader', { name: words.nav.products });
    const on = openApp('/orders', { language: 'vi', override: saying });
    const table = await screen.findByRole('table', { name: words.nav.orders });
    expect(column()).toBeTruthy();
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1);
    on.unmount();

    openApp('/orders', { language: 'vi' });
    await screen.findByRole('table', { name: words.nav.orders });
    expect(column()).toBeNull();
  });
});
