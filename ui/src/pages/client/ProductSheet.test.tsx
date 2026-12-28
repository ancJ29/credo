import { DEMO_PRODUCT_FIELDS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { priceOf } from '../../number';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const noted = DEMO_PRODUCTS.find((one) => one.id.endsWith('301'))!;
const plain = DEMO_PRODUCTS.find((one) => one.id.endsWith('302'))!;
const READER = { 'products.canView': true };

/** What only the product's page has: a card of its own. The quick view's title reads as the page's, so a test never waits for that. */
const onPage = () => screen.findByRole('heading', { level: 3, name: words.lists.products.stock });
/** The page read from 768: no section titles, one card. */
const onRead = () =>
  waitFor(() => expect(document.querySelector('[data-part="record-facts"]')).toBeTruthy());
const nameOf = (product: { name: string }) => screen.findByRole('link', { name: product.name });
const sheetOf = async (product: { name: string }) =>
  within(await screen.findByRole('dialog', { name: product.name }));
const money = (amount: number) => words.orders.money.replace('{{amount}}', priceOf(amount, 'vi'));
const reading = (spied: Spied) =>
  spied.me.mockResolvedValue({ user: { name: 'Xem', root: false, permissions: READER } });

beforeEach(hideByWidthNow);

describe('the products’ quick view', () => {
  it('opens on a plain press on the name, with the unit, the price with its đ, the stock and the note, no call of its own, the table still drawn behind it', async () => {
    const { api } = openApp('/products', { language: 'vi' });
    await user.click(await nameOf(noted));

    const sheet = await sheetOf(noted);
    await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    expect(sheet.getByText(noted.code)).toBeTruthy();
    // the demo company's own fields of its products, one line each
    expect(sheet.getByText(DEMO_PRODUCT_FIELDS[0].label.vi)).toBeTruthy();
    expect(sheet.getByText(String(noted.extra['brand']))).toBeTruthy();
    expect(sheet.getByText(noted.unit)).toBeTruthy();
    expect(sheet.getByText(money(noted.price!))).toBeTruthy();
    expect(sheet.getByText(words.lists.yes)).toBeTruthy();
    expect(sheet.getByText(String(noted.extra['note']))).toBeTruthy();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.products.unitPrice,
      words.lists.products.stock,
      words.lists.products.note,
      words.person.ownFields,
    ]);
    expect(screen.getByRole('table')).toBeTruthy();
    expect(api.productsCopy).toHaveBeenCalledOnce();
  });

  it('draws no section for a note the product does not have, and says “Không” for stock not kept', async () => {
    openApp('/products', { language: 'vi' });
    await user.click(await nameOf(plain));

    const sheet = await sheetOf(plain);
    await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([words.lists.products.unitPrice, words.lists.products.stock, words.person.ownFields]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await nameOf(DEMO_PRODUCTS[0]));
    expect((await sheetOf(DEMO_PRODUCTS[0])).getByText(words.lists.no)).toBeTruthy();
  });

  it('leads to the page by its foot, “Mở trang đầy đủ”', async () => {
    openApp('/products', { language: 'vi' });
    await user.click(await nameOf(noted));
    await user.click((await sheetOf(noted)).getByRole('button', { name: words.parts.openPage }));

    await onRead();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('“Sửa” leads to the page (a product’s page is an open form from 768 already)', async () => {
    openApp('/products', { language: 'vi' });
    await user.click(await nameOf(noted));
    await user.click((await sheetOf(noted)).getByRole('button', { name: words.person.edit }));
    await onPage();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no “Sửa” for one who may only read', async () => {
    openApp('/products', { language: 'vi', override: reading });
    await user.click(await nameOf(noted));

    const sheet = await sheetOf(noted);
    expect(sheet.queryByRole('button', { name: words.person.edit })).toBeNull();
    await user.click(sheet.getByRole('button', { name: words.parts.openPage }));
    await onRead();
  });

  it('leaves a press with Ctrl, Cmd, Shift or Alt, and a middle press, to the browser: no panel, the link still holding the page’s address', async () => {
    openApp('/products', { language: 'vi' });
    const link = await nameOf(noted);

    expect(link.getAttribute('href')).toBe(`/products/${noted.id}`);
    for (const keys of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      fireEvent.click(link, keys);
    }
    fireEvent.click(link, { button: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a panel only from 768: a phone’s press opens the page at once, with no panel', async () => {
    atWidth('phone');
    openApp('/products', { language: 'vi' });
    await user.click((await screen.findAllByRole('button', { name: new RegExp(noted.name) }))[0]);

    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
