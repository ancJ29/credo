import { AN_ID } from '../../../tests/made';
import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readable } from '../../../tests/address';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { phoneShown } from '@credo/shared';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { inOrder } from '../../order';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const WIDTHS: Width[] = ['phone', 'rows', 'wide'];
const [first, second] = DEMO_CUSTOMERS;
/** A person who may see the customers and nothing more. */
const READER = { 'customers.canView': true };

const reading = (spied: Spied) =>
  spied.me.mockResolvedValue({ user: { name: 'Xem', root: false, permissions: READER } });

/** The address the app is at, as its `f` reads. */
function Where() {
  return <output aria-label="address">{useLocation().pathname + useLocation().search}</output>;
}
const address = () => readable(screen.getByLabelText('address').textContent ?? '');

/** The first customer's copy as the page first reads it, its record changed. */
const changeFirst =
  (change: (extra: Record<string, unknown>) => Record<string, unknown>) =>
  (spied: Spied, original: Api) =>
    spied.customersCopy.mockImplementationOnce(async (version) => {
      const read = await original.customersCopy(version);
      return read.changed
        ? {
            ...read,
            data: {
              records: read.data.records.map((doc) =>
                doc.record.id === first.id
                  ? { ...doc, record: { ...doc.record, extra: change(doc.record.extra) } }
                  : doc,
              ),
            },
          }
        : read;
    });

/** The codes the list draws, in order: a table's first cells, a tablet's framed rows or a phone's rows. */
const codes = () => {
  const table = screen.queryAllByRole('row').slice(1);
  const framed = screen.queryAllByTestId('record');
  const found =
    table.length > 0
      ? table.map((row) => row.querySelector('td')?.textContent ?? '')
      : framed.length > 0
        ? framed.map((row) => row.textContent ?? '')
        : screen
            .getAllByRole('button')
            .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'))
            .map((button) => button.textContent ?? '');
  return found.map((text) => /KH-\d+/.exec(text)?.[0]);
};
const codesOf = (order: typeof DEMO_CUSTOMERS) => order.map((one) => one.code);
const byName = (down: boolean) =>
  [...DEMO_CUSTOMERS].sort((a, b) => (down ? inOrder(b.name, a.name) : inOrder(a.name, b.name)));

const sortButton = (name: string) => screen.getByRole('button', { name });
const section = (title: string) =>
  within(screen.getByRole('heading', { level: 3, name: title }).closest('section')!);
const edit = () => user.click(screen.getByRole('button', { name: words.person.edit }));
const textboxes = () => screen.queryAllByRole('textbox');

beforeEach(hideByWidthNow);

describe('the customers’ list, drawn as the staff list is', () => {
  it('from 1200 is a framed table in code order: the name a link with its code under it, the phone, the address and the acts', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi' });

    await screen.findByText(first.name);
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      words.lists.columns.name,
      words.lists.columns.phone,
      words.lists.columns.address,
      words.staff.colActs,
    ]);
    expect(codes()).toEqual(codesOf(DEMO_CUSTOMERS));
    const link = screen.getByRole('link', { name: first.name });
    expect(link.getAttribute('href')).toBe(`/customers/${first.id}`);
    const row = within(screen.getAllByRole('row')[1]);
    expect(row.getByText(phoneShown(String(first.extra['phone'])))).toBeTruthy();
    expect(row.getByText(String(first.extra['address']))).toBeTruthy();
  });

  it('is sorted by the name’s heading: A to Z, then Z to A, then the code’s order again, the sort written in the address', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    expect(address()).toBe('/customers');

    await user.click(
      sortButton(`${words.column.sortBy.replace('{{column}}', words.lists.columns.name)}`),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(byName(false))));
    expect(address()).toContain('"o":"name"');

    await user.click(
      sortButton(words.column.sortByUp.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(byName(true))));
    expect(address()).toContain('"o":"-name"');

    await user.click(
      sortButton(words.column.sortByDown.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(DEMO_CUSTOMERS)));
    expect(address()).toBe('/customers');
  });

  it('keeps ties in the code’s order, whichever way the names are sorted', async () => {
    atWidth('wide');
    openApp('/customers', {
      language: 'vi',
      override: (spied, original) =>
        spied.customersCopy.mockImplementationOnce(async (version) => {
          const read = await original.customersCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  records: read.data.records.map((doc, at) =>
                    at < 3 ? { ...doc, record: { ...doc.record, name: 'Giống nhau' } } : doc,
                  ),
                },
              }
            : read;
        }),
    });
    await screen.findByText(second.code);

    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes().slice(2, 5)).toEqual(['KH-001', 'KH-002', 'KH-003']));
    await user.click(
      sortButton(words.column.sortByUp.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes().slice(1, 4)).toEqual(['KH-001', 'KH-002', 'KH-003']));
  });

  it('from 768 is one framed row a record with the code, phone and address in one line, and a set sort is a chip that takes it away; on a phone and at 1280 there is no chip', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(address()).toContain('"o":"name"'));
    const chipName = words.column.sortedUp.replace('{{column}}', words.lists.columns.name);
    const remove = () =>
      screen.queryByRole('button', {
        name: words.staff.filterRemove.replace('{{name}}', chipName),
      });
    expect(remove()).toBeNull();

    act(() => atWidth('rows'));
    await waitFor(() =>
      expect(screen.getAllByTestId('record')).toHaveLength(DEMO_CUSTOMERS.length),
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(chipName)).toBeTruthy();
    expect(codes()).toEqual(codesOf(byName(false)));
    // the line says the code, the phone and the address, the address last
    const line = `${first.code} · ${phoneShown(String(first.extra['phone']))} · ${String(first.extra['address'])}`;
    expect(screen.getByText(line)).toBeTruthy();

    act(() => atWidth('phone'));
    await waitFor(() => expect(screen.queryAllByTestId('record')).toHaveLength(0));
    expect(screen.queryByText(chipName)).toBeNull();
    // the sort still holds on a phone, with the phone's line the code and the phone
    expect(codes()).toEqual(codesOf(byName(false)));
    expect(
      screen.getByText(`${first.code} · ${phoneShown(String(first.extra['phone']))}`),
    ).toBeTruthy();
    act(() => atWidth('rows'));

    await user.click(
      await screen.findByRole('button', {
        name: words.staff.filterRemove.replace('{{name}}', chipName),
      }),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(DEMO_CUSTOMERS)));
    expect(address()).toBe('/customers');
    expect(screen.queryByText(chipName)).toBeNull();
  });

  it('a Z to A sort has its own chip words', async () => {
    atWidth('rows');
    openApp('/customers', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    expect(
      screen.queryByRole('button', { name: new RegExp(words.staff.filterRemove.slice(0, 6)) }),
    ).toBeNull();
    // a link opens the list already sorted: the chip says so
    act(() => atWidth('wide'));
    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await user.click(
      sortButton(words.column.sortByUp.replace('{{column}}', words.lists.columns.name)),
    );
    act(() => atWidth('rows'));
    expect(
      await screen.findByText(
        words.column.sortedDown.replace('{{column}}', words.lists.columns.name),
      ),
    ).toBeTruthy();
  });

  it.each(WIDTHS)(
    'an editor has “⋯” at %s with “Mở hồ sơ” and “Sửa thông tin”, which opens the page editing; the menu is named by the customer',
    async (width) => {
      atWidth(width);
      openApp('/customers', { language: 'vi', beside: <Where /> });
      await screen.findByText(first.name);
      if (width === 'phone') {
        await user.click(
          screen.getByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
        );
        const sheet = await screen.findByRole('dialog', { name: first.name });
        expect(
          within(sheet)
            .getAllByRole('button')
            .map((button) => button.textContent)
            .filter((text) => text !== ''),
        ).toEqual(expect.arrayContaining([words.staff.openProfile, words.staff.editInfo]));
        expect(within(sheet).getByText(words.staff.call)).toBeTruthy();
        await user.click(within(sheet).getByText(words.staff.editInfo));
      } else {
        const menus = screen.getAllByRole('button', { name: words.person.moreActs });
        expect(menus).toHaveLength(DEMO_CUSTOMERS.length);
        expect(menus[0].getAttribute('aria-describedby')).toBeTruthy();
        await user.click(menus[0]);
        const items = await screen.findAllByRole('menuitem');
        expect(items.map((item) => item.textContent)).toEqual([
          words.staff.openProfile,
          words.staff.editInfo,
        ]);
        await user.click(items[1]);
      }

      // the page opens editing: boxes and no "Sửa", a way out
      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(address()).toBe(`/customers/${first.id}`);
      expect(await screen.findByRole('textbox', { name: words.lists.columns.phone })).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
      expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    },
  );

  it('a phone’s “⋯” sheet calls the number', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    atWidth('phone');
    openApp('/customers', { language: 'vi' });
    await screen.findByText(first.name);

    await user.click(
      screen.getByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
    );
    await user.click(within(await screen.findByRole('dialog')).getByText(words.staff.call));

    expect(assign).toHaveBeenCalledWith(`tel:${String(first.extra['phone']).replace(/\s/g, '')}`);
    vi.unstubAllGlobals();
  });

  it('“Mở hồ sơ” opens the page read first, at every width', async () => {
    for (const width of WIDTHS) {
      atWidth(width);
      const drawn = openApp('/customers', { language: 'vi' });
      await screen.findByText(first.name);
      if (width === 'phone') {
        await user.click(
          screen.getByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
        );
        await user.click(
          within(await screen.findByRole('dialog')).getByText(words.staff.openProfile),
        );
      } else {
        await user.click(screen.getAllByRole('button', { name: words.person.moreActs })[0]);
        await user.click((await screen.findAllByRole('menuitem'))[0]);
      }
      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(textboxes()).toHaveLength(0);
      expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
      drawn.unmount();
    }
  });

  it.each(['wide', 'rows'] as const)(
    'a reader’s list at %s has no acts column and no “⋯”: the name alone opens the record',
    async (width) => {
      atWidth(width);
      openApp('/customers', { language: 'vi', override: reading });
      await screen.findByText(first.name);

      expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
      expect(screen.queryByRole('columnheader', { name: words.staff.colActs })).toBeNull();
      expect(screen.getByRole('link', { name: first.name }).getAttribute('href')).toBe(
        `/customers/${first.id}`,
      );
    },
  );

  it('a reader’s phone has “⋯” only where there is a number to call; the call stays on the left swipe', async () => {
    atWidth('phone');
    openApp('/customers', {
      language: 'vi',
      override: (spied, original) => {
        reading(spied);
        spied.customersCopy.mockImplementationOnce(async (version) => {
          const read = await original.customersCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  records: read.data.records.map((doc) =>
                    doc.record.id === second.id
                      ? { ...doc, record: { ...doc.record, extra: {} } }
                      : doc,
                  ),
                },
              }
            : read;
        });
      },
    });
    await screen.findByText(first.name);

    expect(
      screen.getByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: words.parts.rowActs.replace('{{name}}', second.name) }),
    ).toBeNull();
    expect(screen.getAllByRole('link', { name: words.staff.call })).toHaveLength(
      DEMO_CUSTOMERS.length - 1,
    );
  });

  it('keeps an open “⋯” when the tablet turns to a computer', async () => {
    atWidth('rows');
    openApp('/customers', { language: 'vi' });
    await screen.findByText(first.name);
    await user.click(screen.getAllByRole('button', { name: words.person.moreActs })[0]);
    expect(await screen.findAllByRole('menuitem')).toHaveLength(2);

    act(() => atWidth('wide'));

    expect(await screen.findAllByRole('menuitem')).toHaveLength(2);
  });

  it('keeps the search, the page and the sort over a turn of the width', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await user.type(
      screen.getByRole('textbox', { name: words.staff.search }),
      'Nguyễn Trãi{Enter}',
    );
    await waitFor(() => expect(codes()).toEqual([first.code]));
    const was = address();

    act(() => atWidth('rows'));
    act(() => atWidth('phone'));
    act(() => atWidth('wide'));

    expect(address()).toBe(was);
    await waitFor(() => expect(codes()).toEqual([first.code]));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'Nguyễn Trãi',
    );
  });
});

describe('a customer’s page, read first', () => {
  it.each(WIDTHS)(
    'at %s opens with no box, the note section drawn and a missing value a dash from 768 and words on a phone',
    async (width) => {
      atWidth(width);
      openApp(`/customers/${first.id}`, {
        language: 'vi',
        override: changeFirst((extra) => ({ ...extra, address: '' })),
      });

      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(textboxes()).toHaveLength(0);
      expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
      if (width === 'phone') {
        // folded rows: the address row says nothing yet
        expect(
          screen.getByRole('button', { name: new RegExp(`^${words.lists.customers.address}`) }),
        ).toBeTruthy();
        await user.click(
          screen.getByRole('button', { name: new RegExp(`^${words.lists.customers.address}`) }),
        );
        expect(screen.getAllByText(words.person.nothingYet).length).toBeGreaterThan(0);
      } else {
        expect(section(words.lists.customers.address).getByText('—')).toBeTruthy();
        expect(
          section(words.lists.customers.note).getByText(String(first.extra['note'])),
        ).toBeTruthy();
        // the code stands under the name, in the head's line, and in the basic section
        expect(screen.getAllByText(new RegExp(first.code)).length).toBeGreaterThan(1);
      }
    },
  );

  it('opens editing where the address says so, and one who may not change the customer reads all the same', async () => {
    atWidth('wide');
    const editing = openApp(
      { pathname: `/customers/${first.id}`, state: { edit: true } },
      { language: 'vi' },
    );
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(await screen.findByRole('textbox', { name: words.lists.columns.phone })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeNull();
    editing.unmount();

    openApp(
      { pathname: `/customers/${first.id}`, state: { edit: true } },
      { language: 'vi', override: reading },
    );
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(textboxes()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.stopEdit })).toBeNull();
  });

  it.each(['rows', 'wide'] as const)(
    'at %s “Sửa” shows no bar until a box changes, then counts one change and two, and “Hoàn tác” reads again with no save and the danger zone back',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(screen.getByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeTruthy();

      await edit();

      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(screen.queryByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeNull();
      expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
      await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 9');
      const bar = within(screen.getByTestId('save-bar'));
      expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();
      await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), ' x');
      expect(bar.getByText(words.settings.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
      // a box put back to what it was is no change
      await user.type(
        screen.getByRole('textbox', { name: words.lists.customers.note }),
        '{Backspace}{Backspace}',
      );
      expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();

      await user.click(bar.getByRole('button', { name: words.settings.undo }));

      expect(textboxes()).toHaveLength(0);
      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(screen.getByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeTruthy();
      expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
    },
  );

  it('a phone’s “Sửa” (the pencil) and its “Hủy” draw the same: boxes, the bar at a change, the zone folded away', async () => {
    atWidth('phone');
    openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });

    await edit();
    expect(screen.getByRole('textbox', { name: words.lists.columns.phone })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.parts.dangerZone })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 9');
    expect(screen.getByTestId('save-bar')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));

    expect(textboxes()).toHaveLength(0);
    expect(screen.getByRole('button', { name: words.parts.dangerZone })).toBeTruthy();
  });

  it('keeps what was typed through a turn of the width, the edit staying open at every width', async () => {
    atWidth('wide');
    openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 9');
    const typed = `${String(first.extra['address'])} 9`;

    for (const width of ['rows', 'phone', 'rows', 'wide'] as const) {
      act(() => atWidth(width));
      expect(
        screen.getByRole<HTMLInputElement>('textbox', { name: words.lists.columns.address }).value,
      ).toBe(typed);
      expect(screen.getByTestId('save-bar')).toBeTruthy();
    }
  });

  it('a name emptied is refused under its box and nothing is sent; a phone that is no phone too', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.clear(
      screen.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
    );
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.customers.nameNeeded)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      'Tên',
    );
    await user.clear(screen.getByRole('textbox', { name: words.lists.columns.phone }));
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.phone }), '123');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.phone.invalid)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('a save reads the page again with the saved line, the bar gone and the zone back', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), ' Thêm.');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    expect(drawn.api.saveCustomer).toHaveBeenCalledOnce();
    expect(textboxes()).toHaveLength(0);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(
      section(words.lists.customers.note).getByText(`${String(first.extra['note'])} Thêm.`),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeTruthy();
  });
});

describe('adding a customer, in a window over the list', () => {
  const windowOf = () =>
    screen.findByRole('dialog', { name: new RegExp(words.lists.customers.newTitle) });
  const box = (label: string) =>
    screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${label}`) });
  const create = () => screen.getByRole('button', { name: words.lists.customers.create });
  /** The code and the note sit under “Thông tin thêm”. */
  const openMore = async () => {
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    await screen.findByRole('textbox', { name: new RegExp(`^${words.lists.columns.code}`) });
  };

  it('opens over the list from the add link, Tên focused, and closes on “Hủy” back to the list as it was narrowed', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    await user.type(screen.getByRole('textbox', { name: words.staff.search }), 'Đại lý{Enter}');
    await waitFor(() => expect(address()).toContain('"q":"Đại lý"'));
    const narrowed = address();

    // the add link carries the list's narrowing, so closing the window returns to it
    const link = screen.getByRole('link', { name: words.lists.customers.newButton });
    expect(readable(link.getAttribute('href') ?? '')).toContain('/customers/new?{"q":"Đại lý"}');
    await user.click(link);

    const dialog = await windowOf();
    await waitFor(() => expect(document.activeElement).toBe(box(words.lists.columns.name)));
    expect(address()).toBe(narrowed.replace('/customers?', '/customers/new?'));
    // the list stays under it, narrowed
    expect(screen.getByRole('heading', { level: 2, name: words.nav.customers })).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(address()).toBe(narrowed);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'Đại lý',
    );
  });

  it('is there while the list cannot be read, and closing it leaves for the list', async () => {
    atWidth('wide');
    openApp('/customers/new', {
      language: 'vi',
      beside: <Where />,
      override: (spied) => {
        spied.customersCopy.mockRejectedValue(new (class extends Error {})('503'));
      },
    });

    const dialog = await windowOf();
    expect(within(dialog).getByRole('button', { name: words.lists.customers.create })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));

    await waitFor(() => expect(address()).toBe('/customers'));
  });

  it('adds a customer with a phone, an address and a note: the page opens read first and the list has them at once', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi' });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Cô Ba');
    await openMore();
    await user.type(box(words.lists.columns.code), 'kh-77');
    await user.type(box(words.lists.columns.phone), '0900111222');
    await user.type(box(words.lists.columns.address), '1 Lê Lợi');
    await user.type(box(words.lists.customers.note), 'Gọi trước');
    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Cô Ba' })).toBeTruthy();
    expect(drawn.api.addCustomer).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      code: 'kh-77',
      name: 'Cô Ba',
      extra: { phone: '0900111222', address: '1 Lê Lợi', note: 'Gọi trước' },
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(textboxes()).toHaveLength(0);
  });

  it('says a taken code at its box, focused, with every box kept, and the next press with another code adds', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi' });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Cô Ba');
    await openMore();
    await user.type(box(words.lists.columns.code), first.code);
    await user.type(box(words.lists.columns.address), '1 Lê Lợi');
    await user.click(create());

    expect(await screen.findByText(words.lists.customers.codeTaken)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(box(words.lists.columns.code)));
    expect(box(words.lists.columns.name).value).toBe('Cô Ba');
    expect(box(words.lists.columns.address).value).toBe('1 Lê Lợi');
    // the same code pressed again is said again, and the focus comes back to the box
    box(words.lists.columns.name).focus();
    await user.click(create());
    await waitFor(() => expect(document.activeElement).toBe(box(words.lists.columns.code)));

    await user.clear(box(words.lists.columns.code));
    await user.type(box(words.lists.columns.code), 'KH-78');
    expect(screen.queryByText(words.lists.customers.codeTaken)).toBeNull();
    await user.click(create());
    expect(await screen.findByRole('heading', { level: 2, name: 'Cô Ba' })).toBeTruthy();
    expect(drawn.api.addCustomer).toHaveBeenCalledTimes(3);
  });

  it('a failed or a forbidden add is said in the window, every box kept', async () => {
    for (const [status, said] of [
      [503, words.lists.customers.createFailed],
      [403, words.lists.customers.createForbidden],
    ] as const) {
      atWidth('wide');
      const { ApiError } = await import('../../api');
      const drawn = openApp('/customers/new', {
        language: 'vi',
        override: (spied) => {
          spied.addCustomer.mockRejectedValueOnce(new ApiError(status));
        },
      });
      const dialog = await windowOf();
      await user.type(box(words.lists.columns.name), 'Cô Ba');
      await user.click(create());

      expect(await within(dialog).findByText(said)).toBeTruthy();
      expect(box(words.lists.columns.name).value).toBe('Cô Ba');
      drawn.unmount();
    }
  });

  it('keeps its boxes through a turn of the width', async () => {
    atWidth('wide');
    openApp('/customers/new', { language: 'vi' });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Cô Ba');
    await user.type(box(words.lists.columns.address), '1 Lê Lợi');

    for (const width of ['rows', 'phone', 'wide'] as const) {
      act(() => atWidth(width));
      expect(box(words.lists.columns.name).value).toBe('Cô Ba');
      expect(box(words.lists.columns.address).value).toBe('1 Lê Lợi');
    }
  });
});
