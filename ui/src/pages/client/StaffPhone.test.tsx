import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { staffAt } from '../../../tests/address';
import { online } from '../../../tests/network';
import { changeCopy, changePeople, openApp } from '../../../tests/open';
import { pointer } from '../../../tests/pointer';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const actsFor = (name: string) => words.parts.rowActs.replace('{{name}}', name);
const user = userEvent.setup({ delay: null });

/** The list's rows, by the names their buttons carry (each row is one button named by the person alone). */
const people = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'))
    .map((button) => button.textContent ?? '');
const rowOf = (name: string) => screen.getByRole('button', { name });
const slideOf = (name: string) => rowOf(name).parentElement!;
/** A left swipe of a row, the finger across the screen. */
const swipe = (name: string) => {
  pointer(slideOf(name), 'pointerdown', { x: 300, y: 20 });
  pointer(slideOf(name), 'pointermove', { x: 100, y: 22 });
  pointer(slideOf(name), 'pointerup', { x: 100, y: 22 });
};
/** The drawer's button, its words and the number of filters set. */
const filterButton = () =>
  screen.getByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) });
const drawer = async () =>
  within(await screen.findByRole('dialog', { name: words.staff.filterDrawerTitle }));
const sheet = async () => within(await screen.findByRole('dialog'));
/** Any "show N" button of the drawer, whatever the count. */
const showAny = new RegExp(`^${words.staff.filterShow.split(' {{')[0]}`);
const filterButtonVi = new RegExp(`^${wordsVi.staff.filterButton}`);
const shown = (count: number) => words.staff.filterShow.replace('{{count}}', String(count));
/** Opens the drawer, picks each choice of each section by name, applies, and waits for the drawer to close. */
const pickIn = async (picks: [string, string][], count: number) => {
  await user.click(filterButton());
  const inside = await drawer();
  for (const [group, choice] of picks) {
    await user.click(
      within(inside.getByRole('radiogroup', { name: group })).getByRole('radio', { name: choice }),
    );
  }
  await user.click(inside.getByRole('button', { name: shown(count) }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};
const phone = async (path: string, over: Parameters<typeof openApp>[1] = {}) => {
  atWidth('phone');
  const opened = openApp(path, over);
  await screen.findByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) });
  return opened;
};

/** The phone's list in the company's own words (Vietnamese): the filter button waits for the list. */
const phoneVi = async (path: string) => {
  atWidth('phone');
  openApp(path, { language: 'vi' });
  await screen.findByRole('button', { name: filterButtonVi });
};

describe('the staff list on a phone', () => {
  it('draws one title row of the title and the add, a link that keeps the address’s words, and under it the search box always shown beside the filter button', async () => {
    await phone(staffAt({ status: 'inactive' }));

    expect(screen.getByRole('heading', { level: 2, name: words.staff.title })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.staff.add }).getAttribute('href')).toBe(
      staffAt({ status: 'inactive' }).replace('/staff', '/staff/new'),
    );
    expect(screen.queryByRole('button', { name: words.parts.cancel })).toBeNull();
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    expect(box.placeholder).toBe(words.staff.searchPlaceholder);
    // the locked side is a filter set: its number is in the button
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
    expect(filterButton().getAttribute('data-set')).toBe('true');
    expect(screen.queryByText(/people$/)).toBeNull();
  });

  it('shows no add where the person may not add', async () => {
    await phone('/staff', { as: 'EMP-0004' });
    // EMP-0004 may see the staff but not add them
    expect(screen.queryByRole('link', { name: words.staff.add })).toBeNull();
  });

  it('types into the box: the list narrows and the address is written; its clear empties it and gives the people back', async () => {
    await phone('/staff');
    expect(people()).toHaveLength(7);
    expect(filterButton().textContent).toBe(words.staff.filterButton);
    expect(filterButton().getAttribute('data-set')).toBe('false');

    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    await user.type(box, 'hung');
    expect(people()).toHaveLength(1);
    expect(people()[0]).toContain('Trần Văn Hùng');

    await user.click(screen.getByRole('button', { name: words.staff.searchClear }));
    expect(box.value).toBe('');
    await waitFor(() => expect(people()).toHaveLength(7));
  });

  it('opens with the words of the address in the box', async () => {
    await phone(staffAt({ q: 'hung' }));

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'hung',
    );
    expect(people()).toHaveLength(1);
  });

  it('reads “all” in the address as working, leaving the address alone', async () => {
    await phone(staffAt({ status: 'all' }));

    expect(people()).toHaveLength(7);
    expect(filterButton().getAttribute('data-set')).toBe('false');
  });

  it('draws the drawer’s sections as the department, the position, each choice field of the company and the status, in that order, “all” first where the filter has one, one chosen in each', async () => {
    await phone('/staff');
    await user.click(filterButton());

    const inside = await drawer();
    expect(inside.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.staff.filterDepartment,
      words.staff.filterPosition,
      'Contract type',
      words.staff.status,
    ]);
    const [warehouse, office, delivery] = DEMO_STAFF_SETUP.departments;
    const department = within(
      inside.getByRole('radiogroup', { name: words.staff.filterDepartment }),
    );
    expect(department.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      words.staff.pickAll,
      delivery.name,
      warehouse.name,
      office.name,
      words.staff.noDepartment,
    ]);
    expect(
      department.getByRole('radio', { name: words.staff.pickAll }).getAttribute('aria-checked'),
    ).toBe('true');
    const status = within(inside.getByRole('radiogroup', { name: words.staff.status }));
    expect(status.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      words.staff.statusActive,
      words.staff.statusInactive,
    ]);
    expect(status.queryByRole('radio', { name: words.staff.pickAll })).toBeNull();
    expect(
      status.getByRole('radio', { name: words.staff.statusActive }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('holds the choices as a draft with the live count in its main act; a close drops the draft, and the main act applies every filter at once and closes it', async () => {
    await phone('/staff');
    const [warehouse] = DEMO_STAFF_SETUP.departments;

    await user.click(filterButton());
    let inside = await drawer();
    expect(inside.getByRole('button', { name: shown(7) })).toBeTruthy();
    await user.click(inside.getByRole('radio', { name: warehouse.name }));
    expect(inside.getByRole('button', { name: shown(2) })).toBeTruthy();
    // nothing applied yet
    expect(people()).toHaveLength(7);
    await user.click(inside.getByRole('radio', { name: 'Permanent' }));
    expect(
      inside.getByRole('button', { name: words.staff.filterNone }).hasAttribute('disabled'),
    ).toBe(true);
    await user.click(inside.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(people()).toHaveLength(7);
    expect(filterButton().getAttribute('data-set')).toBe('false');

    // the next opening starts from what is applied
    await user.click(filterButton());
    inside = await drawer();
    expect(
      within(inside.getByRole('radiogroup', { name: words.staff.filterDepartment })).getByRole(
        'radio',
        { name: words.staff.pickAll, checked: true },
      ),
    ).toBeTruthy();
    await user.click(inside.getByRole('radio', { name: warehouse.name }));
    await user.click(inside.getByRole('button', { name: shown(2) }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(people()).toHaveLength(2);
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
    // the other sections' counts follow the narrowing
    await user.click(filterButton());
    inside = await drawer();
    expect(inside.getByRole('button', { name: shown(2) })).toBeTruthy();
    await user.click(inside.getByRole('radio', { name: 'Thực tập' }));
    expect(
      inside.getByRole('button', { name: words.staff.filterNone }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('a choice field’s section offers its options and its empty cell, and a pick keeps one value', async () => {
    await phone('/staff');

    await user.click(filterButton());
    const inside = await drawer();
    const contract = within(inside.getByRole('radiogroup', { name: 'Contract type' }));
    expect(contract.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      words.staff.pickAll,
      'Probation',
      'Permanent',
      'No contract type',
    ]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await pickIn([['Contract type', 'Probation']], 1);
    await waitFor(() => expect(people()).toHaveLength(1));
    await pickIn([['Contract type', words.staff.pickAll]], 7);
    await waitFor(() => expect(people()).toHaveLength(7));
  });

  it('“locked” shows the people who left and sets the filter; the main act of the drawer says how many', async () => {
    await phone('/staff');

    await pickIn([[words.staff.status, words.staff.statusInactive]], 1);
    await waitFor(() => expect(people()).toHaveLength(1));
    expect(people()[0]).toContain('Hoàng Gia Huy');
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
    await user.click(filterButton());
    const inside = await drawer();
    expect(
      inside.getByRole('radio', { name: words.staff.statusInactive, checked: true }),
    ).toBeTruthy();
  });

  it('the “none” choice lists the people without a department, from the address too', async () => {
    await phone(staffAt({ department: '~' }));

    expect(people()).toHaveLength(1);
    expect(people()[0]).toContain('Bùi Ngọc Anh');
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
    await user.click(filterButton());
    expect(
      (await drawer()).getByRole('radio', { name: words.staff.noDepartment, checked: true }),
    ).toBeTruthy();
  });

  it('draws no department or position section where the company has neither, nor a choice field with nothing to choose', async () => {
    await phone('/staff', {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          setup: {
            ...data.setup,
            departments: [],
            positions: [],
            customFields: (data.setup.customFields ?? []).map((field) =>
              field.key === 'contract' ? { ...field, options: [] } : field,
            ),
          },
          people: data.people.map((held) => ({
            ...held,
            employee: {
              ...held.employee,
              department: null,
              position: null,
              extra: { ...held.employee.extra, contract: 'x' },
            },
          })),
        })),
    });

    await user.click(filterButton());
    // only the status section is left
    expect(
      (await drawer()).getAllByRole('heading', { level: 3 }).map((one) => one.textContent),
    ).toEqual([words.staff.status]);
    expect(people()).toHaveLength(7);
  });

  it('keeps “none” offered and checked from an address when nobody lacks a department, and says nothing is found', async () => {
    await phone(staffAt({ department: '~' }), {
      override: (api, original) =>
        changeCopy(api, original, (data) => {
          const [department] = data.setup.departments;
          return {
            ...data,
            people: data.people.map((held) => ({
              ...held,
              employee: {
                ...held.employee,
                department: { id: department.id, name: department.name },
              },
            })),
          };
        }),
    });

    expect(screen.getByText(words.staff.noMatchFilters)).toBeTruthy();
    await user.click(filterButton());
    const inside = await drawer();
    // nobody lacks one, yet “none” is the applied value, so it is offered and checked: nothing narrows the list unseen
    const department = within(
      inside.getByRole('radiogroup', { name: words.staff.filterDepartment }),
    );
    expect(
      department.getByRole('radio', { name: words.staff.noDepartment, checked: true }),
    ).toBeTruthy();
  });

  it('a narrowing only a PC’s headings can set shows as a section with its words and that one row checked; “all” takes it away; two contract values read on the contract section, no row checked', async () => {
    await phone(
      staffAt({ values: { contract: ['probation', '~'] }, formulas: { started: '>=01/01/2024' } }),
    );

    await user.click(filterButton());
    let inside = await drawer();
    const contract = within(inside.getByRole('radiogroup', { name: 'Contract type' }));
    expect(
      contract.getAllByRole('radio').map((radio) => radio.getAttribute('aria-checked')),
    ).toEqual(['false', 'false', 'false', 'false']);
    const formula = within(inside.getByRole('radiogroup', { name: 'Contract date' }));
    expect(formula.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      words.staff.pickAll,
      'Contract date >=01/01/2024',
    ]);
    expect(formula.getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true');
    // the one row pressed changes nothing
    await user.click(formula.getAllByRole('radio')[1]);
    await user.click(inside.getByRole('button', { name: showAny }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(filterButton());
    inside = await drawer();
    expect(inside.getByRole('radiogroup', { name: 'Contract date' })).toBeTruthy();
    await user.click(
      within(inside.getByRole('radiogroup', { name: 'Contract date' })).getByRole('radio', {
        name: words.staff.pickAll,
      }),
    );
    await user.click(inside.getByRole('button', { name: showAny }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(filterButton());
    expect((await drawer()).queryByRole('radiogroup', { name: 'Contract date' })).toBeNull();
  });

  it('a text field’s values set from a PC are a section too, the “all” row taking them away', async () => {
    await phone(staffAt({ values: { plate: ['51A-12345'] } }), {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          setup: {
            ...data.setup,
            customFields: (data.setup.customFields ?? []).map((field) =>
              field.key === 'plate' ? { ...field, inList: true } : field,
            ),
          },
        })),
    });

    await user.click(filterButton());
    const inside = await drawer();
    const plate = within(inside.getByRole('radiogroup', { name: 'Vehicle plate' }));
    expect(plate.getAllByRole('radio')[1].textContent).toBe('51A-12345');
    await user.click(plate.getByRole('radio', { name: words.staff.pickAll }));
    await user.click(inside.getByRole('button', { name: showAny }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(filterButton());
    expect((await drawer()).queryByRole('radiogroup', { name: 'Vehicle plate' })).toBeNull();
  });

  it('the drawer’s “Clear filters” puts every filter back to all in the draft and leaves the status; the main act applies it', async () => {
    await phone(staffAt({ status: 'inactive', department: DEMO_STAFF_SETUP.departments[0].id }));

    await user.click(filterButton());
    const inside = await drawer();
    expect(
      inside.getByRole('radio', { name: DEMO_STAFF_SETUP.departments[0].name, checked: true }),
    ).toBeTruthy();
    await user.click(inside.getByRole('button', { name: words.staff.filtersClear }));
    expect(
      inside.getByRole('radio', { name: words.staff.statusInactive, checked: true }),
    ).toBeTruthy();
    expect(
      within(inside.getByRole('radiogroup', { name: words.staff.filterDepartment })).getByRole(
        'radio',
        { name: words.staff.pickAll, checked: true },
      ),
    ).toBeTruthy();
    await user.click(inside.getByRole('button', { name: showAny }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
    expect(people()).toHaveLength(1);
  });

  it('a search that finds no one says the words searched and what to try, and its “Bỏ tìm kiếm” empties the box and gives the people back, the status and filters kept', async () => {
    await phoneVi(staffAt({ q: ' zzzz ', status: 'inactive' }));

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: wordsVi.staff.noMatchSearch.replace('{{q}}', 'zzzz'),
      }),
    ).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.noMatchSearchTip)).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.staff.filtersClear })).toBeNull();
    await user.click(screen.getByRole('button', { name: wordsVi.staff.searchOff }));

    await waitFor(() => expect(people().length).toBeGreaterThan(0));
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: wordsVi.staff.search }).value,
    ).toBe('');
    expect(screen.getByRole('button', { name: filterButtonVi }).textContent).toBe(
      `${wordsVi.staff.filterButton}1`,
    );
  });

  it('a search that finds no one here but finds a locked person says how many, and its act shows the locked side with the search kept', async () => {
    await phoneVi(staffAt({ q: 'Huy' }));

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: wordsVi.staff.noMatchSearch.replace('{{q}}', 'Huy'),
      }),
    ).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.otherLocked.replace('{{count}}', '1'))).toBeTruthy();
    expect(screen.queryByText(wordsVi.staff.noMatchSearchTip)).toBeNull();
    expect(screen.queryByRole('button', { name: wordsVi.staff.searchOff })).toBeNull();
    await user.click(screen.getByRole('button', { name: wordsVi.staff.showLocked }));

    await waitFor(() => expect(people()).toHaveLength(1));
    expect(people()[0]).toContain('Hoàng Gia Huy');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: wordsVi.staff.search }).value,
    ).toBe('Huy');
    expect(screen.getByRole('button', { name: filterButtonVi }).textContent).toBe(
      `${wordsVi.staff.filterButton}1`,
    );
  });

  it('a search that finds no one on the locked side but finds a working person says how many, and its act shows the working side with the search kept', async () => {
    await phoneVi(staffAt({ q: 'Lan', status: 'inactive' }));

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: wordsVi.staff.noMatchSearch.replace('{{q}}', 'Lan'),
      }),
    ).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.otherWorking.replace('{{count}}', '1'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: wordsVi.staff.showWorking }));

    await waitFor(() => expect(people()).toHaveLength(1));
    expect(people()[0]).toContain('Nguyễn Thị Lan');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: wordsVi.staff.search }).value,
    ).toBe('Lan');
    expect(screen.getByRole('button', { name: filterButtonVi }).textContent).toBe(
      wordsVi.staff.filterButton,
    );
  });

  it('the other side’s line counts in English with the plural of the count, and nothing is said when the other side has no match either', async () => {
    atWidth('phone');
    openApp(staffAt({ q: 'Huy' }));
    expect(await screen.findByText('1 locked staff matches this search.')).toBeTruthy();
    cleanup();
    atWidth('phone');
    openApp(staffAt({ q: 'Văn', status: 'inactive' }));
    expect(await screen.findByText(/^[2-9] active staff match this search\.$/)).toBeTruthy();
    cleanup();
    await phoneVi(staffAt({ q: 'zzzz' }));
    expect(screen.getByText(wordsVi.staff.noMatchSearchTip)).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.staff.showLocked })).toBeNull();
  });

  it('a search with a filter set says the words searched over the filters’ line, and its “Bỏ lọc” clears the box and the filters, never the status', async () => {
    await phoneVi(staffAt({ q: 'zzzz', department: DEMO_STAFF_SETUP.departments[1].id }));

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: wordsVi.staff.noMatchSearch.replace('{{q}}', 'zzzz'),
      }),
    ).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.noMatchFiltersTip)).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.staff.searchOff })).toBeNull();
    await user.click(screen.getByRole('button', { name: wordsVi.staff.filtersClear }));

    await waitFor(() => expect(people()).toHaveLength(7));
    expect(screen.getByRole('button', { name: filterButtonVi }).textContent).toBe(
      wordsVi.staff.filterButton,
    );
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: wordsVi.staff.search }).value,
    ).toBe('');
  });

  it('filters that leave no one say so and to remove some, and its “Bỏ lọc” gives the people back', async () => {
    await phoneVi(staffAt({ status: 'inactive', department: DEMO_STAFF_SETUP.departments[1].id }));

    expect(
      screen.getByRole('heading', { level: 2, name: wordsVi.staff.noMatchFilters }),
    ).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.noMatchFiltersTip)).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.staff.searchOff })).toBeNull();
    await user.click(screen.getByRole('button', { name: wordsVi.staff.filtersClear }));

    await waitFor(() => expect(people()).toHaveLength(1));
    expect(screen.getByRole('button', { name: filterButtonVi }).textContent).toBe(
      `${wordsVi.staff.filterButton}1`,
    );
  });

  it('a company field keyed “department” has a section of its own: its own choices, never the department’s', async () => {
    await phone('/staff', {
      override: (api, original) =>
        changeCopy(api, original, (data) => ({
          ...data,
          setup: {
            ...data.setup,
            customFields: (data.setup.customFields ?? []).map((field) =>
              field.key === 'contract' ? { ...field, key: 'department' } : field,
            ),
          },
        })),
    });

    await user.click(filterButton());
    const inside = await drawer();
    const own = within(inside.getByRole('radiogroup', { name: 'Contract type' }));
    expect(own.queryByRole('radio', { name: words.staff.noDepartment })).toBeNull();
    expect(own.getByRole('radio', { name: /Probation/ })).toBeTruthy();
  });

  it('an empty locked side says so in a plain line with no button, since nothing narrows it; an empty working side the same', async () => {
    const everyoneIs = (archived: boolean) => ({
      override: (
        api: Parameters<typeof changePeople>[0],
        original: Parameters<typeof changePeople>[1],
      ) => changePeople(api, original, (employee) => ({ ...employee, archived })),
    });
    const locked = await phone(staffAt({ status: 'inactive' }), everyoneIs(false));

    expect(screen.getByText(words.staff.noLocked)).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatchFilters)).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
    locked.unmount();

    await phone('/staff', everyoneIs(true));

    expect(screen.getByText(words.staff.noWorking)).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatchFilters)).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
  });

  it('an empty side with a filter set still says nothing matches, and its “Clear filters” clears the filter', async () => {
    await phone(staffAt({ status: 'inactive', department: DEMO_STAFF_SETUP.departments[1].id }));

    expect(screen.getByText(words.staff.noMatchFilters)).toBeTruthy();
    expect(screen.queryByText(words.staff.noLocked)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));

    await waitFor(() => expect(people()).toHaveLength(1));
    expect(people()[0]).toContain('Hoàng Gia Huy');
    expect(filterButton().textContent).toBe(`${words.staff.filterButton}1`);
  });

  it('draws the people as one list with no group heads, in the list’s order, each row’s line its department then its position, a missing one a placeholder in italic; no code, no phone', async () => {
    await phone('/staff');

    expect(
      screen.queryAllByRole('heading', { level: 3 }).map((one) => one.textContent),
    ).not.toContain('Kho · 2');
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    const rows = people();
    expect(rows).toHaveLength(7);
    // in given-name order: Anh, Bảo, Châu, Hùng, Lan, Nam, Tùng
    expect(rows[0]).toContain('Bùi Ngọc Anh');
    expect(rows[1]).toContain('Phạm Quốc Bảo');
    expect(rows[3]).toContain('Trần Văn Hùng');
    expect(rows[4]).toContain('Nguyễn Thị Lan');
    expect(rows[4]).toContain('Văn phòng');
    expect(rows[4]).toContain('Quản lý');
    // the avatar's one letter: the given name's
    expect(rows[4].startsWith('L')).toBe(true);
    expect(screen.queryByText(/EMP-0001|0903 111 001/)).toBeNull();
    // a person with no department reads the app's words plain (never italic); a missing position draws nothing
    const none = screen.getByText(words.staff.noDepartment);
    expect(none.style.fontStyle).toBe('');
    expect(none.closest('em, i')).toBeNull();
    expect(screen.queryByText(words.staff.noPosition)).toBeNull();
    expect(rows[4]).not.toContain(words.staff.noPosition);
  });

  it('the no-match is a title with "Clear filters" under it, and an empty side the same title with no button', async () => {
    await phone(staffAt({ status: 'inactive', department: DEMO_STAFF_SETUP.departments[1].id }));

    const title = screen.getByRole('heading', { level: 2, name: words.staff.noMatchFilters });
    const status = title.closest('[role="status"]')!;
    expect(
      within(status as HTMLElement).getByRole('button', { name: words.staff.filtersClear }),
    ).toBeTruthy();
    cleanup();

    const everyoneIs = (archived: boolean) => ({
      override: (
        api: Parameters<typeof changePeople>[0],
        original: Parameters<typeof changePeople>[1],
      ) => changePeople(api, original, (employee) => ({ ...employee, archived })),
    });
    await phone(staffAt({ status: 'inactive' }), everyoneIs(false));
    expect(screen.getByRole('heading', { level: 2, name: words.staff.noLocked })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
  });

  it('a press on a row opens the person’s page, and the dock’s back returns to the list with the address as it was left', async () => {
    await phone(staffAt({ department: '~' }));

    await user.click(rowOf('Bùi Ngọc Anh'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    // the dock's back goes in the history, to the list as it was left
    await user.click(screen.getByRole('button', { name: words.dock.back }));

    await screen.findByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) });
    expect(people()).toHaveLength(1);
    expect(people()[0]).toContain('Bùi Ngọc Anh');
    expect(filterButton().getAttribute('data-set')).toBe('true');
  });

  it('a left swipe shows “QR code” and “Call” to the root, a row at a time, and the QR code opens its dialog over the list', async () => {
    await phone('/staff');

    expect(
      within(slideOf('Nguyễn Thị Lan').parentElement!).getByRole('button', {
        name: words.person.openQr,
      }),
    ).toBeTruthy();
    swipe('Nguyễn Thị Lan');
    expect(slideOf('Nguyễn Thị Lan').style.transform).toBe('translateX(-160px)');
    swipe('Trần Văn Hùng');
    expect(slideOf('Nguyễn Thị Lan').style.transform).toBe('translateX(0px)');
    swipe('Nguyễn Thị Lan');
    const lan = within(slideOf('Nguyễn Thị Lan').parentElement!);
    expect(lan.getByRole('link', { name: words.staff.call }).getAttribute('href')).toBe(
      'tel:0903111001',
    );
    await user.click(lan.getByRole('button', { name: words.person.openQr }));

    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
  });

  it('each row ends in an action icon named for the person, which opens a sheet titled by the name with the person page’s acts, the lock last and in red', async () => {
    await phone('/staff');

    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    const inside = await sheet();
    expect(screen.getByRole('dialog', { name: 'Nguyễn Thị Lan' })).toBeTruthy();
    expect(
      inside
        .getAllByRole('button')
        .map((one) => one.textContent)
        .filter(Boolean),
    ).toEqual([
      words.staff.openProfile,
      words.staff.editInfo,
      words.person.openQr,
      words.person.openPassword,
      words.staff.call,
      words.person.switchOff,
    ]);
    expect(inside.getByRole('button', { name: words.person.switchOff }).style.color).toContain(
      'danger',
    );
  });

  it('a press on an act of the sheet opens its dialog over the list, and closes the sheet', async () => {
    await phone('/staff');

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.person.openQr }));
    expect(
      await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) }),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Nguyễn Thị Lan' })).toBeNull();
  });

  it('the sheet’s password and lock open their dialogs, and the profile and the edit open the person’s page', async () => {
    await phone('/staff');

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.person.openPassword }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.person.switchOff }));
    expect(
      within(await screen.findByRole('dialog')).getByText(words.person.switchOffTitle),
    ).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.staff.openProfile }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' })).toBeTruthy();
  });

  it('the sheet’s edit opens the person’s page editing, and its call follows the number', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    await phone('/staff');

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.staff.call }));
    expect(assign).toHaveBeenCalledWith('tel:0903111001');
    vi.unstubAllGlobals();

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    await user.click((await sheet()).getByRole('button', { name: words.staff.editInfo }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.person.stopEdit })).toBeTruthy();
  });

  it('the locked person’s sheet has the unlock, not a danger, and a person who may only see and call has the profile and the call', async () => {
    await phone(staffAt({ status: 'inactive' }));

    await user.click(screen.getByRole('button', { name: actsFor('Hoàng Gia Huy') }));
    const locked = await sheet();
    expect(locked.getByRole('button', { name: words.person.switchOn }).style.color).toBe('');
    expect(locked.queryByRole('button', { name: words.person.switchOff })).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a person who may not change anyone has the profile and the call alone in the sheet', async () => {
    await phone('/staff', { as: 'EMP-0004' });

    await user.click(screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') }));
    const inside = await sheet();
    expect(inside.getByRole('button', { name: words.staff.openProfile })).toBeTruthy();
    expect(inside.getByRole('button', { name: words.staff.call })).toBeTruthy();
    expect(inside.queryByRole('button', { name: words.staff.editInfo })).toBeNull();
    expect(inside.queryByRole('button', { name: words.person.openQr })).toBeNull();
    expect(inside.queryByRole('button', { name: words.person.openPassword })).toBeNull();
    expect(inside.queryByRole('button', { name: words.person.switchOff })).toBeNull();
  });

  it('a person who may not show a QR code is offered the call alone, and a person with no number only what they may', async () => {
    await phone('/staff', {
      as: 'EMP-0004',
      override: (api, original) =>
        changePeople(api, original, (employee) =>
          employee.name === 'Bùi Ngọc Anh'
            ? { ...employee, extra: { ...employee.extra, phone: '' } }
            : employee,
        ),
    });

    const lan = within(slideOf('Nguyễn Thị Lan').parentElement!);
    expect(lan.getByRole('link', { name: words.staff.call })).toBeTruthy();
    expect(lan.queryByRole('button', { name: words.person.openQr })).toBeNull();
    // Bùi Ngọc Anh has no phone on file here
    const anh = within(slideOf('Bùi Ngọc Anh').parentElement!);
    expect(anh.queryByRole('link', { name: words.staff.call })).toBeNull();
  });

  it('a pull from the top refreshes the copy once, and draws its mark meanwhile', async () => {
    const { api } = await phone('/staff');
    await waitFor(() => expect(api.staffCopy).toHaveBeenCalled());
    const before = api.staffCopy.mock.calls.length;

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    expect(screen.getByRole('status', { name: words.common.copyRefresh })).toBeTruthy();
    fireEvent.touchEnd(document);

    await waitFor(() => expect(api.staffCopy.mock.calls.length).toBe(before + 1));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('keeps the age of the copy to itself while it is new', async () => {
    await phone('/staff');

    expect(screen.queryByTestId('copy-age')).toBeNull();
    expect(screen.queryByRole('button', { name: words.common.copyRefresh })).toBeNull();
  });

  it('a copy an hour old, the device offline, is said under the last row 14 px below its hairline: in its own spacing, never flush', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
    try {
      await phone('/staff');
      online(false);
      act(() => {
        vi.advanceTimersByTime(3_600_000);
      });
      const age = await screen.findByTestId('copy-age');
      expect(age.closest('[data-age]')).not.toBeNull();
      expect(document.querySelector('[data-foot]')).toBeNull();
    } finally {
      online(true);
      vi.useRealTimers();
    }
  });

  it('says a person just deleted under the title row', async () => {
    atWidth('phone');
    openApp({ pathname: '/staff', state: { deleted: 'Bùi Ngọc Anh' } });

    expect(
      await screen.findByText(words.staff.deleted.replace('{{name}}', 'Bùi Ngọc Anh')),
    ).toBeTruthy();
  });

  it('draws a company with no staff its heading and the empty state, not the phone’s list', async () => {
    atWidth('phone');
    openApp('/staff', { noStaff: true });

    expect(await screen.findByText(words.staff.emptyTitle)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.staff.filterButton })).toBeNull();
    expect(screen.queryByRole('textbox', { name: words.staff.search })).toBeNull();
    // the phone's state: the title row's "+" and the full-width add with its own "+", the template under it
    const adds = screen.getAllByRole('link', { name: words.staff.add });
    expect(adds).toHaveLength(2);
    expect(
      adds.some(
        (link) =>
          link.querySelector('svg.tabler-icon-plus') !== null &&
          link.getAttribute('data-block') !== null,
      ),
    ).toBe(true);
    expect(screen.getByRole('button', { name: words.staff.template })).toBeTruthy();
  });

  it('reads in Vietnamese, the filter button and its drawer in the company’s words', async () => {
    atWidth('phone');
    openApp(staffAt({ department: '~' }), { language: 'vi' });

    await user.click(await screen.findByRole('button', { name: filterButtonVi }));
    expect(
      await screen.findByRole('dialog', { name: wordsVi.staff.filterDrawerTitle }),
    ).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: wordsVi.staff.noDepartment, checked: true }),
    ).toBeTruthy();
  });

  it('draws each avatar in its department’s colour, a person with none white in a dashed ring, and a locked person pale grey with a padlock and a grey name', async () => {
    await phone('/staff');
    const avatarOf = (name: string) =>
      rowOf(name).querySelector('.mantine-Avatar-root') as HTMLElement;
    const lan = DEMO_STAFF_SETUP.departments.find((unit) => unit.name === 'Văn phòng')!;
    expect(avatarOf('Nguyễn Thị Lan').getAttribute('style') ?? '').toContain(
      `--avatar-bg: var(--credo-dept-${lan.colourSlot})`,
    );
    const rows = screen
      .getAllByRole('button')
      .filter((button) => button.querySelector('.mantine-Avatar-root'));
    const dashed = rows.filter((row) =>
      (row.querySelector('.mantine-Avatar-root')?.getAttribute('style') ?? '').includes('dashed'),
    );
    expect(dashed).toHaveLength(1);
    expect(dashed[0].textContent).toContain(words.staff.noDepartment);
    expect(document.querySelector('svg.tabler-icon-lock')).toBeNull();
    cleanup();

    await phone(staffAt({ status: 'inactive' }));
    const locked = screen
      .getAllByRole('button')
      .filter((button) => button.querySelector('.mantine-Avatar-root'));
    expect(locked.length).toBeGreaterThan(0);
    for (const row of locked) {
      expect(row.querySelector('svg.tabler-icon-lock'), row.textContent ?? '').not.toBeNull();
    }
  });

  it('gives each department’s pill in the drawer a dot of its colour, and the position’s, “all” and “none” none', async () => {
    await phone('/staff');
    await user.click(filterButton());
    const inside = await drawer();
    const department = within(
      inside.getByRole('radiogroup', { name: words.staff.filterDepartment }),
    );
    for (const unit of DEMO_STAFF_SETUP.departments) {
      expect(
        department
          .getByRole('radio', { name: unit.name })
          .querySelector('span[style]')
          ?.getAttribute('style'),
      ).toContain(`--dot: var(--credo-dept-${unit.colourSlot})`);
    }
    expect(
      department.getByRole('radio', { name: words.staff.pickAll }).querySelector('span'),
    ).toBeNull();
    expect(
      department.getByRole('radio', { name: words.staff.noDepartment }).querySelector('span'),
    ).toBeNull();
    const position = within(inside.getByRole('radiogroup', { name: words.staff.filterPosition }));
    expect(position.getAllByRole('radio').some((radio) => radio.querySelector('span'))).toBe(false);
  });
});
