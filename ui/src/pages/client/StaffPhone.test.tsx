import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { changeCopy, changePeople, openApp } from '../../../tests/open';
import { pointer } from '../../../tests/pointer';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

/** The list's rows, by the names their buttons carry (each row is one button named by the person alone). */
const people = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'))
    .map((button) => button.textContent ?? '');
const rowOf = (name: string) => screen.getByRole('button', { name });
const headers = () => screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
const slideOf = (name: string) => rowOf(name).parentElement!;
/** A left swipe of a row, the finger across the screen. */
const swipe = (name: string) => {
  pointer(slideOf(name), 'pointerdown', { x: 300, y: 20 });
  pointer(slideOf(name), 'pointermove', { x: 100, y: 22 });
  pointer(slideOf(name), 'pointerup', { x: 100, y: 22 });
};
const chip = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}(:|$)`) });
const sheet = async () => within(await screen.findByRole('dialog'));
const phone = async (path: string, over: Parameters<typeof openApp>[1] = {}) => {
  atWidth('phone');
  const opened = openApp(path, over);
  await screen.findByRole('group', { name: words.staff.filters });
  return opened;
};

describe('the staff list on a phone', () => {
  it('draws one title row: the title, a search icon and the add as a link that keeps the address’s words; no filter button, no count line', async () => {
    await phone('/staff?status=inactive');

    expect(screen.getByRole('heading', { level: 2, name: words.staff.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.staff.searchOpen })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.staff.add }).getAttribute('href')).toBe(
      '/staff/new?status=inactive',
    );
    expect(screen.queryByRole('button', { name: words.staff.filters })).toBeNull();
    expect(screen.queryByText(/people$/)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows no add where the person may not add', async () => {
    await phone('/staff', { as: 'EMP-0004' });
    // EMP-0004 may see the staff but not add them
    expect(screen.queryByRole('link', { name: words.staff.add })).toBeNull();
  });

  it('opens the search box in the title row’s place, focused; typing narrows the list and writes the address; Cancel empties it and gives the title back', async () => {
    await phone('/staff');
    expect(people()).toHaveLength(7);

    await user.click(screen.getByRole('button', { name: words.staff.searchOpen }));
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    expect(document.activeElement).toBe(box);
    expect(box.placeholder).toBe(words.staff.searchPlaceholder);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    await user.type(box, 'hung');
    expect(people()).toEqual(['TH' + 'Trần Văn HùngNhân viên · “Hùng T.”']);
    expect(
      screen.getByText(words.staff.shownOf.replace('{{shown}}', '1').replace('{{total}}', '7')),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: words.staff.title })).toBeTruthy();
    expect(people()).toHaveLength(7);
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it('opens with the box open where the address holds words', async () => {
    await phone('/staff?q=hung');

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'hung',
    );
    expect(people()).toHaveLength(1);
  });

  it('keeps a box the address opened open while its words are emptied letter by letter, the focus where it was, and leaves it unfocused when it opens', async () => {
    await phone('/staff?q=hu');
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    expect(document.activeElement).not.toBe(box);

    box.focus();
    await user.keyboard('{Backspace}');
    await user.keyboard('{Backspace}');

    const same = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    expect(same).toBe(box);
    expect(same.value).toBe('');
    expect(document.activeElement).toBe(same);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('draws the status as the last chip, reading its name on the working side; its sheet has the two sides with their live counts and no “all”, and “locked” shows the people who left and sets the chip', async () => {
    await phone('/staff');

    expect(screen.queryByRole('radiogroup', { name: words.staff.status })).toBeNull();
    const chips = within(screen.getByRole('group', { name: words.staff.filters })).getAllByRole(
      'button',
    );
    expect(chips[chips.length - 1].textContent).toBe(words.staff.status);
    expect(chips[chips.length - 1].getAttribute('data-set')).toBe('false');
    await user.click(chip(words.staff.status));
    let inside = await sheet();
    expect(inside.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      `${words.staff.statusActive}7`,
      `${words.staff.statusInactive}1`,
    ]);
    expect(inside.queryByRole('radio', { name: words.staff.pickAll })).toBeNull();
    expect(
      inside
        .getByRole<HTMLElement>('radio', { name: words.staff.statusActive })
        .getAttribute('aria-checked'),
    ).toBe('true');
    await user.click(inside.getByRole('radio', { name: words.staff.statusInactive }));
    await waitFor(() => expect(people()).toEqual(['HHHoàng Gia HuyNhân viên']));
    expect(headers()).toEqual(['Kho · 1']);
    const set = chip(words.staff.status);
    expect(set.textContent).toBe(words.staff.statusInactive);
    expect(set.getAttribute('data-set')).toBe('true');
    await user.click(set);
    inside = await sheet();
    expect(
      inside
        .getByRole<HTMLElement>('radio', { name: words.staff.statusInactive })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('reads “all” in the address as working, leaving the address alone', async () => {
    await phone('/staff?status=all');

    expect(people()).toHaveLength(7);
    expect(chip(words.staff.status).getAttribute('data-set')).toBe('false');
  });

  it('draws the department, the position, each choice field of the company and the status as a chip, in that order, each named by the filter', async () => {
    await phone('/staff');

    const chips = within(screen.getByRole('group', { name: words.staff.filters })).getAllByRole(
      'button',
    );
    expect(chips.map((one) => one.textContent)).toEqual([
      words.staff.filterDepartment,
      words.staff.filterPosition,
      'Contract type',
      words.staff.status,
    ]);
    expect(chips.every((one) => one.getAttribute('data-set') === 'false')).toBe(true);
  });

  it('a chip opens its own sheet with “all” first, each choice’s live count and “no department” last; a pick applies at once and closes it, the chip says the choice', async () => {
    await phone('/staff');
    const [warehouse, office, delivery] = DEMO_STAFF_SETUP.departments;

    await user.click(chip(words.staff.filterDepartment));
    let inside = await sheet();
    expect(inside.getByRole('radiogroup', { name: words.staff.filterDepartment })).toBeTruthy();
    expect(inside.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      `${words.staff.pickAll}7`,
      `${delivery.name}2`,
      `${warehouse.name}2`,
      `${office.name}2`,
      `${words.staff.noDepartment}1`,
    ]);
    expect(
      inside
        .getByRole<HTMLElement>('radio', { name: words.staff.pickAll })
        .getAttribute('aria-checked'),
    ).toBe('true');
    await user.click(inside.getByRole('radio', { name: warehouse.name }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chip(words.staff.filterDepartment).textContent).toBe(warehouse.name);
    expect(chip(words.staff.filterDepartment).getAttribute('data-set')).toBe('true');
    expect(headers()).toEqual([`${warehouse.name} · 2`]);
    expect(people()).toHaveLength(2);
    // the other chips' counts follow the narrowing; this chip keeps its own set aside
    await user.click(chip(words.staff.filterPosition));
    inside = await sheet();
    expect(inside.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      `${words.staff.pickAll}2`,
      'Nhân viên1',
      'Quản lý1',
      'Thực tập0',
      `${words.staff.noPosition}0`,
    ]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(chip(words.staff.filterDepartment));
    inside = await sheet();
    expect(inside.getByRole('radio', { name: office.name }).textContent).toContain('2');
  });

  it('a choice field’s sheet offers its options and its empty cell, and a pick keeps one value', async () => {
    await phone('/staff');

    await user.click(chip('Contract type'));
    const inside = await sheet();
    expect(inside.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      `${words.staff.pickAll}7`,
      'Probation1',
      'Permanent1',
      'No contract type5',
    ]);
    await user.click(inside.getByRole('radio', { name: 'Probation' }));
    await waitFor(() => expect(people()).toHaveLength(1));
    expect(chip('Contract type').textContent).toBe('Probation');
    await user.click(chip('Contract type'));
    await user.click((await sheet()).getByRole('radio', { name: words.staff.pickAll }));
    await waitFor(() => expect(people()).toHaveLength(7));
  });

  it('the “none” choice lists the people without a department, from the address too, and a chip of an address that no sheet lists is still drawn set', async () => {
    await phone('/staff?department=~');

    expect(people()).toEqual(['BABùi Ngọc Anh' + words.staff.noPosition]);
    expect(headers()).toEqual([`${words.staff.noDepartment} · 1`]);
    expect(chip(words.staff.filterDepartment).textContent).toBe(words.staff.noDepartment);
  });

  it('draws no department or position chip where the company has neither, nor a choice field with nothing to choose', async () => {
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

    // only the status chip is left
    expect(
      within(screen.getByRole('group', { name: words.staff.filters }))
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual([words.staff.status]);
    expect(headers()).toEqual([`${words.staff.noDepartment} · 7`]);
  });

  it('keeps “none” as the chip’s words from an address when nobody lacks a department, and says nothing is found', async () => {
    await phone('/staff?department=~', {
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

    expect(chip(words.staff.filterDepartment).textContent).toBe(words.staff.noDepartment);
    expect(screen.getByText(words.staff.noMatch)).toBeTruthy();
  });

  it('a narrowing only a PC’s headings can set shows as a set chip with its words, its sheet “all” and that one row checked; “all” takes it away; two contract values read on the contract chip, no row checked', async () => {
    await phone('/staff?f.contract=probation&f.contract=~&c.started=%3E%3D01%2F01%2F2024');

    expect(chip('Contract type').textContent).toBe('Probation, No contract type');
    await user.click(chip('Contract type'));
    let inside = await sheet();
    expect(inside.getAllByRole('radio').map((radio) => radio.getAttribute('aria-checked'))).toEqual(
      ['false', 'false', 'false', 'false'],
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const formula = chip('Contract date');
    expect(formula.textContent).toBe('Contract date >=01/01/2024');
    await user.click(formula);
    inside = await sheet();
    expect(inside.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      words.staff.pickAll,
      'Contract date >=01/01/2024',
    ]);
    expect(inside.getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true');
    // the one row pressed changes nothing
    await user.click(inside.getAllByRole('radio')[1]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: /^Contract date:/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Contract date:/ }));
    await user.click((await sheet()).getByRole('radio', { name: words.staff.pickAll }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Contract date:/ })).toBeNull(),
    );
  });

  it('a text field’s values set from a PC are a set chip too, the “all” row taking them away', async () => {
    await phone('/staff?f.plate=51A-12345', {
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

    const plate = screen.getByRole('button', { name: /^Vehicle plate:/ });
    expect(plate.textContent).toBe('51A-12345');
    await user.click(plate);
    await user.click((await sheet()).getByRole('radio', { name: words.staff.pickAll }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Vehicle plate:/ })).toBeNull(),
    );
  });

  it('while anything narrows, the foot says how many of the people in this status show and “Clear filters” clears the chips and the search, never the status', async () => {
    await phone(
      '/staff?status=inactive&department=' + DEMO_STAFF_SETUP.departments[0].id + '&q=huy',
    );

    expect(
      screen.getByText(words.staff.shownOf.replace('{{shown}}', '1').replace('{{total}}', '1')),
    ).toBeTruthy();
    // the clear by the filters comes first; the foot's, which F8 takes away, follows it
    await user.click(screen.getAllByRole('button', { name: words.staff.filtersClear })[0]);

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(chip(words.staff.filterDepartment).getAttribute('data-set')).toBe('false');
    expect(chip(words.staff.status).getAttribute('data-set')).toBe('true');
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it('where nothing is found it says so with the same “Clear filters”, which gives the people back', async () => {
    await phone('/staff?q=zzzz');

    expect(screen.getByText(words.staff.noMatch)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    // the clear by the filters comes first; the foot's, which F8 takes away, follows it
    await user.click(screen.getAllByRole('button', { name: words.staff.filtersClear })[0]);

    await waitFor(() => expect(people()).toHaveLength(7));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('a company field keyed “department” has a chip of its own: it opens its own sheet, never the department’s', async () => {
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

    await user.click(chip('Contract type'));

    const inside = await sheet();
    expect(inside.getByRole('radiogroup', { name: 'Contract type' })).toBeTruthy();
    expect(inside.queryByRole('radio', { name: new RegExp(words.staff.noDepartment) })).toBeNull();
    expect(inside.getByRole('radio', { name: /Probation/ })).toBeTruthy();
  });

  it('an empty locked side says so in a plain line with no button, since nothing narrows it; an empty working side the same', async () => {
    const everyoneIs = (archived: boolean) => ({
      override: (
        api: Parameters<typeof changePeople>[0],
        original: Parameters<typeof changePeople>[1],
      ) => changePeople(api, original, (employee) => ({ ...employee, archived })),
    });
    const locked = await phone('/staff?status=inactive', everyoneIs(false));

    expect(screen.getByText(words.staff.noLocked)).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatch)).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
    locked.unmount();

    await phone('/staff', everyoneIs(true));

    expect(screen.getByText(words.staff.noWorking)).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatch)).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
  });

  it('an empty side with a chip set still says nothing matches, and its “Clear filters” clears the chip', async () => {
    await phone('/staff?status=inactive&department=' + DEMO_STAFF_SETUP.departments[1].id);

    expect(screen.getByText(words.staff.noMatch)).toBeTruthy();
    expect(screen.queryByText(words.staff.noLocked)).toBeNull();
    // the clear by the filters comes first; the foot's, which F8 takes away, follows it
    await user.click(screen.getAllByRole('button', { name: words.staff.filtersClear })[0]);

    await waitFor(() => expect(people()).toEqual(['HHHoàng Gia HuyNhân viên']));
    expect(chip(words.staff.filterDepartment).getAttribute('data-set')).toBe('false');
    expect(chip(words.staff.status).getAttribute('data-set')).toBe('true');
  });

  it('groups the people by department in Vietnamese order, none last, each by name; a row says the position then the short name in quotes, or a placeholder; no code, no department, no phone', async () => {
    await phone('/staff');

    expect(headers()).toEqual([
      'Giao hàng · 2',
      'Kho · 2',
      'Văn phòng · 2',
      `${words.staff.noDepartment} · 1`,
    ]);
    // "Nam", "Tùng" and "Châu" say no more than the given name, so they are not drawn; "Hùng T." says more
    expect(people()).toEqual([
      'ĐN' + 'Đặng Hoài NamThực tập',
      'VT' + 'Võ Thanh TùngNhân viên',
      'LC' + 'Lê Minh ChâuQuản lý',
      'PB' + 'Phạm Quốc BảoNhân viên',
      'NL' + 'Nguyễn Thị LanQuản lý',
      'TH' + 'Trần Văn HùngNhân viên · “Hùng T.”',
      'BA' + 'Bùi Ngọc Anh' + words.staff.noPosition,
    ]);
    expect(screen.queryByText(/EMP-0001|0903 111 001/)).toBeNull();
    // a person with no position and no short name reads a placeholder in italic
    expect(screen.getByText(words.staff.noPosition).style.fontStyle).toBe('italic');
  });

  it('a press on a row opens the person’s page, and the page’s back returns to the list with the address as it was left', async () => {
    await phone('/staff?department=~');

    await user.click(rowOf('Bùi Ngọc Anh'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Bùi Ngọc Anh' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('link', { name: words.staff.back }));

    await screen.findByRole('group', { name: words.staff.filters });
    expect(people()).toEqual(['BABùi Ngọc Anh' + words.staff.noPosition]);
    expect(chip(words.staff.filterDepartment).getAttribute('data-set')).toBe('true');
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
    expect(screen.queryByRole('group', { name: words.staff.filters })).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.searchOpen })).toBeNull();
  });

  it('reads in Vietnamese, the chips and the group headers in the company’s words', async () => {
    atWidth('phone');
    openApp('/staff?department=~', { language: 'vi' });

    expect(await screen.findByRole('button', { name: /^Phòng ban:/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: DICTIONARIES.vi.staff.searchOpen })).toBeTruthy();
    expect(headers()).toEqual([`${DICTIONARIES.vi.staff.noDepartment} · 1`]);
  });
});
