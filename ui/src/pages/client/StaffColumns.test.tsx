import type { UserView } from '@credo/shared';
import { DEMO_CODE, DEMO_CUSTOM_FIELDS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { staffAt } from '../../../tests/address';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { createDeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';
import { sceneParts } from '../../scene';
import { shownDay } from '../../day';
import { StaffListPage } from './StaffListPage';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
/** The company's own fields, by their names in Vietnamese: the contract and the contract date are ticked by the company, the plate is not. */
const CONTRACT = 'Loại hợp đồng';
const PLATE = 'Biển số xe';
const root: UserView = { name: 'root', root: true, permissions: {}, person: 'p-root' };
const reader: UserView = {
  name: 'reader',
  root: false,
  permissions: { 'staff.canView': true },
  person: 'p-reader',
};

/** The key the device keeps a person's choice of the staff table under. */
const keyOf = (person: string) => `credo.shown-columns.${DEMO_CODE}.${person}.staff`;

const memory = (initial: Record<string, string> = {}) => {
  const kept = new Map(Object.entries({ 'credo.client': DEMO_CODE, ...initial }));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** The staff list drawn for `who` on a device, as the app binds the choice to the signed-in person. */
function drawn(who: UserView, store = memory(), path = '/staff') {
  const device = createDeviceStore(store);
  const { api, shrink } = sceneParts({ language: 'vi' });
  return {
    store,
    ...draw(
      <StaffListPage
        api={api}
        user={who}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => ''}
        shrink={shrink}
        columnWidths={device.columnWidths}
        shownColumns={(table) => device.shownColumns(table, who.person!)}
      />,
      'vi',
      path,
    ),
  };
}

/** The headings of the table, by their words (what follows a heading in its menus is left out). */
const headings = async () => {
  await screen.findAllByRole('columnheader');
  return screen
    .getAllByRole('columnheader')
    .map((head) => head.textContent?.replace(/\s+/g, ' ').trim() ?? '');
};
const has = async (word: string) => (await headings()).some((head) => head.startsWith(word));
const choose = () => screen.getByRole('button', { name: words.column.pickName });
const tick = async (name: string) => {
  await user.click(await screen.findByRole('checkbox', { name }));
};

describe('the staff list’s columns are each person’s to choose', () => {
  beforeEach(hideByWidthNow);

  it('with no choice kept the table is the company’s own: its department, phone and ticked fields, then the status and the acts', async () => {
    drawn(root);

    const found = await headings();
    // the fixed columns around the company's own fields that are shown in the list
    const starts = [
      words.staff.colPerson,
      words.staff.colDepartmentPosition,
      words.staff.colPhone,
      ...DEMO_CUSTOM_FIELDS.filter((field) => field.inList).map((field) => field.label.vi),
      words.staff.colStatus,
      words.staff.colActs,
    ].map((word) => word.split(' ')[0]);
    expect(found).toHaveLength(starts.length);
    starts.forEach((start, at) => expect(found[at].startsWith(start), start).toBe(true));
    expect(found[1]).toContain(words.staff.colDepartmentPosition);
    expect(found[3]).toContain(CONTRACT);
    expect(await has(PLATE)).toBe(false);
  });

  it('the root ticks a fact of the company’s that is not on, and one of a person’s, unticks the phone, and the table follows at once, in the same order as the person’s page', async () => {
    drawn(root);
    await headings();

    await user.click(choose());
    await tick(PLATE);
    await tick(words.fields.birthDate);
    await tick(words.staff.colPhone);

    await waitFor(async () => expect(await has(PLATE)).toBe(true));
    expect(await has(words.staff.colPhone)).toBe(false);
    const found = await headings();
    // the personal facts stand before the company’s own, as the person’s page orders them
    expect(found.findIndex((head) => head.startsWith(words.fields.birthDate))).toBeLessThan(
      found.findIndex((head) => head.startsWith(CONTRACT)),
    );
    expect(found.findIndex((head) => head.startsWith(PLATE))).toBeGreaterThan(
      found.findIndex((head) => head.startsWith(CONTRACT)),
    );
    // the value is written as the person’s page writes it
    const lan = (await screen.findByText('Nguyễn Thị Lan')).closest('tr')!;
    expect(within(lan).getByText(shownDay('1988-06-09', 'vi'))).toBeTruthy();
  });

  it('with the default view a contract’s badge and its day are never cut, whatever width the table leaves their columns', async () => {
    drawn(root);
    await headings();

    // the badges and the days the demo's people hold, found by what they say
    const shown = [
      ...DEMO_CUSTOM_FIELDS.find(({ label }) => label.vi === CONTRACT)!.options.map(
        ({ label }) => label.vi,
      ),
      shownDay('2023-08-21', 'vi'),
    ].flatMap((word) => screen.queryAllByText(word));
    expect(shown.map((found) => found.textContent)).toContain(shownDay('2023-08-21', 'vi'));
    expect(shown.length).toBeGreaterThan(1);
    for (const found of shown) {
      const cell = found.closest('td')!;
      expect(cell.style.maxWidth, found.textContent).toBe('');
      expect(cell.style.overflow, found.textContent).toBe('');
    }
    // a badge's column is never narrower than the badge: its box is as wide as all its words
    const badge = shown.find((found) => found.textContent !== shownDay('2023-08-21', 'vi'))!;
    const box = badge.closest('td')!.firstElementChild!;
    expect(getComputedStyle(box).width).toBe('max-content');
  });

  it('with the default view the columns start and give way as today; with one more shown none goes under what it needs, a day and an ID card are whole, and the table scrolls', async () => {
    drawn(root);
    await headings();
    const head = (word: string) =>
      screen.getAllByRole('columnheader').find((one) => one.textContent?.startsWith(word))!;
    expect(head(CONTRACT).style.width).toBe('100px');
    expect(head(CONTRACT).style.minWidth).toBe('80px');

    await user.click(choose());
    await tick(words.fields.idCard);
    await tick(words.fields.address);
    for (const [name, wide] of [
      [words.fields.idCard, 150],
      [words.fields.address, 140],
      [CONTRACT, 100],
      [words.staff.colDepartmentPosition, 130],
    ] as const) {
      expect(head(name).style.width, name).toBe(`${wide}px`);
      expect(head(name).style.minWidth, name).toBe(`${wide}px`);
    }
    // the contract date is a day: whole, starting at 110
    expect(head('Ngày ký').style.minWidth).toBe('110px');
    // the room the table asks for: 200 the name + 130 + 115 + 100 + 110 + 150 + 140 + the status 140 + the acts 135
    expect(document.querySelector('[style*="--table-min-width"]')!.getAttribute('style')).toContain(
      `${1220 / 16}rem`,
    );
  });

  it('the choice is found again after a reload on the same computer, and “Về mặc định” brings the company’s table back and clears what was kept', async () => {
    const first = drawn(root);
    await headings();
    await user.click(choose());
    await tick(words.fields.address);
    expect(await has(words.fields.address)).toBe(true);
    expect(JSON.parse(first.store.kept.get(keyOf('p-root'))!)).toEqual({ address: true });
    first.unmount();

    const second = drawn(root, first.store);
    expect(await has(words.fields.address)).toBe(true);
    await user.click(choose());
    await user.click(await screen.findByRole('button', { name: words.column.pickReset }));
    expect(await has(words.fields.address)).toBe(false);
    expect(second.store.kept.has(keyOf('p-root'))).toBe(false);
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
  });

  it('“Về mặc định” is offered only while the choice differs from the default', async () => {
    drawn(root);
    await headings();
    await user.click(choose());
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
    await tick(words.person.note);
    expect(screen.getByRole('button', { name: words.column.pickReset })).toBeTruthy();
    await tick(words.person.note);
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
  });

  it('a second person on the same computer has the default, and each keeps their own', async () => {
    const mine = drawn(root);
    await headings();
    await user.click(choose());
    await tick(words.person.note);
    expect(await has(words.person.note)).toBe(true);
    mine.unmount();

    const theirs = drawn({ ...root, person: 'p-other' }, mine.store);
    expect(await has(words.person.note)).toBe(false);
    expect(await has(words.staff.colPhone)).toBe(true);
    theirs.unmount();

    drawn(root, mine.store);
    expect(await has(words.person.note)).toBe(true);
  });

  it('a company’s tick made tomorrow appears for whoever never spoke of the field', async () => {
    drawn(root, memory({ [keyOf('p-root')]: '{"phone":false}' }));

    expect(await has(CONTRACT)).toBe(true);
    expect(await has(words.staff.colPhone)).toBe(false);
  });

  it('somebody without the right to personal information is offered none of it, and a word of it the device holds draws nothing', async () => {
    drawn(
      reader,
      memory({
        [keyOf('p-reader')]: '{"birthDate":true,"idCard":true,"note":true}',
      }),
    );

    // the note, which the person’s page shows them, is drawn; the personal items are not
    expect(await has(words.person.note)).toBe(true);
    expect(await has(words.fields.birthDate)).toBe(false);
    expect(await has(words.fields.idCard)).toBe(false);
    await user.click(choose());
    await screen.findByRole('dialog');
    expect(screen.queryByRole('group', { name: words.fields.personalCard })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: words.fields.birthDate })).toBeNull();
    expect(screen.getByRole('checkbox', { name: words.person.note })).toBeTruthy();
    // a right that comes back brings the kept word back into effect
    expect(screen.queryByText(shownDay('1988-06-09', 'vi'))).toBeNull();
  });

  it('a link whose filter stands on a field the person does not show draws that column while the filter is set, and unticking it takes the filter with it', async () => {
    drawn(root, memory(), staffAt({ values: { plate: ['51C-123.45'] } }));

    expect(await has(PLATE)).toBe(true);
    expect(screen.getAllByText('51C-123.45').length).toBeGreaterThan(0);
    expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull();

    await user.click(choose());
    await user.click(await screen.findByRole('checkbox', { name: PLATE }));
    expect(await screen.findByText('Nguyễn Thị Lan')).toBeTruthy();
    expect(await has(PLATE)).toBe(false);
  });

  it('a filter on a field the person has unticked is dropped with its column, and one on a column they keep stays', async () => {
    drawn(root, memory(), staffAt({ values: { contract: ['permanent'] } }));
    await headings();
    expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull();

    await user.click(choose());
    await tick(CONTRACT);
    expect(await screen.findByText('Nguyễn Thị Lan')).toBeTruthy();
    expect(await has(CONTRACT)).toBe(false);
  });

  it('the department’s sort holds its column, and unticking the column takes the sort with it', async () => {
    drawn(root, memory(), staffAt({ sort: { by: 'unit', down: false } }));
    expect(await has(words.staff.colDepartmentPosition)).toBe(true);

    await user.click(choose());
    await tick(words.staff.colDepartmentPosition);
    expect(await has(words.staff.colDepartmentPosition)).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: words.staff.colDepartmentPosition }));
    expect(await has(words.staff.colDepartmentPosition)).toBe(true);
    const heading = screen
      .getAllByRole('columnheader')
      .find((head) => head.textContent?.startsWith(words.staff.colDepartmentPosition))!;
    // the sort was taken with the column: its button offers the first order again
    expect(
      within(heading).getByRole('button', {
        name: words.column.sortBy.replace('{{column}}', words.staff.colDepartmentPosition),
      }),
    ).toBeTruthy();
  });

  it('unticking the department leaves any other sort, and a column with no filter has none to take', async () => {
    drawn(root, memory(), staffAt({ sort: { by: 'name', down: true } }));
    await headings();

    await user.click(choose());
    await tick(words.staff.colDepartmentPosition);
    expect(await has(words.staff.colDepartmentPosition)).toBe(false);
    await tick(words.staff.colPhone);
    expect(await has(words.staff.colPhone)).toBe(false);
    const person = screen
      .getAllByRole('columnheader')
      .find((head) => head.textContent?.startsWith(words.staff.colPerson))!;
    expect(
      within(person).getByRole('button', {
        name: words.column.sortByDown.replace('{{column}}', words.staff.colPerson),
      }),
    ).toBeTruthy();
  });

  it('the search reads what the table shows: a note ticked is found by its words, and unticked it is not', async () => {
    drawn(root, memory(), `/staff?${new URLSearchParams({ f: '' })}`);
    await headings();
    const search = screen.getByRole('textbox', { name: words.staff.search });

    await user.type(search, 'xe tải nhỏ{Enter}');
    await waitFor(() => expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull());
    expect(screen.queryByText('Võ Thanh Tùng')).toBeNull();

    await user.click(choose());
    await tick(words.person.note);
    expect(await screen.findByText('Võ Thanh Tùng')).toBeTruthy();
  });

  it('a tablet and a phone draw no button and the rows of today, and the choice kept does nothing there', async () => {
    const store = memory({
      [keyOf('p-root')]: '{"phone":false,"note":true}',
    });
    atWidth('rows');
    const tablet = drawn(root, store);
    expect((await screen.findAllByTestId('record')).length).toBeGreaterThan(3);
    expect(screen.queryByRole('button', { name: words.column.pickName })).toBeNull();
    expect(screen.queryByRole('columnheader')).toBeNull();
    tablet.unmount();

    atWidth('phone');
    drawn(root, store);
    expect(await screen.findByText('Nguyễn Thị Lan')).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.column.pickName })).toBeNull();
    expect(screen.queryByRole('columnheader')).toBeNull();
  });
});
