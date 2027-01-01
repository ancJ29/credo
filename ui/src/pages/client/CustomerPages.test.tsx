import { AN_ID } from '../../../tests/made';
import { DEMO_CUSTOMER_FIELDS, DEMO_CUSTOMERS } from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readable } from '../../../tests/address';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { CODE_TAKEN, phoneShown } from '@credo/shared';
import { type Api, ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { inOrder } from '../../order';
import { unhurried } from '../../../tests/taps';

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
/** The one card of a record read from 768. */
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
/** The customer's delete, on the head's row from 768. */
const remove = () => screen.queryByRole('button', { name: words.lists.customers.delete });
const edit = () => user.click(screen.getByRole('button', { name: words.person.edit }));
const textboxes = () => screen.queryAllByRole('textbox');
const nameBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: new RegExp(`^${words.lists.columns.name}`),
  });
const codeBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: new RegExp(`^${words.lists.columns.code}( \\*)?$`),
  });

beforeEach(hideByWidthNow);

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('the customers’ list, drawn as the staff list is', () => {
  it('from 1200 is a framed table in code order: the name a link with its code under it, the phone, the address and the acts', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi' });

    await screen.findByText(first.name);
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      words.lists.columns.name,
      words.lists.columns.phone,
      words.lists.columns.address,
      DEMO_CUSTOMER_FIELDS[0].label.vi,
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
      // on a phone the edited page keeps its sections folded: a press opens the contacts
      if (width === 'phone') {
        await user.click(
          await screen.findByRole('button', { name: words.lists.customers.contacts }),
        );
      }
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
  it('checks the copy again at a phone’s pull from the top', async () => {
    atWidth('phone');
    const { api } = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('button', { name: words.person.edit });
    const before = api.customersCopy.mock.calls.length;

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    fireEvent.touchEnd(document);

    await waitFor(() => expect(api.customersCopy.mock.calls.length).toBe(before + 1));
  });

  it.each(WIDTHS)(
    'at %s opens with no box, the head’s name and code not repeated, an empty address left out from 768 and said on a phone',
    async (width) => {
      atWidth(width);
      openApp(`/customers/${first.id}`, {
        language: 'vi',
        override: changeFirst((extra) => ({ ...extra, address: '' })),
      });

      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(textboxes()).toHaveLength(0);
      expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
      expect(screen.queryByText('—')).toBeNull();
      // no basic card: the head says the name and the code
      expect(
        screen.queryByRole('heading', { level: 3, name: words.lists.customers.basic }),
      ).toBeNull();
      if (width === 'phone') {
        // folded rows: the address row holds nothing and says so in its grey line
        expect(
          screen
            .getByRole('button', { name: new RegExp(`^${words.lists.customers.address}`) })
            .closest('section')!.textContent,
        ).toContain(words.person.nothingYet);
      } else {
        // a field with no value is no cell of the card
        expect(card().queryByText(words.lists.columns.address)).toBeNull();
        expect(card().getByText(String(first.extra['note']))).toBeTruthy();
        // the code stands in the head's line alone
        expect(screen.getAllByText(new RegExp(first.code))).toHaveLength(1);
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
    expect(remove()).toBeNull();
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
      expect(remove()).toBeTruthy();

      await edit();

      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(remove()).toBeNull();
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
      expect(remove()).toBeTruthy();
      expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
    },
  );

  it('a phone’s customer page has the call as the phone icon beside the number in the folded contact row, a tel link at least 44 px, and no lone “Gọi điện” act under the head', async () => {
    atWidth('phone');
    openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });

    const shown = phoneShown(String(first.extra['phone']));
    const call = await screen.findByRole('link', {
      name: words.phone.call.replace('{{phone}}', shown),
    });
    expect(call.getAttribute('href')).toBe(
      `tel:${String(first.extra['phone']).replace(/\D/g, '')}`,
    );
    expect(screen.queryByRole('group', { name: words.staff.call })).toBeNull();
    expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
    expect(
      screen.getByRole('button', { name: words.lists.customers.contacts }).textContent,
    ).toContain(shown);
  });

  it('a phone’s “Sửa” (the pencil) and its “Hủy” draw the same: boxes, the bar at a change, the zone folded away', async () => {
    atWidth('phone');
    openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });

    await edit();
    // the sections stay folded while edited: a press opens the one to change
    expect(screen.queryByRole('textbox', { name: words.lists.columns.phone })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.lists.customers.contacts }));
    expect(await screen.findByRole('textbox', { name: words.lists.columns.phone })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.parts.dangerZone })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.lists.customers.address }));
    await user.type(
      await screen.findByRole('textbox', { name: words.lists.columns.address }),
      ' 9',
    );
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
      // the edited page keeps its sections folded on a phone: a press opens the address
      if (width === 'phone') {
        await user.click(screen.getByRole('button', { name: words.lists.customers.address }));
        await screen.findByRole('textbox', { name: words.lists.columns.address });
      }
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

  it('changes the code beside the name: small letters of the same code are no change, another is one change, and the save sends it in capitals and the page shows it', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    expect(codeBox().required).toBe(true);

    await user.clear(codeBox());
    await user.type(codeBox(), first.code.toLowerCase());
    expect(screen.queryByTestId('save-bar')).toBeNull();
    await user.clear(codeBox());
    await user.type(codeBox(), 'moi-77');
    const bar = within(screen.getByTestId('save-bar'));
    expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({ code: 'MOI-77' }),
    );
    expect(await screen.findAllByText(/MOI-77/)).not.toHaveLength(0);
  });

  it('refuses a code emptied or that is no code under its box, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    for (const typed of ['', 'a b!']) {
      await user.clear(codeBox());
      if (typed) await user.type(codeBox(), typed);
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      expect(await screen.findByText(words.lists.customers.codeInvalid)).toBeTruthy();
    }
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('says a code another customer holds at its box with whose it is, takes the focus, keeps what was typed and draws no second message; another code then saves', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(nameBox(), ' mới');
    await user.clear(codeBox());
    await user.type(codeBox(), second.code.toLowerCase());
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    const said = words.person.codeTakenBy
      .replace('{{code}}', second.code)
      .replace('{{name}}', second.name);
    expect(await screen.findByText(said)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(codeBox()));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(nameBox().value).toBe(`${first.name} mới`);
    expect(codeBox().value).toBe(second.code.toLowerCase());
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(1);

    await user.clear(codeBox());
    await user.type(codeBox(), 'moi-78');
    expect(screen.queryByText(said)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
  });

  it('says a taken code plainly where the copy does not hold whose it is', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(codeBox(), '9');
    drawn.api.saveCustomer.mockRejectedValueOnce(new ApiError(409, false, null, CODE_TAKEN));
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.customers.codeTaken)).toBeTruthy();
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
    expect(card().getByText(`${String(first.extra['note'])} Thêm.`)).toBeTruthy();
    expect(remove()).toBeTruthy();
  });
});

describe('adding a customer, in a window over the list', () => {
  const windowOf = () =>
    screen.findByRole('dialog', { name: new RegExp(words.lists.customers.newTitle) });
  /** A box by its label, where another label may begin with the same word (the code's “Mã” and a field's “Mã số thuế”). */
  const box = (label: string) =>
    screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${label}( \\*)?$`) });
  const create = () => screen.getByRole('button', { name: words.lists.customers.create });
  /** The code and the note sit under “Thông tin thêm”. */
  const openMore = async () => {
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    await screen.findByRole('textbox', { name: words.lists.columns.code });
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

/** The company's own fields of its customers, as its root saved them: a choice and a text. */
const GROUP = {
  key: 'group',
  label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
  kind: 'choice' as const,
  options: [
    { value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } },
    { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
  ],
  inList: true,
};
const TAX = {
  key: 'taxId',
  label: { vi: 'Mã số thuế', en: 'Tax id' },
  kind: 'text' as const,
  options: [],
  inList: false,
};
const LIMIT = {
  key: 'limit',
  label: { vi: 'Hạn mức', en: 'Limit' },
  kind: 'number' as const,
  options: [],
  inList: false,
};
/** The root has saved these fields, over the demo's two, before the app opens; the first customer holds `extra` more, or less where a value is undefined. */
const withFields =
  (fields: object[], extra: Record<string, unknown> = {}) =>
  (spied: Spied, original: Api) => {
    void original
      .getCustomerSetup()
      .then(({ version }) =>
        original.saveCustomerSetup({ customFields: fields as never }, version),
      );
    // a value given as undefined is taken away
    changeFirst((was) =>
      Object.fromEntries(
        Object.entries({ ...was, ...extra }).filter(([, value]) => value !== undefined),
      ),
    )(spied, original);
  };
const ownTitle = words.person.ownFields;

describe('a customer’s own fields, on their page', () => {
  it('draws no section where the company has set no field', async () => {
    atWidth('wide');
    openApp(`/customers/${first.id}`, { language: 'vi', override: withFields([]) });

    await screen.findByRole('heading', { level: 2, name: first.name });
    // the edited page is drawn in sections, one of them the fields' where there are any
    await edit();

    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
  });

  it('reads each field in the card after the note: the value as the company named it, a field with no value left out', async () => {
    atWidth('wide');
    openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'dealer', taxId: undefined }),
    });

    await screen.findByRole('heading', { level: 2, name: first.name });

    await waitFor(() => expect(card().getByText('Đại lý')).toBeTruthy());
    expect(card().getByText(GROUP.label.vi)).toBeTruthy();
    expect(card().queryByText(TAX.label.vi)).toBeNull();
    expect(card().queryByText('—')).toBeNull();
    expect(textboxes()).toHaveLength(0);
    const note = card().getByText(String(first.extra['note']));
    expect(
      note.compareDocumentPosition(card().getByText('Đại lý')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('on a phone leaves a field with no value off the page, and says nothing yet where none has', async () => {
    atWidth('phone');
    openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'dealer', taxId: undefined }),
    });

    await screen.findByRole('heading', { level: 2, name: first.name });
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${ownTitle}`) }));

    expect(screen.getByText('Đại lý')).toBeTruthy();
    expect(screen.queryByText(TAX.label.vi)).toBeNull();
  });

  it('on a phone folds a section where no field has a value, saying so', async () => {
    atWidth('phone');
    openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([TAX], { group: undefined, taxId: undefined }),
    });

    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(
      screen.getByRole('button', { name: new RegExp(`^${ownTitle}`) }).closest('section')!
        .textContent,
    ).toContain(words.person.nothingYet);
    expect(screen.queryByText(TAX.label.vi)).toBeNull();
  });

  it('edits each as a box, counts a change to one as a change in the bar, and saves it beside the values the form does not show', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'dealer', taxId: undefined, hidden: 'kept' }),
    });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(await screen.findByRole('textbox', { name: TAX.label.vi }), '0312345678');
    expect(
      within(screen.getByTestId('save-bar')).getByText(
        words.settings.dirty.replace('{{count}}', '1'),
      ),
    ).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), ' Thêm.');
    expect(
      within(screen.getByTestId('save-bar')).getByText(
        words.settings.dirtyMany.replace('{{count}}', '2'),
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({
        extra: expect.objectContaining({
          taxId: '0312345678',
          group: 'dealer',
          hidden: 'kept',
          note: `${String(first.extra['note'])} Thêm.`,
        }) as object,
      }),
    );
    await waitFor(() => expect(card().getByText('0312345678')).toBeTruthy());
  });

  it('keeps the value of a field the root removed, and one whose option was removed shows as itself and saves unchanged with no change in the bar', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, {
      language: 'vi',
      // the stored group is an option the field no longer has; `old` is a field no longer set
      override: withFields([GROUP, TAX], { group: 'gone', old: 'value' }),
    });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    expect((await screen.findAllByDisplayValue('gone')).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), '!');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByRole('status');
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({
        extra: expect.objectContaining({ group: 'gone', old: 'value' }) as object,
      }),
    );
  });

  it('refuses a value that does not fit its kind, under its box, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([LIMIT]),
    });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(await screen.findByRole('textbox', { name: LIMIT.label.vi }), 'abc');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('says the details are too long where the whole bag passes its bound, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: withFields([TAX]),
    });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await screen.findByRole('textbox', { name: TAX.label.vi });
    fireEvent.change(screen.getByRole('textbox', { name: words.lists.customers.note }), {
      target: { value: 'x'.repeat(9000) },
    });

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('opens without the fields where their copy cannot be read, and a save keeps the values it did not show', async () => {
    atWidth('wide');
    const drawn = openApp(`/customers/${first.id}`, {
      language: 'vi',
      override: (spied, original) => {
        changeFirst((was) => ({ ...was, group: 'dealer' }))(spied, original);
        spied.listFieldsCopy.mockRejectedValue(new ApiError(503));
      },
    });
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), '!');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByRole('status');
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({
        extra: expect.objectContaining({ group: 'dealer' }) as object,
      }),
    );
  });
});

describe('a customer’s own fields, in the add window', () => {
  const windowOf = () =>
    screen.findByRole('dialog', { name: new RegExp(words.lists.customers.newTitle) });
  const create = () => screen.getByRole('button', { name: words.lists.customers.create });
  const openMore = () => user.click(screen.getByRole('button', { name: words.lists.more }));

  it('shows them under “Thông tin thêm”, after the code and before the note, and adds them with the customer', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi', override: withFields([TAX]) });
    await windowOf();
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      'Cô Ba',
    );
    await openMore();
    const tax = await screen.findByRole('textbox', { name: new RegExp(`^${TAX.label.vi}`) });
    const code = screen.getByRole('textbox', { name: words.lists.columns.code });
    const note = screen.getByRole('textbox', { name: words.lists.customers.note });
    const before = (one: HTMLElement, other: HTMLElement) =>
      Boolean(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(code, tax)).toBe(true);
    expect(before(tax, note)).toBe(true);
    await user.type(screen.getByRole('textbox', { name: TAX.label.vi }), '0312345678');
    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Cô Ba' })).toBeTruthy();
    expect(drawn.api.addCustomer).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { taxId: '0312345678' } }),
    );
    await waitFor(() => expect(card().getByText('0312345678')).toBeTruthy());
  });

  it('opens the fold at a refused value and sends nothing; and says the details are too long', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi', override: withFields([LIMIT, TAX]) });
    await windowOf();
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      'Cô Ba',
    );
    await openMore();
    await user.type(await screen.findByRole('textbox', { name: LIMIT.label.vi }), 'abc');
    await user.click(create());

    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(drawn.api.addCustomer).not.toHaveBeenCalled();

    const limit = screen.getByRole('textbox', { name: LIMIT.label.vi });
    await user.clear(limit);
    fireEvent.change(screen.getByRole('textbox', { name: words.lists.customers.note }), {
      target: { value: 'x'.repeat(9000) },
    });
    await user.click(create());

    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.addCustomer).not.toHaveBeenCalled();
  });
});

/** A field keyed as a built-in cell and shown in the list, with a value of its own on the first customer. */
const NAMED = {
  key: 'name',
  label: { vi: 'Tên gọi khác', en: 'Other name' },
  kind: 'text' as const,
  options: [],
  inList: true,
};

describe('a customer’s own fields, in the list and its quick view', () => {
  it('shows a field marked for the list as a column after the address, a badge for a choice and a dash where a customer has no value; one not marked has none', async () => {
    atWidth('wide');
    openApp('/customers', {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'dealer', taxId: 'x' }),
    });

    await screen.findByText(first.name);

    await waitFor(() =>
      expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
        words.lists.columns.name,
        words.lists.columns.phone,
        words.lists.columns.address,
        GROUP.label.vi,
        words.staff.colActs,
      ]),
    );
    const row = within(screen.getAllByRole('row')[1]);
    expect(row.getByText('Đại lý')).toBeTruthy();
    expect(screen.queryByText(TAX.label.vi)).toBeNull();
  });

  it('adds nothing where the company has no field', async () => {
    atWidth('wide');
    openApp('/customers', { language: 'vi', override: withFields([]) });

    await screen.findByText(first.name);

    await waitFor(() =>
      expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
        words.lists.columns.name,
        words.lists.columns.phone,
        words.lists.columns.address,
        words.staff.colActs,
      ]),
    );
  });

  it('never puts a field keyed name where the customer’s own name stands: its value is a column of its own', async () => {
    atWidth('wide');
    openApp('/customers', {
      language: 'vi',
      override: withFields([NAMED], { name: 'Giá trị riêng' }),
    });

    expect(await screen.findByText('Giá trị riêng')).toBeTruthy();
    expect(screen.getByRole('link', { name: first.name })).toBeTruthy();
    expect(codes()[0]).toBe(first.code);
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toContain(
      NAMED.label.vi,
    );
  });

  it('finds a customer by the value of a field marked for the list, and by none of an unmarked one', async () => {
    atWidth('wide');
    openApp('/customers', {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'retail', taxId: 'MST-99' }),
    });
    await screen.findByText(first.name);
    await screen.findByText(GROUP.label.vi);

    const search = screen.getByRole('textbox', { name: words.staff.search });
    await user.type(search, 'Khách lẻ{Enter}');

    await waitFor(() => expect(codes()).toContain(first.code));
    await user.clear(search);
    await user.type(search, 'MST-99{Enter}');
    expect(
      await screen.findByText(words.staff.noMatchSearch.replace('{{q}}', 'MST-99')),
    ).toBeTruthy();
  });

  it('has every field in the quick view, the unmarked too, one line each', async () => {
    atWidth('wide');
    openApp('/customers', {
      language: 'vi',
      override: withFields([GROUP, TAX], { group: 'dealer', taxId: 'MST-99' }),
    });
    await user.click(await screen.findByRole('link', { name: first.name }));

    const sheet = within(await screen.findByRole('dialog', { name: first.name }));
    const own = await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    const lines = within(own.closest('section')!);
    expect(lines.getByText(GROUP.label.vi)).toBeTruthy();
    expect(lines.getByText('Đại lý')).toBeTruthy();
    expect(lines.getByText(TAX.label.vi)).toBeTruthy();
    expect(lines.getByText('MST-99')).toBeTruthy();
  });
});
