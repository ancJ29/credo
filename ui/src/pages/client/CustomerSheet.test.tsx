import { phoneShown } from '@credo/shared';
import { DEMO_CUSTOMER_FIELDS, DEMO_CUSTOMERS } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const [first, second] = DEMO_CUSTOMERS;
const READER = { 'customers.canView': true };

/** What only the customer's page has: its first card. The quick view's title reads as the page's, so a test never waits for that. */
const onPage = () =>
  screen.findByRole('heading', { level: 3, name: words.lists.customers.contacts });
/** The page read from 768: no section titles, one card. */
const onRead = () =>
  waitFor(() => expect(document.querySelector('[data-part="record-facts"]')).toBeTruthy());
const nameOf = (customer: { name: string }) => screen.findByRole('link', { name: customer.name });
const sheetOf = async (customer: { name: string }) =>
  within(await screen.findByRole('dialog', { name: customer.name }));
const reading = (spied: Spied) =>
  spied.me.mockResolvedValue({ user: { name: 'Xem', root: false, permissions: READER } });

beforeEach(hideByWidthNow);

describe('the customers’ quick view', () => {
  it('opens on a plain press on the name, with what the list holds and no call of its own, and leaves the list drawn behind it', async () => {
    const { api } = openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(first));

    const sheet = await sheetOf(first);
    expect(sheet.getByText(first.code)).toBeTruthy();
    expect(sheet.getByText(phoneShown(String(first.extra['phone'])))).toBeTruthy();
    expect(sheet.getByText(String(first.extra['address']))).toBeTruthy();
    expect(sheet.getByText(String(first.extra['note']))).toBeTruthy();
    // the company's own fields come after the note, as the fields' copy answers
    await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
      words.person.ownFields,
    ]);
    expect(sheet.getByText(DEMO_CUSTOMER_FIELDS[0].label.vi)).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();
    expect(api.customersCopy).toHaveBeenCalledOnce();
  });

  it('draws a section only where the customer holds a value for it', async () => {
    openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(second));

    const sheet = await sheetOf(second);
    await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.person.ownFields,
    ]);
  });

  it('leads to the page by its foot, and “Sửa” leads to it already editing', async () => {
    openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(first));
    await user.click((await sheetOf(first)).getByRole('button', { name: words.staff.openFull }));

    await onRead();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('“Sửa” opens the page editing', async () => {
    openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(first));
    await user.click((await sheetOf(first)).getByRole('button', { name: words.person.edit }));

    await onPage();
    expect(screen.queryAllByRole('textbox').length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no “Sửa” for one who may only read, the foot still leading to the page', async () => {
    openApp('/customers', { language: 'vi', override: reading });
    await user.click(await nameOf(first));

    const sheet = await sheetOf(first);
    expect(sheet.queryByRole('button', { name: words.person.edit })).toBeNull();
    await user.click(sheet.getByRole('button', { name: words.staff.openFull }));
    await onRead();
  });

  it('leaves a press with Ctrl, Cmd, Shift or Alt, and a middle press, to the browser: no quick view, and the link still holds the page’s address', async () => {
    openApp('/customers', { language: 'vi' });
    const link = await nameOf(first);

    expect(link.getAttribute('href')).toBe(`/customers/${first.id}`);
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

  it('closes with its customer when another session removes them, and does not open again', async () => {
    const { api } = openApp('/customers', {
      language: 'vi',
      override: (spied, original) => {
        let asked = 0;
        spied.customersCopy.mockImplementation(async (version) => {
          const whole = await original.customersCopy(asked++ === 0 ? version : '');
          if (asked === 1 || !whole.changed) return whole;
          const records = whole.data.records.filter(({ record }) => record.id !== first.id);
          return { ...whole, version: 'gone', data: { records } };
        });
      },
    });
    await user.click(await nameOf(first));
    await sheetOf(first);

    fireEvent.click(screen.getByRole('button', { name: words.common.copyRefresh, hidden: true }));

    await waitFor(() => expect(api.customersCopy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(first.name)).toBeNull();
  });

  it('keeps itself over a search typed behind it, which only narrows the list', async () => {
    openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(first));
    await sheetOf(first);

    const box = screen.getByRole('textbox', { name: words.staff.search, hidden: true });
    fireEvent.change(box, { target: { value: second.code } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByText(first.name, { ignore: 'h2' })).toBeNull());

    expect((await sheetOf(first)).getByText(first.code)).toBeTruthy();
  });

  it('gives the focus back to the name it opened from, by the keyboard alone, and not to a list that is left', async () => {
    openApp('/customers', { language: 'vi' });
    const name = await nameOf(first);
    for (let at = 0; at < 80 && document.activeElement !== name; at += 1) await user.tab();
    expect(document.activeElement).toBe(name);

    await user.keyboard('{Enter}');
    await sheetOf(first);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(name));

    await user.keyboard('{Enter}');
    await user.click((await sheetOf(first)).getByRole('button', { name: words.staff.openFull }));
    await onRead();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('is a panel only from 768: a phone’s press opens the page at once, with no panel', async () => {
    atWidth('phone');
    openApp('/customers', { language: 'vi' });
    await user.click((await screen.findAllByRole('button', { name: new RegExp(first.name) }))[0]);

    expect(await screen.findByRole('heading', { level: 2, name: first.name })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('from a tablet’s width draws the same panel over the rows', async () => {
    atWidth('rows');
    openApp('/customers', { language: 'vi' });
    await user.click(await nameOf(first));

    expect((await sheetOf(first)).getByText(first.code)).toBeTruthy();
  });
});
