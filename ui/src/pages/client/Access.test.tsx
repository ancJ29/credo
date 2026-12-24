import { DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { choose } from '../../../tests/choose';
import { draw } from '../../../tests/render';
import { sceneParts } from '../../scene';
import { StaffListPage } from './StaffListPage';
import { readable } from '../../../tests/address';
import type { Api } from '../../api';

import { DICTIONARIES } from '../../i18n';
import { CHECK_EVERY_MS } from '../../copies';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
const forbidden = () => screen.findByRole('heading', { level: 2, name: words.forbidden.title });

/** Someone with a page but not the staff list: only the settings are theirs. */
const onlySettings = (spied: Spied) => {
  spied.me.mockResolvedValue({
    user: { name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } },
  });
};

describe('a route guard', () => {
  it('Every page opens by its address only for someone whose menu lists it: the 403 page stands in for the rest, and the page’s data is not asked', async () => {
    for (const path of [
      '/staff',
      `/staff/${person('EMP-0002').id}`,
      '/settings/staff',
      '/staff/new',
      `/customers/${DEMO_CUSTOMERS[0].id}`,
      `/products/${DEMO_PRODUCTS[0].id}`,
    ]) {
      const drawn = openApp(path, { override: onlySettings });

      expect(await forbidden(), path).toBeTruthy();
      expect(
        menu()
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual([words.nav.home, words.nav.settings]);
      expect(drawn.api.staffCopy, path).not.toHaveBeenCalled();
      expect(drawn.api.getStaffSetup, path).not.toHaveBeenCalled();
      expect(drawn.api.customersCopy, path).not.toHaveBeenCalled();
      expect(drawn.api.productsCopy, path).not.toHaveBeenCalled();
      drawn.unmount();
    }
  });

  it('Someone who may see the staff list opens a person by its address, and the root opens every page', async () => {
    const reader = openApp(`/staff/${person('EMP-0002').id}`, { as: 'EMP-0004' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).toBeTruthy();
    reader.unmount();

    for (const [path, heading] of [
      ['/settings', words.settings.title],
      ['/staff', words.staff.title],
      ['/settings/staff', words.settings.group.staff.name],
      ['/staff/new', words.staff.title],
    ] as const) {
      const root = openApp(path);
      expect(await screen.findByRole('heading', { level: 2, name: heading }), path).toBeTruthy();
      root.unmount();
    }
  });
});

describe('Settings by permission', () => {
  it('A department, a position or a person may be allowed to change the company’s settings: the page is in their menu and they save', async () => {
    const { api } = openApp('/staff', { as: 'EMP-0003' });

    await screen.findByRole('heading', { level: 2, name: words.staff.title });
    expect(
      menu()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      words.nav.home,
      words.nav.orders,
      words.nav.deliveries,
      words.nav.staff,
      words.nav.products,
      words.nav.settings,
    ]);
    await userEvent.click(menu().getByRole('link', { name: words.nav.settings }));
    await userEvent.click(
      await screen.findByRole('link', { name: starting(words.settings.group.branding.name) }),
    );
    const name = await screen.findByLabelText(starting(words.settings.name));
    await userEvent.clear(name);
    await user.type(name, 'Minh Phát 2');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.saveConfig).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Minh Phát 2' }),
      'v1',
    );
  });

  it('Someone not allowed finds no Settings in the menu, and its address says so', async () => {
    const { api } = openApp('/settings', { as: 'EMP-0001' });

    expect(await forbidden()).toBeTruthy();
    expect(menu().queryByRole('link', { name: words.nav.settings })).toBeNull();
    expect(api.getConfig).toHaveBeenCalledTimes(1);
  });

  it('The root gives the permission to a department on the setup page, and its people are offered it', async () => {
    const { api } = openApp('/settings/staff');
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.setup.edit.replace('{{name}}', 'Giao hàng'),
      }),
    );
    const delivery = within(
      screen.getByRole('group', { name: words.setup.edit.replace('{{name}}', 'Giao hàng') }),
    );

    await userEvent.click(
      delivery.getByRole('checkbox', { name: words.permissions.settings_canEdit }),
    );
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const saved = (await api.getStaffSetup()).setup.departments[2];
    expect(saved?.permissions).toEqual({
      'deliveries.canDeliver': true,
      'settings.canEdit': true,
    });
  });
});

/** The list drawn bare, with the address it keeps beside it. */
function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}

describe('the list’s address', () => {
  const root = { name: 'root', root: true, permissions: {} };
  const drawn = () => {
    const { api, shrink } = sceneParts({ language: 'en' });
    return draw(
      <>
        <StaffListPage
          api={api}
          user={root}
          onSignedOut={() => {}}
          onForbidden={() => {}}
          today={() => ''}
          shrink={shrink}
        />
        <Probe />
      </>,
    );
  };
  const address = () => screen.getByLabelText('address').textContent;

  it('The address keeps both: what is typed and chosen is written once set, and cleared when emptied', async () => {
    drawn();
    const search = await screen.findByLabelText(words.staff.search);

    expect(address()).toBe('');
    // the contract's filter is in its heading from 1200: a list of values, every one ticked until picked
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.column.filterBy.replace('{{column}}', 'Contract type'),
      }),
    );
    await userEvent.click(screen.getByRole('checkbox', { name: words.column.all }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Permanent' }));
    await userEvent.click(screen.getByRole('button', { name: words.column.apply }));
    expect(readable(address())).toBe('?{"f":{"contract":["permanent"]}}');
    await user.type(search, 'lan');
    expect(readable(address())).toBe('?{"q":"lan","f":{"contract":["permanent"]}}');
    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.staff.filterDepartment }),
      'Kho',
    );
    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusAll,
    );
    expect(readable(address())).toBe(
      `?{"q":"lan","d":"${DEMO_STAFF_SETUP.departments[0]?.id}","s":"all","f":{"contract":["permanent"]}}`,
    );
    await userEvent.clear(search);
    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.staff.filterDepartment }),
      words.staff.filterAllDepartments,
    );
    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusActive,
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: words.column.filterByOn.replace('{{column}}', 'Contract type'),
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: words.column.clear }));
    expect(address()).toBe('');
  });

  it('A syllable being composed is not written to the address half-way, and the whole of it is when it ends', async () => {
    drawn();
    const search = await screen.findByLabelText<HTMLInputElement>(words.staff.search);

    fireEvent.compositionStart(search);
    fireEvent.change(search, { target: { value: 'ng' } });
    fireEvent.change(search, { target: { value: 'ngu' } });
    expect(search.value).toBe('ngu');
    expect(address()).toBe('');
    fireEvent.compositionEnd(search);
    expect(readable(address())).toBe('?{"q":"ngu"}');
    // and typing after goes on as before
    await user.type(search, 'y');
    expect(readable(address())).toBe('?{"q":"nguy"}');
  });
});

describe('a right taken away', () => {
  afterEach(() => void vi.useRealTimers());

  /** The app open on a page, its clock the test's. */
  function left(path: string, as: string) {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    return { pass, ...openApp(path, { as }) };
  }
  const entries = () =>
    menu()
      .getAllByRole('link')
      .map((link) => link.textContent);
  /** Who the next ask says the person is: all but this right gone. */
  const only = (right: 'staff.canView' | 'products.canView') => ({
    name: 'Nguyễn Thị Lan',
    root: false,
    permissions: { [right]: true },
  });

  it('stops what it drew at the next ask, which says who the person is now: the menu and the items go, the page they may still see stays', async () => {
    const { api, pass } = left(`/staff/${person('EMP-0005').id}`, 'EMP-0001');
    expect(
      await screen.findByRole('heading', { level: 3, name: words.fields.personalCard }),
    ).toBeTruthy();
    expect(menu().getByRole('link', { name: words.nav.customers })).toBeTruthy();

    api.checkCopies.mockResolvedValueOnce({ moved: {}, user: only('staff.canView') });
    await pass(CHECK_EVERY_MS + 1_000);

    await waitFor(() => expect(entries()).toEqual([words.nav.home, words.nav.staff]));
    expect(screen.queryByRole('heading', { level: 3, name: words.fields.personalCard })).toBeNull();
    expect(document.body.innerHTML).not.toContain('000 100 000 005');
    expect(screen.getByRole('heading', { level: 2, name: person('EMP-0005').name })).toBeTruthy();
  });

  it('is heard by a device that holds the customers alone, none of whose copies moved: their page and its entry go at the next ask', async () => {
    const { api, pass } = left('/customers', 'EMP-0001');
    await screen.findByText(DEMO_CUSTOMERS[0].code);
    expect(entries()).toContain(words.nav.customers);

    api.checkCopies.mockResolvedValueOnce({ moved: {}, user: only('products.canView') });
    await pass(CHECK_EVERY_MS + 1_000);

    expect(await forbidden()).toBeTruthy();
    expect(entries()).toEqual([words.nav.home, words.nav.products]);
    expect(screen.queryByText(DEMO_CUSTOMERS[0].code)).toBeNull();
    // the customers' list also holds the copy of the lists' own fields
    expect(Object.keys(api.checkCopies.mock.calls[0][0])).toEqual(['customers', 'list-fields']);
    // the ask's own answer said so: nobody was asked again who they are
    expect(api.me).toHaveBeenCalledOnce();
  });

  it('is not heard from an ask that ends after the person signed out: the door stays', async () => {
    const { api, pass } = left('/customers', 'EMP-0001');
    await screen.findByText(DEMO_CUSTOMERS[0].code);
    let answer: (reply: Awaited<ReturnType<Api['checkCopies']>>) => void = () => undefined;
    api.checkCopies.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await pass(CHECK_EVERY_MS + 1_000);
    expect(api.checkCopies).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Nguyễn Thị Lan' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));
    answer({ moved: {}, user: only('products.canView') });
    await pass(1_000);

    expect(screen.queryByRole('navigation', { name: words.nav.menu })).toBeNull();
  });
});
