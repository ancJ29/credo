import { AN_ID } from '../../../tests/made';
import { personOf } from '../../../tests/staff';
import { colourSlotOfName, LIST_FULL, staffConfig } from '@credo/shared';
import { DEMO_STAFF_SETUP, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changeCopy,
  changePeople,
  changeSetup,
  editing,
  openApp,
  person,
  startEditing,
  type Spied,
} from '../../../tests/open';
import { staffAt } from '../../../tests/address';
import { choose, optionsOf } from '../../../tests/choose';
import { ApiError, type Api } from '../../api';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { turns } from '../../../tests/turn';
import { DICTIONARIES } from '../../i18n';
import { RIGHT_TICKS } from '../../../tests/rights';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
/** A label that carries a star is found by its word at the start, as the dictionary spells it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
/** One user for the file, with no wait on the event loop between the actions it makes: the default
 * `delay: 0` hands control back to the loop after every key and click, which a loaded machine
 * stretches; the events themselves, and what the page does with them, are the same. */
const user = userEvent.setup({ delay: null });
/** A row of the list, by the person's name. */
const rowOf = async (name: string) => {
  const rows = (await screen.findAllByText(name)).flatMap((cell) => cell.closest('tr') ?? []);
  expect(rows).toHaveLength(1);
  return rows[0] as HTMLElement;
};
/** A record (a person's row from 768 to 1200), by the person's name. */
const recordOf = async (name: string) => {
  const records = (await screen.findAllByTestId('record')).filter((one) =>
    within(one).queryByText(name),
  );
  expect(records).toHaveLength(1);
  return records[0];
};
/** A card of a detail page, by its title. */
const cardOf = async (title: string) =>
  (await screen.findByRole('heading', { level: 3, name: title })).closest('section') as HTMLElement;
/** The one card of a person read from 768, waited for. */
const facts = () =>
  waitFor(() => {
    const card = document.querySelector<HTMLElement>('[data-part="record-facts"]');
    expect(card).not.toBeNull();
    return card!;
  });
/** The head's row of acts, from 768. */
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
/** The add dialog's fold of the rest, opened by a press, as a person does before typing in it. */
const openMore = () =>
  user.click(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }));

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

const dots = () => document.querySelectorAll('[data-dotted]');

describe('the staff list', () => {
  it('at 1200 with the side menu open (a table about 920 px wide) the columns start within the table, the company’s own ones giving way, so no column is cut', async () => {
    openApp('/staff');
    await rowOf('Nguyễn Thị Lan');

    const heads = screen.getAllByRole('columnheader');
    const start = (head: HTMLElement) => Number.parseInt(head.style.width, 10);
    expect(heads.reduce((sum, head) => sum + start(head), 0)).toBeLessThanOrEqual(920);
    // the person, the status and the quick acts keep their room; the company's own columns give way
    expect(start(heads[0])).toBeGreaterThanOrEqual(190);
    for (const head of heads.slice(3, 5)) {
      expect(Number.parseInt(head.style.minWidth, 10)).toBeLessThanOrEqual(80);
    }
    const lan = await rowOf('Nguyễn Thị Lan');
    // a company's own value cut by the width has its whole text on hover
    expect(within(lan).getAllByRole('cell')[3].style.textOverflow).toBe('ellipsis');
  });

  it('The staff list shows each person’s name, code, department, position, phone and status chip, in given-name order; the status choice opens on Active and shows people who left or everyone', async () => {
    openApp('/staff');

    const lan = await rowOf('Nguyễn Thị Lan');
    // the avatar's initials come with the name, and the company's own fields shown in the list after
    // them, the status chip last
    expect(
      within(lan)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual([
      'LNguyễn Thị LanEMP-0001',
      'Văn phòng · Quản lý',
      '0903-111-001',
      '—',
      '—',
      // working is not said: the switch alone shows it
      '',
      '',
    ]);
    expect(within(lan).getByRole<HTMLInputElement>('switch').checked).toBe(true);
    const codeOf = (row: HTMLElement) =>
      /EMP-\d{4}/.exec(within(row).getAllByRole('cell')[0]?.textContent ?? '')?.[0];
    const codes = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => codeOf(row));
    expect(codes).toEqual([
      'EMP-0007',
      'EMP-0004',
      'EMP-0003',
      'EMP-0002',
      'EMP-0001',
      'EMP-0006',
      'EMP-0005',
    ]);
    expect(screen.queryByText('Hoàng Gia Huy')).toBeNull();
    // the choice opens on Active and offers the three
    const status = screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.status });
    expect(status.value).toBe(words.staff.statusActive);
    expect(await optionsOf(user, status)).toEqual([
      words.staff.statusActive,
      words.staff.statusInactive,
      words.staff.statusAll,
    ]);
    expect(screen.queryByLabelText('Show people who left')).toBeNull();
    // the root holds the right to switch people off, so the status is a switch, on for Lan
    expect(
      within(lan).getByRole<HTMLInputElement>('switch', {
        name: words.staff.switchFor.replace('{{name}}', 'Nguyễn Thị Lan'),
      }).checked,
    ).toBe(true);

    await choose(user, status, words.staff.statusInactive);
    const left = await rowOf('Hoàng Gia Huy');
    expect(within(left).getByText(words.staff.chipInactive)).toBeTruthy();
    expect(
      within(left).getByRole<HTMLInputElement>('switch', {
        name: words.staff.switchFor.replace('{{name}}', 'Hoàng Gia Huy'),
      }).checked,
    ).toBe(false);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull();

    await choose(user, status, words.staff.statusAll);
    await rowOf('Nguyễn Thị Lan');
    expect(screen.getAllByRole('row')).toHaveLength(9);
    const all = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => codeOf(row));
    // the people who left come last, each group in given-name order
    expect(all.at(-1)).toBe('EMP-0008');
  });

  it('From 768 to 1199 the search and status sit on one line that never wraps, with “More” after them holding the department, the position and the contract type', async () => {
    atWidth('rows');
    openApp('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');

    const inRow = [words.staff.search, words.staff.status].map((name) =>
      screen.getByRole(name === words.staff.search ? 'textbox' : 'combobox', { name }),
    );
    // one line holds the two and “More”, in order, and does not wrap
    let row = inRow[0].parentElement!;
    while (!row.contains(inRow[1])) row = row.parentElement!;
    const placeOf = (control: HTMLElement) =>
      [...row.children].findIndex((child) => child.contains(control));
    expect(inRow.map(placeOf)).toEqual([0, 1]);
    const more = screen.getByRole('button', { name: words.staff.filterMore });
    expect(placeOf(more)).toBe(row.children.length - 1);
    // the line's own copy of the department and the position is not drawn, nor the contract type, with nothing set
    expect(screen.queryByRole('combobox', { name: words.staff.filterDepartment })).toBeNull();
    expect(screen.queryByRole('combobox', { name: words.staff.filterPosition })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Contract type' })).toBeNull();

    // “More” opens the three, each under its name, each saying what it filters
    await user.click(more);
    const popover = within(await screen.findByRole('dialog'));
    const left = [words.staff.filterDepartment, words.staff.filterPosition, 'Contract type'].map(
      (name) => popover.getByRole<HTMLInputElement>('combobox', { name }),
    );
    // the department and the position say "all" as their first option, the choice as its placeholder while none is chosen
    expect(await optionsOf(user, left[0])).toContain(words.staff.filterAllDepartments);
    expect(await optionsOf(user, left[1])).toContain(words.staff.filterAllPositions);
    expect(left[2].placeholder).toBe(words.staff.filterAllOf.replace('{{field}}', 'contract type'));
    // and it is drawn in the text's colour, the box's value, not a grey hint
    expect(left[2].closest('.mantine-MultiSelect-input')?.getAttribute('style')).toContain(
      '--input-placeholder-color: var(--credo-text)',
    );
    expect(popover.getByText(words.staff.filterPosition)).toBeTruthy();
    // the name is the accessible name alone on the line: no label is drawn
    for (const control of [...inRow.slice(1), ...left]) {
      const wrapper = control.closest('.mantine-InputWrapper-root') as HTMLElement;
      expect(wrapper.querySelector('label')).toBeNull();
      expect(control.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('From 1200 the bar is one line: the search, the status, the department, “More”, “Columns” and the clear icon, the position behind “More”', async () => {
    atWidth('wide');
    openApp(staffAt({ q: 'lan' }));
    await screen.findAllByText('Nguyễn Thị Lan');

    const search = screen.getByRole('textbox', { name: words.staff.search });
    let row = search.parentElement!;
    const clear = screen.getByRole('button', { name: words.staff.filtersClear });
    while (!row.contains(clear)) row = row.parentElement!;
    const placeOf = (control: HTMLElement) =>
      [...row.children].findIndex((child) => child.contains(control));
    const status = screen.getByRole('combobox', { name: words.staff.status });
    const department = screen.getByRole('combobox', { name: words.staff.filterDepartment });
    const more = screen.getByRole('button', { name: words.staff.filterMore });
    const columns = screen.getByRole('button', { name: words.column.pickName });
    expect([search, status, department, more, columns, clear].map(placeOf)).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
    expect(row.children.length).toBe(6);
    expect(screen.queryByRole('combobox', { name: words.staff.filterPosition })).toBeNull();

    await user.click(more);
    expect(
      within(await screen.findByRole('dialog')).getByRole('combobox', {
        name: words.staff.filterPosition,
      }),
    ).toBeTruthy();
  });

  it('A row whose department and position share a name shows both lines, with no duplicate-key warning', async () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
    openApp('/staff', {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          setup: {
            ...data.setup,
            departments: [{ ...data.setup.departments[0], id: 'd-x', name: 'Kế toán' }],
            positions: [{ ...data.setup.positions[0], id: 'p-x', name: 'Kế toán' }],
          },
          people: data.people.map((held) => ({
            ...held,
            employee: {
              ...held.employee,
              department: { id: 'd-x', name: 'Cũ' },
              position: { id: 'p-x', name: 'Cũ' },
            },
          })),
        })),
    });
    const lan = await rowOf('Nguyễn Thị Lan');

    expect(within(lan).getAllByRole('cell')[1].textContent).toBe('Kế toán · Kế toán');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('same key');
    warn.mockRestore();
  });

  it('A unit removed from the setup reads as none on the row, though the person keeps its saved name', async () => {
    openApp('/staff', {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          department: { id: 'gone-d', name: 'Kế toán' },
          position: { id: 'gone-p', name: 'Giám đốc' },
        })),
    });
    const lan = await rowOf('Nguyễn Thị Lan');

    expect(within(lan).getAllByRole('cell')[1].textContent).not.toContain('Kế toán');
    expect(within(lan).getAllByRole('cell')[1].textContent).not.toContain('Giám đốc');
  });

  it('Inactive with nobody who left says so in a plain line with no button, since nothing narrows it', async () => {
    openApp(staffAt({ status: 'inactive' }), {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          people: data.people.filter((held) => !held.employee.archived),
        })),
    });

    expect(await screen.findByText(words.staff.noLocked)).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatch)).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('A name sort in the address, ascending, is the person heading’s own order', async () => {
    openApp(staffAt({ sort: { by: 'name', down: false } }));

    await rowOf('Nguyễn Thị Lan');
    expect(
      screen.getByRole('button', {
        name: words.column.sortByUp.replace('{{column}}', words.staff.colPerson),
      }),
    ).toBeTruthy();
  });

  it('The department and position selects offer “none” last where someone has none, so a link made on a phone reads the same wider', async () => {
    atWidth('rows');
    openApp(staffAt({ department: '~', position: '~' }));
    // narrowed, the clear button takes the department's room: below 1200 the department and the position sit in “More”, whose badge counts both
    await user.click(
      await screen.findByRole('button', {
        name: `${words.staff.filterMore} (${words.staff.filterMoreSet.replace('{{count}}', '2')})`,
      }),
    );
    const popover = within(await screen.findByRole('dialog'));
    const department = popover.getByRole<HTMLInputElement>('combobox', {
      name: words.staff.filterDepartment,
    });

    expect(department.value).toBe(words.staff.noDepartment);
    expect((await optionsOf(user, department)).at(-1)).toBe(words.staff.noDepartment);
    const position = popover.getByRole<HTMLInputElement>('combobox', {
      name: words.staff.filterPosition,
    });
    expect(position.value).toBe(words.staff.noPosition);
    expect((await optionsOf(user, position)).at(-1)).toBe(words.staff.noPosition);
    expect(screen.getAllByTestId('record')).toHaveLength(1);
    expect(screen.getByText('Bùi Ngọc Anh')).toBeTruthy();
  });

  it('keeps “none” in the department select while it is the chosen value, though everyone has a department, so the select does not read “all” over an empty list', async () => {
    openApp(staffAt({ department: '~' }), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          department: employee.department ?? {
            id: DEMO_STAFF_SETUP.departments[0].id,
            name: DEMO_STAFF_SETUP.departments[0].name,
          },
        })),
    });
    const department = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.staff.filterDepartment,
    });

    expect(department.value).toBe(words.staff.noDepartment);
    expect((await optionsOf(user, department)).at(-1)).toBe(words.staff.noDepartment);
    expect(screen.queryAllByTestId('record')).toHaveLength(0);
  });

  it('a department kept in a slot that is not its name’s hash is drawn in the stored slot on a row', async () => {
    const office = DEMO_STAFF_SETUP.departments.find((unit) => unit.name === 'Văn phòng')!;
    // renamed, it keeps its slot 7; the new name hashes to 4
    expect(colourSlotOfName('Văn phòng lớn')).not.toBe(office.colourSlot);
    atWidth('rows');
    openApp('/staff', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          departments: setup.departments.map((unit) =>
            unit.id === office.id ? { ...unit, name: 'Văn phòng lớn' } : unit,
          ),
        })),
    });
    await screen.findAllByTestId('record');

    const style = within(await recordOf('Nguyễn Thị Lan'))
      .getByText('Văn phòng lớn')
      .getAttribute('style');
    expect(style).toContain(`var(--credo-dept-${office.colourSlot})`);
    expect(style).not.toContain(`var(--credo-dept-${colourSlotOfName('Văn phòng lớn')})`);
  });

  it('From 768 to 1200 one row a person, the first quick act on the row and the password in the menu', async () => {
    atWidth('rows');
    openApp('/staff');
    await screen.findAllByTestId('record');

    expect(screen.queryByRole('table')).toBeNull();
    const lan = within(await recordOf('Nguyễn Thị Lan'));
    expect(lan.getByText('EMP-0001')).toBeTruthy();
    // the department in its colour's words, the position in the line's grey, no chip
    expect(lan.getByText('Văn phòng').getAttribute('style')).toContain(
      'color: var(--credo-dept-7)',
    );
    expect(lan.getByText('Văn phòng').closest('.mantine-Badge-root')).toBeNull();
    expect(lan.getByText('Quản lý').getAttribute('style')).toBeNull();
    expect(lan.getByText('Quản lý').closest('.mantine-Badge-root')).toBeNull();
    expect(lan.getByRole('button', { name: words.person.openQr })).toBeTruthy();
    expect(lan.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    await user.click(lan.getByRole('button', { name: words.person.moreActs }));
    expect(screen.getByRole('menuitem', { name: words.person.openPassword })).toBeTruthy();
  });

  it('A person who may only view sees no status word on a working person, no switch, no quick act and a menu of the two ways to look', async () => {
    openApp('/staff', { as: 'EMP-0004' });
    const lan = await rowOf('Nguyễn Thị Lan');

    expect(within(lan).queryByRole('switch')).toBeNull();
    expect(within(lan).queryByText(words.staff.chipActive)).toBeNull();
    expect(within(lan).queryByRole('button', { name: words.person.openQr })).toBeNull();
    expect(within(lan).queryByRole('button', { name: words.person.openPassword })).toBeNull();
    await user.click(within(lan).getByRole('button', { name: words.person.moreActs }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.staff.viewQuick,
      words.staff.openProfile,
    ]);
  });

  it('Draws no count line under the title and no note under the list', async () => {
    openApp('/staff');
    await rowOf('Nguyễn Thị Lan');

    expect(screen.queryByText(/7 active/)).toBeNull();
    expect(screen.queryByText(/click a name/i)).toBeNull();
    expect(screen.queryByText(/Showing/)).toBeNull();

    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusAll,
    );
    await rowOf('Hoàng Gia Huy');
    expect(screen.queryByText(/come last/i)).toBeNull();
  });

  it('Above a phone, while the search or a department narrows, the clear button by the filters clears them, never the status; the search box has a clear x', async () => {
    openApp(staffAt({ status: 'inactive' }));
    await rowOf('Hoàng Gia Huy');
    expect(screen.queryByText(words.staff.filtersClear)).toBeNull();

    await choose(user, screen.getByRole('combobox', { name: words.staff.filterDepartment }), 'Kho');
    // the clear button by the filters is the only one, and the foot counts the people the department left, though they fit one page
    const clear = await screen.findByRole('button', { name: words.staff.filtersClear });
    expect(screen.getAllByRole('button', { name: words.staff.filtersClear })).toHaveLength(1);
    expect(screen.getByText(/^1–\d+ \/ \d+$/)).toBeTruthy();
    await user.click(clear);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull(),
    );
    expect(screen.queryByText(/ \/ /)).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.status }).value).toBe(
      words.staff.statusInactive,
    );

    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    // one placeholder at every width (the phone's box reads the same word)
    expect(box.placeholder).toBe(words.staff.searchPlaceholder);
    await user.type(box, 'Huy');
    await user.click(screen.getByRole('button', { name: words.staff.searchClear }));
    expect(box.value).toBe('');
    expect(screen.queryByRole('button', { name: words.staff.searchClear })).toBeNull();
  });

  it('Above a phone, a search that finds nothing has the bar’s one “Clear filters”, and it keeps the status', async () => {
    openApp(staffAt({ status: 'inactive' }));
    await rowOf('Hoàng Gia Huy');
    await user.type(
      screen.getByRole('textbox', { name: words.staff.search }),
      'không có ai tên như vậy',
    );
    expect(
      await screen.findByText(
        words.staff.noMatchSearch.replace('{{q}}', 'không có ai tên như vậy'),
      ),
    ).toBeTruthy();

    expect(screen.getAllByRole('button', { name: words.staff.filtersClear })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));

    await rowOf('Hoàng Gia Huy');
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.status }).value).toBe(
      words.staff.statusInactive,
    );
  });

  it('A switch asks first: a press opens the confirm and the switch stays on, a cancel leaves it, and a confirm switches the person off in the list', async () => {
    const { api } = openApp('/staff');
    const nam = await rowOf('Đặng Hoài Nam');
    const switchOf = () =>
      within(nam).getByRole<HTMLInputElement>('switch', {
        name: words.staff.switchFor.replace('{{name}}', 'Đặng Hoài Nam'),
      });

    await user.click(switchOf());

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(new RegExp(words.person.switchOffTitle))).toBeTruthy();
    expect(switchOf().checked).toBe(true);
    expect(api.archiveEmployee).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(switchOf().checked).toBe(true);

    await user.click(switchOf());
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.person.switchOffConfirm,
      }),
    );

    await waitFor(() => expect(api.archiveEmployee).toHaveBeenCalledOnce());
    // the answer reached the copy: he is no longer among the people working
    await waitFor(() => expect(screen.queryByText('Đặng Hoài Nam')).toBeNull());
  });

  it('The ⋯ menu opens each act over the list: the QR code, the password and the email, and “Open profile” and “Edit details” open the page', async () => {
    const { api } = openApp('/staff');
    const lan = await rowOf('Nguyễn Thị Lan');

    await user.click(within(lan).getByRole('button', { name: words.person.openQr }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(within(lan).getByRole('button', { name: words.person.openPassword }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(within(lan).getByRole('button', { name: words.person.moreActs }));
    await user.click(
      screen.getByRole('menuitem', {
        name: new RegExp(`^(${words.person.emailAdd}|${words.person.emailChange})$`),
      }),
    );
    const email = within(await screen.findByRole('dialog'));
    await user.clear(email.getByLabelText(words.person.emailNew));
    await user.type(email.getByLabelText(words.person.emailNew), 'lan.moi@example.test');
    await user.click(email.getByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(api.setEmail).toHaveBeenCalledOnce());
  });

  it('“Edit details” opens the person’s page already editing, and the quick view’s Edit does the same', async () => {
    const first = openApp('/staff');
    const lan = await rowOf('Nguyễn Thị Lan');
    await user.click(within(lan).getByRole('button', { name: words.person.moreActs }));
    await user.click(screen.getByRole('menuitem', { name: words.staff.editInfo }));
    expect(await screen.findByLabelText(starting(words.person.name))).toBeTruthy();
    first.unmount();

    openApp('/staff');
    await user.click(await screen.findByRole('button', { name: 'Trần Văn Hùng' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Trần Văn Hùng' })).getByRole('button', {
        name: words.person.edit,
      }),
    );
    expect(await screen.findByLabelText(starting(words.person.name))).toBeTruthy();
  });

  it('A name opens the quick view, which reads the copy; its Edit, password and QR code close it and open the act, and its foot opens the page, with no lock in it', async () => {
    const { api } = openApp('/staff');
    const calls = await waitFor(() => {
      expect(api.staffCopy).toHaveBeenCalled();
      return api.staffCopy.mock.calls.length;
    });
    await user.click(await screen.findByRole('button', { name: 'Trần Văn Hùng' }));

    const sheet = within(await screen.findByRole('dialog', { name: 'Trần Văn Hùng' }));
    expect(sheet.getByText('0903-111-002')).toBeTruthy();
    expect(api.staffCopy).toHaveBeenCalledTimes(calls);
    await user.click(sheet.getByRole('button', { name: words.person.openPassword }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.passwordSet) }),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Trần Văn Hùng' })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Trần Văn Hùng' }));
    expect(
      within(await screen.findByRole('dialog', { name: 'Trần Văn Hùng' })).queryByRole('button', {
        name: words.person.switchOff,
      }),
    ).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Trần Văn Hùng' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Trần Văn Hùng' })).getByRole('button', {
        name: words.staff.openFull,
      }),
    );
    expect(await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).toBeTruthy();
  });

  it('Escape gives the focus back to the name the quick view was opened from by the keyboard, and the foot, which leaves the list, does not pull it back', async () => {
    openApp('/staff');
    const name = await screen.findByRole('button', { name: 'Trần Văn Hùng' });
    for (let at = 0; at < 80 && document.activeElement !== name; at += 1) await user.tab();
    expect(document.activeElement).toBe(name);

    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Trần Văn Hùng' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(name));

    await user.keyboard('{Enter}');
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Trần Văn Hùng' })).getByRole('button', {
        name: words.staff.openFull,
      }),
    );
    expect(await facts()).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).toBeTruthy();
    expect(document.activeElement).not.toBe(name);
  });

  it('A person who only views sees one who left as a chip too, under “all”', async () => {
    openApp(staffAt({ status: 'all' }), { as: 'EMP-0004' });
    const huy = await rowOf('Hoàng Gia Huy');

    expect(
      within(huy)
        .getByText(words.staff.chipInactive)
        .closest('.mantine-Badge-root')
        ?.getAttribute('data-status'),
    ).toBe('inactive');
  });

  it('The menu’s “Quick view” opens the view, and its close button closes it', async () => {
    openApp('/staff');
    const lan = await rowOf('Nguyễn Thị Lan');
    await user.click(within(lan).getByRole('button', { name: words.person.moreActs }));
    await user.click(screen.getByRole('menuitem', { name: words.staff.viewQuick }));

    expect(await screen.findByRole('dialog', { name: 'Nguyễn Thị Lan' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A password given in the list’s dialog is shown once', async () => {
    openApp('/staff');
    const lan = await rowOf('Nguyễn Thị Lan');
    await user.click(within(lan).getByRole('button', { name: words.person.openPassword }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.person.passwordSet,
      }),
    );
    expect(await screen.findByLabelText(words.person.passwordShown)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A dialog over a newer record says so and takes the newer one its refusal carried: switching off and an email each', async () => {
    const { api } = openApp('/staff', {
      cue: 'archiveEmployee:409',
      override: (spied, original) =>
        spied.setEmail.mockImplementation(async (id) => {
          const current = await personOf(original, id);
          current.employee.name = 'Nam Anh';
          return { kind: 'conflict', current };
        }),
    });
    const nam = await rowOf('Đặng Hoài Nam');
    await user.click(within(nam).getByRole('switch'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.person.switchOffConfirm,
      }),
    );
    expect(await screen.findByText(words.person.dialogConflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const checks = api.staffCopy.mock.calls.length;

    await user.click(within(nam).getByRole('button', { name: words.person.moreActs }));
    await user.click(screen.getByRole('menuitem', { name: words.person.emailAdd }));
    const email = within(await screen.findByRole('dialog'));
    await user.type(email.getByLabelText(words.person.emailNew), 'nam@example.test');
    await user.click(email.getByRole('button', { name: words.parts.save }));

    expect(await screen.findByText(words.person.dialogConflict)).toBeTruthy();
    expect((await screen.findAllByText('Nam Anh')).length).toBeGreaterThan(0);
    expect(api.staffCopy).toHaveBeenCalledTimes(checks);
  });

  it('Each person sees in the menu only the pages their permissions allow, and on a page only the buttons for what they may do; a page they may not open says so, and with no page at all one page says there is nothing for them yet', async () => {
    // the root: every page, every button
    const root = openApp('/staff');
    expect(await screen.findByRole('link', { name: words.staff.add })).toBeTruthy();
    expect(
      menu()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      words.nav.home,
      words.nav.orders,
      words.nav.deliveries,
      words.nav.staff,
      words.nav.customers,
      words.nav.products,
      words.nav.settings,
    ]);
    root.unmount();

    // an office manager: the orders and the staff list, and the button to add; no Settings, no setup
    const lan = openApp('/staff', { as: 'EMP-0001' });
    expect(await screen.findByRole('link', { name: words.staff.add })).toBeTruthy();
    expect(
      menu()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      words.nav.home,
      words.nav.orders,
      words.nav.deliveries,
      words.nav.staff,
      words.nav.customers,
      words.nav.products,
    ]);
    lan.unmount();

    // a warehouse hand who may only see: the list without the button
    const bao = openApp('/staff', { as: 'EMP-0004' });
    await screen.findAllByText('Nguyễn Thị Lan');
    expect(screen.queryByRole('link', { name: words.staff.add })).toBeNull();
    bao.unmount();

    // a page they may not open says so, in the frame their menu draws
    const settings = openApp('/settings', { as: 'EMP-0001' });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
      words.forbidden.title,
    );
    settings.unmount();
    const setup = openApp('/settings/staff', { as: 'EMP-0004' });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
      words.forbidden.title,
    );
    setup.unmount();
    const add = openApp('/staff/new', { as: 'EMP-0004' });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
      words.forbidden.title,
    );
    add.unmount();

    // no page at all: one page says there is nothing yet
    // the data set's drivers hold a page of their own, so the right to deliver is taken away first
    openApp('/staff', { as: 'EMP-0005', noDrivers: true });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
      words.nothing.title,
    );
    expect(
      menu()
        .queryAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([words.nav.home]);
  });

  it('The import button is for a PC alone: the stylesheet draws it from 1200 (`lg`), in the heading and in the empty list, so a phone and a tablet never show it and a PC never sees it appear', async () => {
    const list = openApp('/staff');
    const link = await screen.findByRole('link', { name: words.staff.import });
    expect(link.className).toContain('mantine-visible-from-lg');
    // the add button stays at every width
    expect(screen.getByRole('link', { name: words.staff.add }).className).not.toContain(
      'mantine-visible-from',
    );
    list.unmount();

    openApp('/staff', { noStaff: true });
    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.staff.import }).className).toContain(
      'mantine-visible-from-lg',
    );
  });

  it('Only the root imports staff: the list shows it the button to the import page, and shows it to no one else, whatever staff rights they hold', async () => {
    // the root: the button leads to the import page
    const root = openApp('/staff');
    await user.click(await screen.findByRole('link', { name: words.staff.import }));
    expect(
      (await within(await screen.findByTestId('pc-only-page')).findByRole('heading', { level: 2 }))
        .textContent,
    ).toBe(words.import.title);
    root.unmount();

    // an office manager who may see and add people: the add button, and no import
    const lan = openApp('/staff', { as: 'EMP-0001' });
    expect(await screen.findByRole('link', { name: words.staff.add })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.staff.import })).toBeNull();
    lan.unmount();
  });

  it('A 403 makes the UI read `me` again and redraw', async () => {
    // the cue stands for what the root just changed: the list is refused once, and `me` is read
    const { api } = openApp('/staff', { as: 'EMP-0004', cue: 'staffCopy:403' });
    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await waitFor(() => expect(api.me).toHaveBeenCalledTimes(2));
    // what they may do is as it was, so the page stays theirs and offers another try
    await user.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await rowOf('Nguyễn Thị Lan')).toBeTruthy();
  });
});

describe('a 403 or a 401 on a page', () => {
  /** The app reads `me` again after a 403: the second answer is `answer`. */
  const refusedThen = (answer: () => Promise<never>) => (api: Spied, original: Api) => {
    let reads = 0;
    api.me.mockImplementation(() => (++reads === 1 ? original.me() : answer()));
  };

  it('A 403 makes the UI read `me` again, and a person who may no longer see the list is shown the page that says so', async () => {
    const { api } = openApp('/staff', {
      as: 'EMP-0004',
      cue: 'staffCopy:403',
      override: (api, original) => {
        let reads = 0;
        vi.mocked(api.me).mockImplementation(async () => {
          const answer = await original.me();
          return ++reads === 1 ? answer : { user: { ...answer.user, permissions: {} } };
        });
      },
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nothing.title }),
    ).toBeTruthy();
    expect(api.me).toHaveBeenCalledTimes(2);
  });

  it('A 403 on the settings save reads `me` again, and a person who may no longer change them is shown the page that says so', async () => {
    const { api } = openApp('/settings/branding', {
      as: 'EMP-0003',
      override: (spied, original) => {
        spied.saveConfig.mockRejectedValue(new ApiError(403));
        let reads = 0;
        spied.me.mockImplementation(async () => {
          const answer = await original.me();
          return ++reads === 1 ? answer : { user: { ...answer.user, permissions: {} } };
        });
      },
    });
    await user.type(await screen.findByLabelText(starting(words.settings.name)), 'x');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nothing.title }),
    ).toBeTruthy();
    expect(api.me).toHaveBeenCalledTimes(2);
  });

  it('A 403 that `me` cannot be read after leaves the page as it was, and a 401 there signs out', async () => {
    const unavailable = openApp('/staff', {
      as: 'EMP-0004',
      cue: 'staffCopy:403',
      override: refusedThen(() => Promise.reject(new ApiError(503))),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await waitFor(() => expect(unavailable.api.me).toHaveBeenCalledTimes(2));
    unavailable.unmount();

    const signedOut = openApp('/staff', {
      as: 'EMP-0004',
      cue: 'staffCopy:403',
      override: refusedThen(() => Promise.reject(new ApiError(401))),
    });
    expect(await screen.findByLabelText(new RegExp(words.auth.username))).toBeTruthy();
    expect(signedOut.device.authId()).toBeNull();
  });
});

describe('a page left before it is read', () => {
  it('A page closed before its read ends draws nothing and fails nothing', async () => {
    for (const ends of ['answers', 'fails'] as const) {
      let release = () => Promise.resolve();
      const drawn = openApp('/staff', {
        override: (api, original) => {
          vi.mocked(api.staffCopy).mockImplementation(
            (version) =>
              new Promise((resolve, reject) => {
                release = () =>
                  ends === 'answers'
                    ? original.staffCopy(version).then(resolve)
                    : Promise.resolve(reject(new ApiError(503)));
              }),
          );
        },
      });
      await waitFor(() => expect(drawn.api.staffCopy).toHaveBeenCalled());
      drawn.unmount();

      await release();
      await turns(5);

      expect(document.body.textContent, ends).toBe('');
    }
  });
});

describe('the staff copy on the list', () => {
  it('Says beside the title when the list was last checked, and the refresh icon checks again with the version held and keeps the list', async () => {
    const { api } = openApp('/staff');
    await rowOf('Nguyễn Thị Lan');
    expect(screen.getByTestId('copy-age').textContent).toBe('');
    expect(api.staffCopy).toHaveBeenCalledExactlyOnceWith('');
    const whole = await (api.staffCopy.mock.results[0]?.value as ReturnType<typeof api.staffCopy>);

    await user.click(screen.getByRole('button', { name: words.common.copyRefresh }));

    await waitFor(() => expect(api.staffCopy).toHaveBeenCalledTimes(2));
    expect(api.staffCopy).toHaveBeenLastCalledWith(whole.version);
    await rowOf('Nguyễn Thị Lan');
  });

  it('A person who leaves the copy while their dialog or quick view is open takes it with them, and the list is still drawn', async () => {
    for (const via of ['dialog', 'quick view'] as const) {
      const { api, unmount } = openApp('/staff', {
        override: (spied, original) => {
          let asked = 0;
          spied.staffCopy.mockImplementation(async (version) => {
            if (asked++ === 0) return original.staffCopy(version);
            const whole = await original.staffCopy('');
            if (!whole.changed) return whole;
            const people = whole.data.people.filter(
              (held) => held.employee.id !== person('EMP-0006').id,
            );
            return { ...whole, version: 'gone', data: { ...whole.data, people } };
          });
        },
      });
      const nam = await rowOf('Đặng Hoài Nam');
      if (via === 'dialog') {
        await user.click(within(nam).getByRole('button', { name: words.person.openQr }));
        await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) });
      } else {
        await user.click(await screen.findByRole('button', { name: 'Đặng Hoài Nam' }));
        await screen.findByRole('dialog', { name: 'Đặng Hoài Nam' });
      }

      // the dialog holds the page still: the check is pressed through it
      fireEvent.click(screen.getByRole('button', { name: words.common.copyRefresh, hidden: true }));

      await waitFor(() => expect(api.staffCopy).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.queryByRole('dialog'), via).toBeNull());
      expect(screen.queryByText('Đặng Hoài Nam'), via).toBeNull();
      expect(screen.getAllByText('Nguyễn Thị Lan').length, via).toBeGreaterThan(0);
      unmount();
    }
  });

  it('Shows a person the root just added at the next visit of the list, with no new check', async () => {
    const { api } = openApp('/staff');
    await rowOf('Nguyễn Thị Lan');
    await user.click(screen.getByRole('link', { name: words.staff.add }));
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await screen.findByLabelText(words.addPerson.firstPassword);

    await user.click(menu().getByRole('link', { name: words.nav.staff }));

    await rowOf('Mai Linh');
    expect(api.staffCopy).toHaveBeenCalledTimes(1);
  });
});

describe('a person added', () => {
  const fill = async (name: string, code: string, phone = '', note = '') => {
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), name);
    await user.type(screen.getByLabelText(starting(words.addPerson.code)), code);
    if (phone) await user.type(screen.getByLabelText(words.addPerson.phone), phone);
    if (note) {
      await openMore();
      await user.type(screen.getByLabelText(words.addPerson.note), note);
    }
  };
  const press = () => user.click(screen.getByRole('button', { name: words.addPerson.submit }));

  it('The add dialog, opened as its address does, takes the focus on the name box once its form is drawn, never on the close X, at a wide screen, a middling one and a phone', async () => {
    for (const width of ['wide', 'rows', 'phone'] as const) {
      atWidth(width);
      const root = openApp('/staff/new');
      const box = await screen.findByLabelText(starting(words.addPerson.name));
      await waitFor(() => expect(document.activeElement).toBe(box), { timeout: 3000 });
      expect(document.activeElement).not.toBe(
        screen.getByRole('button', { name: words.parts.close }),
      );
      root.unmount();
    }
  });

  it('The add is a dialog over the list: the staff stay drawn behind it, it names the fold, and for the root says the first password is made and shown once', async () => {
    openApp('/staff/new');

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: new RegExp(words.addPerson.title) })).toBeTruthy();
    expect(await rowOf('Nguyễn Thị Lan')).toBeTruthy();
    // the fold is closed, and says no more than its title
    const fold = dialog.getByRole('button', { name: new RegExp(words.addPerson.more) });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(fold.textContent).toBe(words.addPerson.more);
  });

  it('the department and position selects say what the list says for no one, not “none”', async () => {
    openApp('/staff/new');

    const form = within(await screen.findByRole('dialog'));
    await form.findByRole('combobox', { name: words.addPerson.department });
    const optionsAt = (label: string) =>
      optionsOf(user, form.getByRole('combobox', { name: label }));
    expect((await optionsAt(words.addPerson.department))[0]).toBe(words.staff.noDepartment);
    expect((await optionsAt(words.addPerson.position))[0]).toBe(words.staff.noPosition);
  });

  it('the fold holds one frame, the personal information plain inside it, not a card inside a card', async () => {
    openApp('/staff/new');
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByRole('button', { name: new RegExp(words.addPerson.more) });
    await openMore();

    const title = await dialog.findByRole('heading', { level: 3, name: words.fields.personalCard });
    expect(title.closest('section')?.getAttribute('data-with-border')).toBeNull();
  });

  it('Closing the dialog returns to the list as it was narrowed, and the add button opens it over that list', async () => {
    openApp(staffAt({ q: 'Lan' }));
    await rowOf('Nguyễn Thị Lan');
    await user.click(screen.getByRole('link', { name: words.staff.add }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'Lan',
    );

    await user.click(screen.getByRole('button', { name: words.parts.cancel }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'Lan',
    );
    expect(await rowOf('Nguyễn Thị Lan')).toBeTruthy();
  });

  it(
    'The root adds a person with a name, a code, a phone, a department, a position and a note, and is then shown their sign-in name and a first password once, to copy and hand over',
    SLOW,
    async () => {
      const { api } = openApp('/staff/new');
      await fill('Mai Linh', 'emp-0100', '0909123456', 'Mới vào');
      // the list behind has filters of the same names: the dialog's own boxes are chosen
      const form = within(screen.getByRole('dialog'));
      await choose(user, form.getByRole('combobox', { name: words.addPerson.department }), 'Kho');
      await choose(
        user,
        form.getByRole('combobox', { name: words.addPerson.position }),
        'Nhân viên',
      );

      await press();

      expect(
        await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle }),
      ).toBeTruthy();
      expect(screen.getByLabelText<HTMLInputElement>(words.addPerson.signInName).value).toBe(
        'EMP-0100',
      );
      expect(
        screen.getByLabelText<HTMLInputElement>(words.addPerson.firstPassword).value.length,
      ).toBeGreaterThan(7);
      // each value has a copy button of its own
      expect(
        screen.getByRole('button', {
          name: `${words.operator.copy}: ${words.addPerson.firstPassword}`,
        }),
      ).toBeTruthy();
      expect(api.addEmployee).toHaveBeenCalledWith({
        id: AN_ID,
        name: 'Mai Linh',
        code: 'emp-0100',
        extra: { phone: '0909123456', note: 'Mới vào' },
        departmentId: DEMO_STAFF_SETUP.departments[0]?.id,
        positionId: DEMO_STAFF_SETUP.positions[1]?.id,
      });
    },
  );

  it('The made person’s password is never shown again: another person starts from an empty form', async () => {
    openApp('/staff/new');
    await fill('Mai Linh', 'emp-0100');
    await press();
    const shown = (await screen.findByLabelText<HTMLInputElement>(words.addPerson.firstPassword))
      .value;

    await user.click(screen.getByRole('button', { name: words.addPerson.another }));

    expect(screen.getByLabelText<HTMLInputElement>(starting(words.addPerson.name)).value).toBe('');
    expect(document.body.textContent).not.toContain(shown);
  });

  it('A person added after another is the root’s, with a sign-in', SLOW, async () => {
    openApp('/staff/new');
    await fill('Mai Linh', 'emp-0100');
    await press();
    await user.click(await screen.findByRole('button', { name: words.addPerson.another }));
    await user.type(screen.getByLabelText(starting(words.addPerson.name)), 'Người khác');
    await user.type(screen.getByLabelText(starting(words.addPerson.code)), 'EMP-0101');
    await press();
    await user.click(await screen.findByRole('button', { name: words.addPerson.open }));
    await user.click(await screen.findByRole('tab', { name: words.person.tab.signIn }));
    expect((await screen.findAllByText('EMP-0101')).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.person.signInNotYet)).toBeNull();
  });

  it('A phone is read as it is typed or pasted (+84 as 0, no dashes or spaces), a phone that is not 10 or 11 digits from 0 is said and refuses the add, and a fit one is sent as its digits', async () => {
    const { api } = openApp('/staff/new');
    await fill('Mai Linh', 'emp-0100');
    const box = screen.getByLabelText<HTMLInputElement>(words.addPerson.phone);
    await user.click(box);
    await user.paste('+84 909-123 45');

    expect(box.value).toBe('090912345');
    await press();

    expect(await screen.findByText(words.phone.invalid)).toBeTruthy();
    expect(api.addEmployee).not.toHaveBeenCalled();
    await user.type(box, '6');
    expect(screen.queryByText(words.phone.invalid)).toBeNull();
    await press();
    await screen.findByLabelText(words.addPerson.firstPassword);
    expect(api.addEmployee).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { phone: '0909123456' } }),
    );
  });

  it('Closing the made state returns to the list, which already holds the person', async () => {
    const { api } = openApp('/staff/new');
    await fill('Mai Linh', 'EMP-0100');
    await press();
    await screen.findByLabelText(words.addPerson.firstPassword);

    // shut by its own button alone: no ✕ over a password shown once
    expect(screen.queryByRole('button', { name: words.parts.close })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.parts.done }));

    expect(await rowOf('Mai Linh')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.staffCopy).toHaveBeenCalledTimes(1);
  });

  it('Someone allowed to add people adds one with a name, a code, a phone and a note, without a department, a position or a sign-in, which the root gives; the person’s page says they cannot sign in yet', async () => {
    const { api } = openApp('/staff/new', { as: 'EMP-0001' });
    await fill('Mai Linh', 'emp-0100', '0909123456', 'Mới vào');
    const form = within(screen.getByRole('dialog'));
    expect(form.queryByLabelText(words.addPerson.department)).toBeNull();
    expect(form.queryByLabelText(words.addPerson.position)).toBeNull();

    await press();

    await user.click(await screen.findByRole('tab', { name: words.person.tab.signIn }));
    expect(await screen.findByText(words.person.signInNotYet)).toBeTruthy();
    expect(api.addEmployee).toHaveBeenCalledWith({
      id: AN_ID,
      name: 'Mai Linh',
      code: 'emp-0100',
      extra: { phone: '0909123456', note: 'Mới vào' },
    });
    expect(screen.queryByLabelText(words.addPerson.firstPassword)).toBeNull();
  });

  it('Someone who may add but not see the staff has the dialog over an empty page, and leaves it for the first page they have', async () => {
    openApp('/staff/new', {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: {
            name: 'Hạnh',
            root: false,
            permissions: { 'staff.canCreate': true, 'settings.canEdit': true },
          },
        });
      },
    });
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByLabelText(starting(words.addPerson.name))).toBeTruthy();

    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A code is 2 to 20 of the letters A to Z, digits and hyphens, unique in the company in any case, among people who left too, and is the person’s sign-in name; a code already taken is refused, and its holder is unchanged', async () => {
    const { api } = openApp('/staff/new');
    await fill('Mai Linh', 'E');

    await press();

    expect(await screen.findByText(words.addPerson.codeInvalid)).toBeTruthy();
    expect(api.addEmployee).not.toHaveBeenCalled();

    // a code that a person who left holds, typed in another case
    await user.clear(screen.getByLabelText(starting(words.addPerson.code)));
    await user.type(screen.getByLabelText(starting(words.addPerson.code)), 'emp-0008');
    await press();

    // said in the dialog, and the code's own box is marked
    expect((await screen.findByRole('alert')).textContent).toContain(words.addPerson.taken);
    expect(screen.getByLabelText(starting(words.addPerson.code)).getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(screen.getByLabelText<HTMLInputElement>(starting(words.addPerson.name)).value).toBe(
      'Mai Linh',
    );
    expect(person('EMP-0008').name).toBe('Hoàng Gia Huy');
    expect((await personOf(api, person('EMP-0008').id)).employee.name).toBe('Hoàng Gia Huy');
  });

  it('A code of spaces alone is no code: the add is sent without one, to be numbered', async () => {
    const { api } = openApp('/staff/new');
    await fill('Mai Linh', '   ');

    await press();

    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    expect(vi.mocked(api.addEmployee).mock.calls[0]?.[0]).toEqual({
      id: AN_ID,
      name: 'Mai Linh',
      extra: {},
      departmentId: null,
      positionId: null,
    });
  });

  it('A save that fails says so inside the dialog and keeps what was typed (an add)', async () => {
    openApp('/staff/new', { cue: 'addEmployee:503' });
    await fill('Mai Linh', 'EMP-0100');

    await press();

    expect((await screen.findByRole('alert')).textContent).toContain(words.addPerson.failed);
    expect(screen.getByLabelText<HTMLInputElement>(starting(words.addPerson.name)).value).toBe(
      'Mai Linh',
    );
  });

  it('An add to a full staff list says the list is full and keeps what was typed', async () => {
    openApp('/staff/new', {
      override: (spied) =>
        spied.addEmployee.mockRejectedValueOnce(new ApiError(413, false, null, LIST_FULL)),
    });
    await fill('Mai Linh', 'EMP-0100');

    await press();

    expect((await screen.findByRole('alert')).textContent).toContain(words.lists.full);
    expect(screen.getByLabelText<HTMLInputElement>(starting(words.addPerson.name)).value).toBe(
      'Mai Linh',
    );
  });

  it('The dialog waits for the setup: its add is off until the setup is read, and a setup that cannot be read offers a retry', async () => {
    openApp('/staff/new', { cue: 'getStaffSetup:503' });

    const dialog = within(await screen.findByRole('dialog'));
    expect((await dialog.findAllByRole('alert')).length).toBeGreaterThan(0);
    expect(
      dialog.getByRole<HTMLButtonElement>('button', { name: words.addPerson.submit }).disabled,
    ).toBe(true);
    await user.click(dialog.getByRole('button', { name: words.common.retry }));
    expect(await dialog.findByLabelText(starting(words.addPerson.name))).toBeTruthy();
  });
});

describe('a person’s page', () => {
  const open = (code: string, options: Parameters<typeof openApp>[1] = {}) =>
    openApp(`/staff/${person(code).id}`, options);
  /** A person's page opened already editing, as the router's state says. */
  const openEditing = (code: string, options: Parameters<typeof openApp>[1] = {}) =>
    openApp(editing(`/staff/${person(code).id}`), options);
  /** A tab of the page, opened. */
  const toTab = async (name: string) => user.click(await screen.findByRole('tab', { name }));

  it('A person’s page shows their details, their note, how they sign in and whether they can yet; someone allowed changes their name, phone and note there', async () => {
    const { api } = open('EMP-0002', { as: 'EMP-0001' });

    expect(
      (await screen.findByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).textContent,
    ).toBe('Trần Văn Hùng');
    // read first: the details are text, with no box and no bar
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    // the number stands once, in the card
    expect(screen.getAllByText('0903-111-002')).toHaveLength(1);
    expect(within(await facts()).getByText('0903-111-002')).toBeTruthy();
    expect(screen.getByText(/Được lưu trữ/)).toBeTruthy();
    expect(screen.queryByTestId('save-bar')).toBeNull();
    // the Sign-in tab says whether they can sign in; the code they type stands in the head alone
    await toTab(words.person.tab.signIn);
    const signIn = await screen.findByRole('tabpanel');
    expect(within(signIn).queryByText('EMP-0002')).toBeNull();
    expect(within(signIn).queryByText(words.person.signInNotYet)).toBeNull();
    // someone who may change a person changes their details, and no more: no permissions tab
    expect(screen.queryByRole('tab', { name: words.person.tab.permissions })).toBeNull();
    expect(screen.queryByText(words.person.password, { selector: 'h3' })).toBeNull();

    await startEditing();
    expect(screen.queryByLabelText(words.person.department, { selector: 'select' })).toBeNull();
    const name = screen.getByLabelText(starting(words.person.name));
    await user.clear(name);
    await user.type(name, 'Trần Hùng');
    await user.clear(screen.getByLabelText(words.person.phone));
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    const saved = (await personOf(api, person('EMP-0002').id)).employee;
    expect(saved.name).toBe('Trần Hùng');
    // an emptied field removes its key, and the note, untouched, stays
    expect(saved.extra).toEqual({ note: person('EMP-0002').extra.note });
    expect(api.saveEmployee).toHaveBeenCalledWith(person('EMP-0002').id, {
      version: expect.any(String) as string,
      name: 'Trần Hùng',
      code: 'EMP-0002',
      extra: { note: person('EMP-0002').extra.note },
      shortName: 'Hùng T.',
      personal: { idCard: '000100000002' },
    });
  });

  it('A person’s page, for someone who may only see, changes nothing, and one with no sign-in yet says so', async () => {
    open('EMP-0007', { as: 'EMP-0004' });

    await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' });
    await toTab(words.person.tab.signIn);
    expect(await screen.findByText(words.person.signInNotYet)).toBeTruthy();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    // none of the header's acts: no password, no code, no switching off
    expect(screen.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
  });

  it('A save over someone else’s newer one is refused, what was typed is kept, and the page offers the newer details', async () => {
    const { api } = openEditing('EMP-0002', { cue: 'saveEmployee:409' });
    const name = await screen.findByLabelText(starting(words.person.name));
    await user.clear(name);
    await user.type(name, 'Tên mới');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.conflict);
    expect(screen.getByLabelText<HTMLInputElement>(starting(words.person.name)).value).toBe(
      'Tên mới',
    );
    // the refusal carried the other person's save: what they changed the phone to is under its box
    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', '0903-111-999')),
    ).toBeTruthy();
    // and the reload shows it in the box, not the details first read
    await user.click(screen.getByRole('button', { name: words.person.conflictReload }));
    expect(await screen.findByDisplayValue('0903111999')).toBeTruthy();
    expect(screen.queryByDisplayValue('Tên mới')).toBeNull();
    expect(api.staffCopy).toHaveBeenCalledTimes(1);
  });

  it('A save that fails says so and keeps what was typed', async () => {
    openEditing('EMP-0002', { cue: 'saveEmployee:503' });
    const name = await screen.findByLabelText(starting(words.person.name));
    await user.clear(name);
    await user.type(name, 'Tên mới');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.saveFailed);
    expect(screen.getByLabelText<HTMLInputElement>(starting(words.person.name)).value).toBe(
      'Tên mới',
    );
  });

  it('On a person’s page, adding, changing or archiving says it needs seeing the staff list while that is refused to the person, whatever their department and position give', async () => {
    open('EMP-0004');
    await screen.findByRole('heading', { level: 2, name: 'Phạm Quốc Bảo' });
    await toTab(words.person.tab.permissions);
    const tick = (label: string) => screen.getByRole('checkbox', { name: label });
    const line = words.permissions.needs
      .replace('{{rights}}: ', '')
      .replace('{{what}}', `“${words.permissions.act.view}”`);
    // a box's line at its foot names the right, then what it needs
    const needs = () => screen.queryAllByText((text) => text.endsWith(`: ${line}`));
    // the warehouse allows seeing, so an added right has what it needs
    await user.click(tick(words.permissions.staff_canCreate));
    expect(needs()).toHaveLength(0);

    await user.click(tick(words.permissions.staff_canView));
    expect(needs()).toHaveLength(1);
    // pressed back to what the levels above give, a right is stored as none
    await user.click(tick(words.permissions.staff_canCreate));
    expect(needs()).toHaveLength(0);
    await user.click(tick(words.permissions.staff_canDelete));
    expect(needs()).toHaveLength(1);
    await user.click(tick(words.permissions.staff_canView));
    expect(needs()).toHaveLength(0);
  });

  it('A save that a 403 refuses says the person may not change this, and the boxes and the Save button are gone when they may no longer', async () => {
    openEditing('EMP-0002', {
      as: 'EMP-0001',
      cue: 'saveEmployee:403',
      override: (api, original) => {
        let reads = 0;
        api.me.mockImplementation(async () => {
          const answer = await original.me();
          return ++reads === 1
            ? answer
            : { user: { ...answer.user, permissions: { 'staff.canView': true } } };
        });
      },
    });
    const name = await screen.findByLabelText(starting(words.person.name));
    await user.clear(name);
    await user.type(name, 'Tên mới');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull(),
    );
    expect((await screen.findByRole('alert')).textContent).toBe(words.person.saveForbidden);
    // they may no longer change the person: the boxes close and the person reads as they were
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).toBeTruthy();
  });

  it('Each department and each position carries what its staff may do, and each person may carry their own; the person’s beats the position’s, which beats the department’s, and what none of them allows is refused', async () => {
    const { api } = open('EMP-0004');
    await screen.findByRole('heading', { level: 2, name: 'Phạm Quốc Bảo' });
    await toTab(words.person.tab.permissions);
    const tick = (label: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: label });
    const ticked = () =>
      screen.getAllByRole<HTMLInputElement>('checkbox').filter((one) => one.checked);
    // the warehouse allows seeing and the three records it reads: four ticks, none with a dot, every other right of the catalogue unticked
    expect(tick(words.permissions.staff_canView).checked).toBe(true);
    expect(ticked()).toHaveLength(
      Object.values(DEMO_STAFF_SETUP.departments[0].permissions).filter(Boolean).length,
    );
    expect(screen.getAllByRole('checkbox')).toHaveLength(RIGHT_TICKS - 1);
    expect(dots()).toHaveLength(0);

    // the person's own: allow archiving, which nothing above allows; seeing refused and then pressed back to what the department gives, which stores nothing
    await user.click(tick(words.permissions.staff_canDelete));
    await user.click(tick(words.permissions.staff_canView));
    expect(dots()).toHaveLength(2);
    await user.click(tick(words.permissions.staff_canView));
    expect(dots()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    // only what differs is stored
    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect((await personOf(api, person('EMP-0004').id)).employee.permissions).toEqual({
      'staff.canDelete': true,
    });
    // what is theirs shows as theirs: archiving only, the one that differs from the levels above
    expect(dots()).toHaveLength(1);
    expect(tick(words.permissions.staff_canDelete).checked).toBe(true);
  });

  it('A position’s refusal beats its department’s allowance on the person’s page, and the root’s Allow over it is stored as the person’s own', async () => {
    const { api } = openEditing('EMP-0007');
    await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' });

    // the office allows changing a person's details and the trainee position refuses it
    await choose(
      user,
      screen.getByRole('combobox', { name: words.person.department }),
      'Văn phòng',
    );
    await choose(user, screen.getByRole('combobox', { name: words.person.position }), 'Thực tập');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    await toTab(words.person.tab.permissions);

    const edit = screen.getByRole<HTMLInputElement>('checkbox', {
      name: words.permissions.staff_canEdit,
    });
    // the position refuses it over the department's allowance: unticked, no dot
    expect(edit.checked).toBe(false);
    expect(dots()).toHaveLength(0);
    await user.click(edit);
    expect(edit.checked).toBe(true);
    expect(dots()).toHaveLength(1);
    // the rights are one set: the bar gives no number
    expect(screen.getByTestId('save-bar').textContent).toContain(words.settings.dirtyAny);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    // what the levels above refuse, the person's Allow differs from, so it is stored
    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect((await personOf(api, person('EMP-0007').id)).employee.permissions).toEqual({
      'staff.canEdit': true,
    });
  });

  it('The root moves a person to another department and position and changes their note, and the change is theirs on the list', async () => {
    const { api } = openEditing('EMP-0004');
    await screen.findByRole('heading', { level: 2, name: 'Phạm Quốc Bảo' });

    await choose(
      user,
      screen.getByRole('combobox', { name: words.person.department }),
      'Văn phòng',
    );
    await choose(user, screen.getByRole('combobox', { name: words.person.position }), 'Quản lý');
    await user.type(screen.getByLabelText(words.person.note), 'Chuyển lên văn phòng.');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    const saved = (await personOf(api, person('EMP-0004').id)).employee;
    expect(saved.department?.name).toBe('Văn phòng');
    expect(saved.position?.name).toBe('Quản lý');
    expect(saved.extra).toMatchObject({
      note: 'Chuyển lên văn phòng.',
      personalPhone: '0903 222 004',
    });
    // a person put in no department has none
    await startEditing();
    await choose(
      user,
      screen.getByRole('combobox', { name: words.person.department }),
      words.staff.noDepartment,
    );
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(async () =>
      expect((await personOf(api, person('EMP-0004').id)).employee.department).toBeNull(),
    );
  });

  it('A root saving a person in no department and no position stores neither, and sends no rights when only the note changed', async () => {
    const { api } = openEditing('EMP-0007');
    await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' });
    expect(screen.queryByTestId('save-bar')).toBeNull();

    await user.type(screen.getByLabelText(words.person.note), 'Mới.');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0007').id,
      expect.objectContaining({ departmentId: null, positionId: null }),
    );
    // only the note moved: the rights are left out, so the server keeps the stored layer
    expect(api.saveEmployee.mock.calls[0][1]).not.toHaveProperty('permissions');
  });

  /** A dangerous act pressed: alone it is on the row, of several it stands in "⋯". */
  const takeAway = async (name: string, more: string = words.person.moreActs) => {
    const menuButton = screen.queryByRole('button', { name: more });
    if (menuButton === null) {
      await user.click(screen.getByRole('button', { name }));
      return;
    }
    await user.click(menuButton);
    await user.click(await screen.findByRole('menuitem', { name }));
  };
  const inDialog = () => within(screen.getByRole('dialog'));

  it('The root gives a person a password in a dialog, made by the app or typed twice, of at least 8 characters with a capital, a small letter, a digit and one of `@$!%*?&`; it is shown once, and it signs the person out on every device', async () => {
    const { api } = open('EMP-0007');
    await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' });
    await toTab(words.person.tab.signIn);
    await screen.findByText(words.person.signInNotYet);
    expect(screen.queryByRole('dialog')).toBeNull();

    // typed twice: the dialog waits for the rules and for the two boxes to agree
    await user.click(screen.getByRole('button', { name: words.person.openPassword }));
    await user.click(inDialog().getByText(words.person.passwordTyped));
    const set = () =>
      inDialog().getByRole<HTMLButtonElement>('button', { name: words.person.passwordSet });
    const first = () => inDialog().getByLabelText(starting(words.person.passwordNew));
    const second = () => inDialog().getByLabelText(starting(words.person.passwordAgain));
    await user.type(first(), 'weak');
    expect(set().disabled).toBe(true);
    await user.clear(first());
    await user.type(first(), 'Abcdef1!');
    await user.type(second(), 'Abcdef1!');
    await user.click(set());
    expect(await inDialog().findByDisplayValue('Abcdef1!')).toBeTruthy();
    expect(api.setPassword).toHaveBeenCalledExactlyOnceWith(person('EMP-0007').id, 'Abcdef1!');
    expect(inDialog().getByText(words.person.passwordOnce)).toBeTruthy();
    await user.click(inDialog().getByRole('button', { name: words.parts.done }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // the person can sign in now, and the password is on no screen
    expect(screen.queryByText(words.person.signInNotYet)).toBeNull();
    expect(screen.queryByDisplayValue('Abcdef1!')).toBeNull();

    // made by the app: the default, with none typed, shown once again as a new one
    await user.click(screen.getByRole('button', { name: words.person.openPassword }));
    expect(inDialog().queryByDisplayValue('Abcdef1!')).toBeNull();
    await user.click(inDialog().getByRole('button', { name: words.person.passwordSet }));
    await waitFor(() =>
      expect(api.setPassword).toHaveBeenLastCalledWith(person('EMP-0007').id, null),
    );
    expect(await inDialog().findByText(words.person.passwordOnce)).toBeTruthy();
  });

  it('A password the page could not set says so inside the dialog', async () => {
    open('EMP-0007', { cue: 'setPassword:503' });
    await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' });

    await user.click(screen.getByRole('button', { name: words.person.openPassword }));
    await user.click(inDialog().getByRole('button', { name: words.person.passwordSet }));

    expect((await inDialog().findByRole('alert')).textContent).toBe(words.person.passwordFailed);
  });

  it('The root’s header offers the QR code and the password, the email’s add standing in the Sign-in tab alone, under the working status, and the lock with the delete in “⋯”', async () => {
    open('EMP-0006');
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });

    expect(screen.getByRole('button', { name: words.person.openQr })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.openPassword })).toBeTruthy();
    // a working person shows no tag: only a locked one does
    expect(screen.queryByText(words.staff.chipActive)).toBeNull();
    const add = within(screen.getByRole('tabpanel')).getByRole('button', {
      name: words.person.emailAdd,
    });
    expect(screen.getAllByRole('button', { name: words.person.emailAdd })).toEqual([add]);
    // two acts that take away: neither on the row, both under "⋯"
    expect(screen.queryByRole('button', { name: words.person.switchOff })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.switchOff,
      words.person.delete,
    ]);
  });

  it('A company with QR sign-in off has no QR code in the header, and the password is still offered', async () => {
    open('EMP-0006', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          fields: { ...staffConfig(setup).fields, qr: false },
        })),
    });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });

    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.openPassword })).toBeTruthy();
  });

  it('Someone allowed to switch people off but not the root has only that, on the row, and no ⋯ menu', async () => {
    open('EMP-0006', { as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });

    expect(screen.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.openQr })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.switchOff })).toBeTruthy();
  });

  it('The QR code opens in a dialog that issues one, and its ✕ closes it', async () => {
    const { api } = open('EMP-0006');
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });

    await user.click(screen.getByRole('button', { name: words.person.openQr }));

    expect(await inDialog().findByRole('img', { name: words.person.qrImage })).toBeTruthy();
    expect(api.issueQr).toHaveBeenCalledExactlyOnceWith(person('EMP-0006').id);
    await user.click(inDialog().getByRole('button', { name: words.parts.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Someone allowed locks a person who has not left, after a check in a dialog: they are stopped at their next step, and their record and code are kept; the page then offers to bring them back', async () => {
    const { api } = open('EMP-0006', { as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });

    // the check first: nothing is switched off until it is answered
    await takeAway(words.person.switchOff);
    expect(
      screen.getByRole('dialog', {
        name: new RegExp(words.person.switchOffTitle),
      }),
    ).toBeTruthy();
    expect(api.archiveEmployee).not.toHaveBeenCalled();
    await user.click(inDialog().getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await takeAway(words.person.switchOff);
    await user.click(inDialog().getByRole('button', { name: words.person.switchOffConfirm }));

    expect(await screen.findByText(words.staff.chipInactive)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.archiveEmployee).toHaveBeenCalledOnce();
    // the status says so, the acts of a working person are gone and "bring back" is offered
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.switchOn })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect((await personOf(api, person('EMP-0006').id)).employee).toMatchObject({
      archived: true,
      code: 'EMP-0006',
    });
    // and the list hides them
    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.staff.title }),
    );
    await rowOf('Nguyễn Thị Lan');
    expect(screen.queryByText('Đặng Hoài Nam')).toBeNull();
  });

  it('A switching off that fails says so inside the dialog, and one over a newer record says another change came first, the next press going over it', async () => {
    const failing = open('EMP-0006', { cue: 'archiveEmployee:503' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });
    await takeAway(words.person.switchOff);
    await user.click(inDialog().getByRole('button', { name: words.person.switchOffConfirm }));
    expect((await inDialog().findByRole('alert')).textContent).toBe(words.person.archiveFailed);
    failing.unmount();

    const stale = open('EMP-0006', { cue: 'archiveEmployee:409' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });
    await takeAway(words.person.switchOff);
    await user.click(inDialog().getByRole('button', { name: words.person.switchOffConfirm }));
    expect((await inDialog().findByRole('alert')).textContent).toBe(words.person.dialogConflict);
    // the copy took the newer person the refusal carried, and the dialog stays for the next press
    expect(stale.api.staffCopy).toHaveBeenCalledTimes(1);
    await user.click(inDialog().getByRole('button', { name: words.person.switchOffConfirm }));
    expect(await screen.findByRole('button', { name: words.person.switchOn })).toBeTruthy();
  });

  it('Brought back, a person who left is a working person again: the working status, the acts back, the record as it was', async () => {
    const { api } = open('EMP-0008', { as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();

    // the check first: nobody is switched on until it is answered
    await user.click(screen.getByRole('button', { name: words.person.switchOn }));
    expect(
      screen.getByRole('dialog', {
        name: new RegExp(words.person.switchOnTitle),
      }),
    ).toBeTruthy();
    expect(api.restoreEmployee).not.toHaveBeenCalled();
    await user.click(inDialog().getByRole('button', { name: words.parts.cancel }));
    await user.click(screen.getByRole('button', { name: words.person.switchOn }));
    await user.click(inDialog().getByRole('button', { name: words.person.switchOnConfirm }));

    expect(await screen.findByRole('button', { name: words.person.switchOff })).toBeTruthy();
    expect(api.restoreEmployee).toHaveBeenCalledOnce();
    expect(screen.queryByText(words.staff.chipInactive)).toBeNull();
    expect(screen.queryByText(words.staff.chipActive)).toBeNull();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.switchOn })).toBeNull();
    expect((await personOf(api, person('EMP-0008').id)).employee).toMatchObject({
      archived: false,
      code: 'EMP-0008',
    });
  });

  it('Bringing back is offered only on a person who left, and only to someone allowed to switch people off', async () => {
    const working = open('EMP-0006', { as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });
    expect(screen.getByRole('button', { name: words.person.switchOff })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.switchOn })).toBeNull();
    working.unmount();

    const notAllowed = open('EMP-0008', { as: 'EMP-0004' });
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.switchOn })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    notAllowed.unmount();
  });

  it('A bringing back the BFF refuses says so, and the page stays as it was', async () => {
    const failing = open('EMP-0008', { cue: 'restoreEmployee:503' });
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    await user.click(screen.getByRole('button', { name: words.person.switchOn }));
    await user.click(inDialog().getByRole('button', { name: words.person.switchOnConfirm }));
    expect((await inDialog().findByRole('alert')).textContent).toBe(words.person.restoreFailed);
    await user.click(inDialog().getByRole('button', { name: words.parts.cancel }));
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    failing.unmount();

    open('EMP-0008', { cue: 'restoreEmployee:409' });
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    await user.click(screen.getByRole('button', { name: words.person.switchOn }));
    await user.click(inDialog().getByRole('button', { name: words.person.switchOnConfirm }));
    expect((await inDialog().findByRole('alert')).textContent).toBe(words.person.dialogConflict);
    expect(screen.getByText(words.staff.chipInactive)).toBeTruthy();
  });

  it('Both confirms read in Vietnamese and in English', async () => {
    const left = open('EMP-0008', { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: 'Hoàng Gia Huy' });
    await user.click(screen.getByRole('button', { name: wordsVi.person.switchOn }));
    expect(
      screen.getByRole('dialog', {
        name: new RegExp(wordsVi.person.switchOnTitle),
      }),
    ).toBeTruthy();
    expect(inDialog().getByRole('button', { name: wordsVi.person.switchOnConfirm })).toBeTruthy();
    expect(inDialog().getByRole('button', { name: wordsVi.parts.cancel })).toBeTruthy();
    left.unmount();

    open('EMP-0006', { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: 'Đặng Hoài Nam' });
    await takeAway(wordsVi.person.switchOff, wordsVi.person.moreActs);
    expect(inDialog().getByRole('button', { name: wordsVi.person.switchOffConfirm })).toBeTruthy();
  });

  it('A person who is not there says so, with the way back to the list', async () => {
    openApp(`/staff/${demoId(999)}`);

    expect((await screen.findByRole('status')).textContent).toContain(words.person.notThere);
    expect(
      within(screen.getByRole('main'))
        .getByRole('link', { name: words.staff.title })
        .getAttribute('href'),
    ).toBe('/staff');
  });
});

describe('the personal card: the ID card, the licence, the two dates and the address', () => {
  type Key = 'idCard' | 'licence' | 'startDate' | 'birthDate' | 'address';
  /** The data set's setup with these switches set over its own. */
  const switched =
    (on: Partial<Record<Key, boolean>>) =>
    (spied: Spied, original: Api): void =>
      changeSetup(spied, original, (setup) => ({
        ...setup,
        fields: { ...staffConfig(setup).fields, ...on },
      }));
  const OFF = { idCard: false, licence: false, startDate: false, birthDate: false, address: false };
  const LABELS: Record<Key, string[]> = {
    idCard: [words.fields.idCard],
    licence: [words.fields.licenceNumber, words.fields.licenceClass, words.fields.licenceExpires],
    startDate: [words.fields.startDate],
    birthDate: [words.fields.birthDate],
    address: [words.fields.address],
  };
  const TUNG = `/staff/${person('EMP-0005').id}`;
  /** The same page, opened already editing: the items are boxes. */
  const TUNG_BOXES = editing(TUNG);
  const gridOf = (field: HTMLElement) => field.closest('.mantine-SimpleGrid-root');

  it('draws the card with the dates in one row and the address below, in its own card and not the basic one', async () => {
    openApp(TUNG_BOXES);

    const card = await cardOf(words.fields.personalCard);
    const start = within(card).getByLabelText<HTMLInputElement>(words.fields.startDate);
    const birth = within(card).getByLabelText<HTMLInputElement>(words.fields.birthDate);
    const address = within(card).getByLabelText<HTMLInputElement>(words.fields.address);
    expect([start.value, birth.value, address.value]).toEqual([
      boxDay('2023-08-21'),
      boxDay('1985-01-30'),
      '45 Lê Lợi, Quận 3, TP. Hồ Chí Minh',
    ]);
    expect(gridOf(start)).not.toBeNull();
    expect(gridOf(start)).toBe(gridOf(birth));
    expect(gridOf(address)).not.toBe(gridOf(start));
    expect(start.compareDocumentPosition(address) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const basic = await cardOf(words.person.basic);
    expect(within(basic).queryByLabelText(words.fields.address)).toBeNull();
  });

  it.each(['idCard', 'licence', 'startDate', 'birthDate', 'address'] as const)(
    'The %s switched off leaves its field out and the others in',
    async (key) => {
      openApp(TUNG_BOXES, { override: switched({ [key]: false }) });

      await cardOf(words.fields.personalCard);
      for (const [other, labels] of Object.entries(LABELS)) {
        for (const label of labels) {
          expect(screen.queryAllByLabelText(label).length === 0, `${key} ${other}`).toBe(
            other === key,
          );
        }
      }
    },
  );

  it('All five switched off draw no card at all', async () => {
    openApp(TUNG_BOXES, { override: switched(OFF) });

    await cardOf(words.person.basic);
    expect(screen.queryByRole('heading', { level: 3, name: words.fields.personalCard })).toBeNull();
    for (const label of Object.values(LABELS).flat()) {
      expect(screen.queryAllByLabelText(label)).toHaveLength(0);
    }
  });

  it('Someone who may see personal information but not change it reads the items and changes none; someone without the right sees no card', async () => {
    const reader = openApp(editing(TUNG), {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: {
            name: 'Hạnh',
            root: false,
            permissions: { 'staff.canView': true, 'staff.canSeePersonal': true },
          },
        });
      },
    });

    // the items are read as text, whatever the router asked: no box opens, and there is no Edit
    const card = await facts();
    expect(within(card).getByText('45 Lê Lợi, Quận 3, TP. Hồ Chí Minh')).toBeTruthy();
    // in the start date's own cell: the card holds the company's own fields beside the items
    const cell = within(card).getByText(words.fields.startDate).parentElement!;
    expect(within(cell).getByText('21 Aug 2023')).toBeTruthy();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    reader.unmount();

    openApp(TUNG, {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Hạnh', root: false, permissions: { 'staff.canView': true } },
        });
      },
    });
    await facts();
    expect(screen.queryByText('45 Lê Lợi, Quận 3, TP. Hồ Chí Minh')).toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: words.fields.personalCard })).toBeNull();
  });

  it('The add page shows the card, and Add sends the items typed in `personal`, trimmed', async () => {
    const { api } = openApp('/staff/new');

    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await openMore();
    typeDay(screen.getByLabelText(words.fields.startDate), '2026-03-05');
    typeDay(screen.getByLabelText(words.fields.birthDate), '1999-12-31');
    await user.type(screen.getByLabelText(words.fields.address), ' 7 Trần Phú ');
    await choose(user, screen.getByRole('combobox', { name: words.fields.licenceClass }), 'B2');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    expect(api.addEmployee).toHaveBeenCalledWith(
      expect.objectContaining({
        extra: {},
        personal: {
          startDate: '2026-03-05',
          birthDate: '1999-12-31',
          address: '7 Trần Phú',
          licence: { class: 'B2' },
        },
      }),
    );
    // another person: the items are empty again
    await user.click(screen.getByRole('button', { name: words.addPerson.another }));
    expect(screen.getByLabelText<HTMLInputElement>(words.fields.address).value).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>(words.fields.startDate).value).toBe('');
  });

  it('The add page sends no `personal` when every item is left empty, and none whose switch is off', async () => {
    const empty = openApp('/staff/new');
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    expect(empty.api.addEmployee.mock.calls[0]?.[0]).not.toHaveProperty('personal');
    empty.unmount();

    const off = openApp('/staff/new', { override: switched(OFF) });
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    expect(screen.queryByLabelText(words.fields.birthDate)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    expect(off.api.addEmployee.mock.calls[0]?.[0]).not.toHaveProperty('personal');
  });

  it('A date that is not a real day is not kept by its box, on the add page and on the person’s page', async () => {
    const added = openApp('/staff/new');
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await openMore();
    const start = screen.getByLabelText<HTMLInputElement>(words.fields.startDate);
    typeDay(start, '30/02/2026');
    expect(start.value).toBe('');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    expect(added.api.addEmployee.mock.calls[0]?.[0]).not.toHaveProperty('personal');
    added.unmount();

    openApp(TUNG_BOXES);
    const birth = await screen.findByLabelText<HTMLInputElement>(words.fields.birthDate);
    typeDay(birth, '01/13/1985');
    expect(birth.value).toBe(boxDay('1985-01-30'));
  });

  it('A person’s page saves the items typed in `personal`, an emptied one is sent null, and a value stored while a switch was on survives a save made while it is off', async () => {
    const { api } = openApp(TUNG_BOXES);
    typeDay(await screen.findByLabelText(words.fields.startDate), '2024-01-02');
    await user.clear(screen.getByLabelText(words.fields.address));
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    const personal = api.saveEmployee.mock.calls[0]?.[1].personal;
    expect(personal).toMatchObject({ startDate: '2024-01-02', birthDate: '1985-01-30' });
    expect(personal?.address).toBeNull();

    // the switches off: no card, nothing sent, and the stored values stay on the server
    const off = openApp(TUNG_BOXES, { override: switched(OFF) });
    const name = (await screen.findAllByLabelText(starting(words.person.name))).at(
      -1,
    ) as HTMLElement;
    await user.type(name, ' B');
    await user.click(
      screen.getAllByRole('button', { name: words.settings.save }).at(-1) as HTMLElement,
    );
    await waitFor(() => expect(off.api.saveEmployee).toHaveBeenCalled());
    expect(off.api.saveEmployee.mock.calls[0]?.[1]).not.toHaveProperty('personal');
  });

  it('The labels read in Vietnamese', async () => {
    openApp(TUNG_BOXES, { language: 'vi' });

    expect(await screen.findByLabelText(wordsVi.fields.startDate)).toBeTruthy();
    expect(screen.getByLabelText(wordsVi.fields.birthDate)).toBeTruthy();
    expect(screen.getByLabelText(wordsVi.fields.address)).toBeTruthy();
    expect(screen.getByLabelText(wordsVi.fields.idCard)).toBeTruthy();
    expect(screen.getByLabelText('Ngày ký hợp đồng')).toBeTruthy();
  });
});

describe('the words', () => {
  it('Every new screen reads fully in Vietnamese and in English', async () => {
    const id = person('EMP-0007').id;
    const screens = [
      { path: '/staff', ready: 'table' },
      { path: '/settings/staff', ready: 'textbox' },
      { path: '/staff/new', ready: 'textbox' },
      { path: `/staff/${id}`, ready: 'tab' },
      { path: `/staff/${person('EMP-0008').id}`, ready: 'tab' },
      { path: editing(`/staff/${id}`), ready: 'textbox' },
    ];
    // a key with no words shows as the key: a dotted name that starts with a group, bar a file name
    const KEY = new RegExp(
      `(?<![A-Za-z_.])(${Object.keys(DICTIONARIES.en).join('|')})(?!\\.(?:xlsx|csv)\\b)(\\.[a-z][A-Za-z0-9_]*)+`,
    );
    const missingKey = () => KEY.exec(document.body.textContent)?.[0] ?? null;
    for (const language of ['vi', 'en'] as const) {
      for (const { path, ready } of screens) {
        const drawn = openApp(path, { language });
        await screen.findAllByRole(ready);
        expect(missingKey(), `${language} ${JSON.stringify(path)}`).toBeNull();
        // the screen speaks the language chosen
        expect(document.body.textContent).toContain(DICTIONARIES[language].nav.staff);
        drawn.unmount();
      }
    }
    for (const language of ['vi', 'en'] as const) {
      for (const as of ['EMP-0005']) {
        const drawn = openApp('/staff', { language, as, noDrivers: true });
        await screen.findByRole('status');
        expect(missingKey()).toBeNull();
        drawn.unmount();
      }
      const forbidden = openApp('/settings', { language, as: 'EMP-0001' });
      await screen.findByRole('status');
      expect(missingKey()).toBeNull();
      forbidden.unmount();
    }
  });
});
