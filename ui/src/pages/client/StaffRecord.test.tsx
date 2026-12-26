import { AN_ID } from '../../../tests/made';
import { personOf } from '../../../tests/staff';
import { CODE_TAKEN, NO_FIELDS } from '@credo/shared';
import { DEMO_PHOTOS, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { type Api, ApiError } from '../../api';
import { createFakeApi } from '../../fake';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  changeCopy,
  changePeople,
  changeSetup,
  editing,
  openApp,
  openFromList,
  person,
  type Spied,
  startEditing,
} from '../../../tests/open';
import { encodeState, readable, staffAt } from '../../../tests/address';
import { choose, optionsOf } from '../../../tests/choose';
import { draw } from '../../../tests/render';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { atWidth } from '../../../tests/width';
import { turns } from '../../../tests/turn';
import { App } from '../../App';
import { sceneParts } from '../../scene';
import { StaffListPage } from './StaffListPage';
import { shrinkToPhoto } from '../../photo';
import { DICTIONARIES } from '../../i18n';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
/** A label that carries a star is found by its word at the start, as the dictionary spells it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
vi.mock('../../photo', () => ({
  shrinkToPhoto: vi.fn(),
  shrinkToProof: vi.fn(),
  openCamera: vi.fn(),
  readPlace: vi.fn(),
}));

/** One user for the file, with no wait on the event loop between the actions it makes: the default
 * `delay: 0` hands control back to the loop after every key and click, which a loaded machine
 * stretches; the events themselves, and what the page does with them, are the same. */
const user = userEvent.setup({ delay: null });
/** The position's select: behind "Thêm" at every width, so the popover is opened first (where it is not already). */
const positionSelect = async () => {
  if (!screen.queryByRole('dialog'))
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.staff.filterMore}( \\(|$)`) }),
    );
  return within(await screen.findByRole('dialog')).getByRole<HTMLInputElement>('combobox', {
    name: words.staff.filterPosition,
  });
};

const PHOTO = Object.values(DEMO_PHOTOS)[0];
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
/** A person's page, read first: the acts of the header are there. */
const readAt = (code: string) => `/staff/${person(code).id}`;
/** A person's page opened already editing, as the router's state says: the details are boxes. */
const at = (code: string) => editing(readAt(code));

/** The pencil's words on a row of the staff page, by the name the row shows. */
const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
/** Settings > Staff once its setup is read: the title shows while it loads, so the loader's going is the wait. */
const staffForm = async () => {
  await screen.findByRole('heading', { level: 2, name: words.settings.group.staff.name });
  await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
};

/** The staff setup page's last field editor: the one a click on "Add a field" just made. */
const lastBox = (name: string) => screen.getAllByRole('combobox', { name }).at(-1) as HTMLElement;

const lastOf = (label: string | RegExp) => screen.getAllByLabelText(label).at(-1) as HTMLElement;

/** The add dialog's fold of the rest, opened by a press, as a person does before typing in it. */
const openMore = () =>
  user.click(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }));

/** Text put into a field in one step: the field is clicked and the text pasted, so the page draws
 * once for the whole text and not once per character. `userEvent.type` costs a draw of the whole
 * editor and a wait on the event loop for each key, which a loaded machine stretches past the
 * test's limit; a case here that is not about keystrokes pastes. */
const enter = async (field: HTMLElement, text: string) => {
  await user.click(field);
  await user.paste(text);
};

describe('the company’s optional fields', () => {
  it(
    'Credo’s operator chooses which optional fields the company keeps on a person, the second phone and the photo here; one the operator turned off is hidden everywhere, and what was stored in it stays',
    SLOW,
    async () => {
      const { api } = openApp(at('EMP-0004'), {
        override: (spied, original) =>
          changeSetup(spied, original, (setup) => ({
            ...setup,
            fields: { ...setup.fields!, personalPhone: false, avatar: false },
          })),
      });
      await screen.findByLabelText(starting(words.person.name));
      expect(screen.queryByLabelText(words.person.personalPhone)).toBeNull();
      expect(screen.queryByRole('button', { name: words.person.photoChange })).toBeNull();
      expect(api.getPhoto).not.toHaveBeenCalled();

      // hidden everywhere: the list's initials, the add form
      await user.click(menu().getByRole('link', { name: words.nav.staff }));
      const lanRow = (await screen.findAllByText('Nguyễn Thị Lan'))
        .at(-1)
        ?.closest('tr') as HTMLElement;
      expect(lanRow.querySelector('.mantine-Avatar-root')).toBeNull();

      // and what was stored stays: a save of the name keeps the second phone
      await openFromList('Phạm Quốc Bảo');
      await startEditing();
      await user.clear(await screen.findByLabelText(starting(words.person.name)));
      await enter(screen.getByLabelText(starting(words.person.name)), 'Bảo');
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await screen.findByText(words.person.saved);
      expect((await personOf(api, person('EMP-0004').id)).employee.extra).toMatchObject({
        personalPhone: '0903 222 004',
      });
      await user.click(menu().getByRole('link', { name: words.nav.staff }));
      await user.click(await screen.findByRole('link', { name: words.staff.add }));
      await screen.findByLabelText(starting(words.addPerson.name));
      expect(screen.queryByLabelText(words.addPerson.personalPhone)).toBeNull();
    },
  );

  it('A company whose operator switched the second phone and the photo on draws them on a person’s page', async () => {
    openApp(at('EMP-0004'));

    expect(await screen.findByDisplayValue('0903222004')).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.person.photoChange })).toBeTruthy();
  });

  it('Someone allowed to add people but not to see the staff list adds one without the fields the setup holds, which they cannot read', async () => {
    const { api } = openApp('/staff/new', {
      override: (spied, original) => {
        // as the BFF answers someone who is not the root: no first password
        spied.addEmployee.mockImplementation(async (request) => {
          const result = await original.addEmployee(request);
          return result.kind === 'added'
            ? { kind: 'added', reply: { ...result.reply, password: null } }
            : result;
        });
        spied.me.mockResolvedValue({
          user: {
            name: 'Hạnh',
            root: false,
            permissions: { 'staff.canCreate': true, 'settings.canEdit': true },
          },
        });
      },
    });
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    expect(screen.queryByLabelText(words.addPerson.personalPhone)).toBeNull();
    expect(screen.queryByLabelText('Contract type')).toBeNull();
    // the fold says no more than its title
    expect(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }).textContent).toBe(
      words.addPerson.more,
    );

    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    await waitFor(() =>
      expect(api.addEmployee).toHaveBeenCalledWith({ id: AN_ID, name: 'Mai Linh', extra: {} }),
    );
    expect(api.getStaffSetup).not.toHaveBeenCalled();
    // the new person's page is not theirs to open: the guard says so
    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
  });

  it('A company that saved no fields keeps none: nothing beyond the phone and the note is asked, and no photo is read', async () => {
    const { api } = openApp(at('EMP-0004'), {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => {
          const { fields: _f, customFields: _c, numbering: _n, ...bare } = setup;
          return bare;
        }),
    });

    await screen.findByLabelText(starting(words.person.name));
    expect(screen.queryByLabelText(words.person.personalPhone)).toBeNull();
    expect(screen.queryByLabelText('Contract type')).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.photoChange })).toBeNull();
    expect(api.getPhoto).not.toHaveBeenCalled();
  });

  it('The staff page keeps the fields and the numbering through a save of the departments, and credo’s switches as they were', async () => {
    const { api } = openApp('/settings/staff');
    await staffForm();
    const row = await screen.findByRole('button', {
      name: words.setup.edit.replace('{{name}}', 'Kho'),
    });
    await user.click(row);
    await user.type(
      within(screen.getByRole('group', { name: edit('Kho') })).getByRole('textbox', {
        name: starting(words.setup.name),
      }),
      '!',
    );

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByText(words.settings.savedMark);
    const saved = (await api.getStaffSetup()).setup;
    expect(saved.fields).toEqual(DEMO_STAFF_SETUP.fields);
    expect(saved.customFields).toEqual(DEMO_STAFF_SETUP.customFields);
    expect(saved.numbering).toEqual(DEMO_STAFF_SETUP.numbering);
  });
});

describe('the company’s own fields', () => {
  it('The second phone is asked when a person is added and when one is changed, and kept as typed', async () => {
    const { api } = openApp('/staff/new');
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await openMore();
    await user.type(screen.getByLabelText(words.addPerson.personalPhone), ' 0909 000 111 ');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await user.click(await screen.findByRole('button', { name: words.addPerson.open }));
    await startEditing();

    const second = await screen.findByLabelText<HTMLInputElement>(words.person.personalPhone);
    expect(second.value).toBe('0909000111');
    await user.clear(second);
    await user.type(second, '0909 000 222');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ extra: { personalPhone: '0909000222' } }),
    );
  });

  it(
    'The root adds the company’s own fields to a person, each with a name in Vietnamese and English, a kind (text, number, date, or a choice from a list) and whether the list shows it; they appear on the form, the person’s page and the list, and a value is checked as its kind says',
    SLOW,
    async () => {
      const { api } = openApp('/settings/staff');
      await staffForm();

      await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
      await enter(lastOf(starting(words.setup.ownKey)), 'shoe');
      await enter(lastOf(starting(words.setup.ownNameVi)), 'Cỡ giày');
      await enter(lastOf(starting(words.setup.ownNameEn)), 'Shoe size');
      await choose(user, lastBox(words.setup.ownKind), words.setup.ownKindNumber);
      await user.click(lastOf(starting(words.setup.ownInList)));
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await screen.findByText(words.settings.savedMark);
      expect((await api.getStaffSetup()).setup.customFields?.at(-1)).toEqual({
        key: 'shoe',
        label: { vi: 'Cỡ giày', en: 'Shoe size' },
        kind: 'number',
        options: [],
        inList: true,
      });

      // on the form: a value that is no number is refused, what was typed kept
      await user.click(menu().getByRole('link', { name: words.nav.staff }));
      await user.click(await screen.findByRole('link', { name: words.staff.add }));
      await enter(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
      await openMore();
      await user.type(screen.getByLabelText('Shoe size'), 'abc');
      await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
      expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
      expect(api.addEmployee).not.toHaveBeenCalled();
      expect(screen.getByLabelText<HTMLInputElement>('Shoe size').value).toBe('abc');

      // a value that fits is kept as a number
      await user.clear(screen.getByLabelText('Shoe size'));
      await user.type(screen.getByLabelText('Shoe size'), '41,5');
      await choose(
        user,
        within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Contract type' }),
        'Permanent',
      );
      await user.type(screen.getByLabelText('Vehicle plate'), '51C-999.99');
      await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
      await user.click(await screen.findByRole('button', { name: words.addPerson.open }));

      // on the person's page and in the list
      expect(await screen.findByText('41.5')).toBeTruthy();
      expect(screen.getByText('Permanent')).toBeTruthy();
      expect(screen.getByText('51C-999.99')).toBeTruthy();
      // a field with no value is left out of the page
      expect(screen.queryByText('Contract date')).toBeNull();
      expect(api.addEmployee).toHaveBeenCalledWith(
        expect.objectContaining({
          extra: { shoe: 41.5, contract: 'permanent', plate: '51C-999.99' },
        }),
      );
      await user.click(
        within(screen.getByRole('main')).getByRole('link', { name: words.staff.title }),
      );
      const row = (await screen.findAllByText('Mai Linh')).at(-1)?.closest('tr') as HTMLElement;
      const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
      expect(headers).toEqual([
        words.staff.colPerson,
        words.staff.colDepartmentPosition,
        words.staff.colPhone,
        'Contract type',
        'Contract date',
        'Shoe size',
        words.staff.colStatus,
        words.staff.colActs,
      ]);
      expect(within(row).getAllByRole('cell').at(-5)?.textContent).toBe('Permanent');
      expect(within(row).getAllByRole('cell').at(-3)?.textContent).toBe('41.5');
    },
  );

  it('The company’s own fields are named and chosen in the language shown, a choice by its options’ names', async () => {
    openApp(at('EMP-0005'), { language: 'vi' });

    const licence = await screen.findByRole<HTMLInputElement>('combobox', {
      name: 'Loại hợp đồng',
    });
    expect(licence.value).toBe('Chính thức');
    expect(await optionsOf(user, licence)).toEqual([
      wordsVi.fields.noneChosen,
      'Thử việc',
      'Chính thức',
    ]);
    expect(screen.getByLabelText<HTMLInputElement>('Ngày ký hợp đồng').value).toBe(
      boxDay('2023-08-21'),
    );
    expect(screen.getByLabelText<HTMLInputElement>('Số người phụ thuộc').value).toBe('2');
  });

  it('A value the company’s own field refuses is said at the field and nothing is saved, whatever the kind', async () => {
    const { api } = openApp(at('EMP-0005'));
    const dependants = await screen.findByLabelText('Dependants');

    await user.clear(dependants);
    await user.type(dependants, 'two');
    fireEvent.change(screen.getByLabelText('Vehicle plate'), {
      target: { value: 'x'.repeat(501) },
    });
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(screen.getByText(words.fields.invalidText)).toBeTruthy();
    expect(api.saveEmployee).not.toHaveBeenCalled();
    // the refusal goes as the value fits
    await user.clear(dependants);
    await user.type(dependants, '3');
    expect(screen.queryByText(words.fields.invalidNumber)).toBeNull();
  });

  it('A form that drops a key it does not show erases it: this one keeps a key it does not know and a field turned off, and an emptied field removes its key', async () => {
    const { api } = openApp(at('EMP-0005'), {
      override: (spied, original) =>
        changePeople(spied, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, legacy: { kept: true }, personalPhone: 'x' },
        })),
    });
    const plate = await screen.findByLabelText('Vehicle plate');
    await user.clear(plate);
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    const extra = api.saveEmployee.mock.calls[0]?.[1].extra;
    expect(extra).toEqual({
      phone: '0903 111 005',
      note: 'Lái xe tải nhỏ.',
      contract: 'permanent',
      started: '2023-08-21',
      dependants: 2,
      legacy: { kept: true },
      personalPhone: 'x',
    });
    // the emptied field's key is gone, not kept with nothing in it
    expect(Object.keys(extra ?? {})).not.toContain('plate');
  });

  it('A company’s own date is typed as day, month and year and kept as the day', async () => {
    const { api } = openApp(at('EMP-0005'));
    const started = await screen.findByLabelText<HTMLInputElement>('Contract date');
    expect(started.value).toBe(boxDay('2023-08-21'));
    typeDay(started, '2024-02-29');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee.mock.calls[0]?.[1].extra).toMatchObject({ started: '2024-02-29' });
  });

  it('A company’s own date that is emptied removes its key', async () => {
    const { api } = openApp(at('EMP-0005'));
    typeDay(await screen.findByLabelText('Contract date'), '');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(Object.keys(api.saveEmployee.mock.calls[0]?.[1].extra ?? {})).not.toContain('started');
  });

  describe('The staff setup editor refuses fields it cannot take', () => {
    const refusedAs = words.setup.ownInvalid;

    /** The setup page, opened once; its Save button is looked up once, since a role query walks
     * the whole page's accessibility tree. */
    const openSetup = async () => {
      const { api } = openApp('/settings/staff');
      await staffForm();
      return {
        api,
        save: () => user.click(screen.getByRole('button', { name: words.settings.save })),
      };
    };

    // text set in one change event: these cases are about what the editor refuses, not keystrokes
    const set = (field: HTMLElement, value: string) =>
      fireEvent.change(field, { target: { value } });

    // the alert is read off the DOM: a role query walks the whole page's accessibility tree, and
    // does it again at every poll
    const alertText = () =>
      waitFor(() => {
        const alert = document.querySelector('[role="alert"]');
        expect(alert).not.toBeNull();
        return alert?.textContent ?? '';
      });

    /** A new field with its key and both names filled in. */
    const addNamedField = async (key: string) => {
      await user.click(screen.getByText(words.setup.ownAdd));
      set(lastOf(starting(words.setup.ownKey)), key);
      set(lastOf(starting(words.setup.ownNameVi)), 'Tên');
      set(lastOf(starting(words.setup.ownNameEn)), 'Name');
    };

    it('A field with no key is refused, and the page says so', async () => {
      const { api, save } = await openSetup();
      // both names are given, so the missing key is the one thing wrong
      await addNamedField('');
      await save();
      expect(await alertText()).toContain(refusedAs);
      expect(api.saveStaffSetup).not.toHaveBeenCalled();
    });

    it('The same key twice is refused, and the page says so', async () => {
      const { api, save } = await openSetup();
      await addNamedField('plate');
      await save();
      expect(await alertText()).toContain(refusedAs);
      expect(api.saveStaffSetup).not.toHaveBeenCalled();
    });

    it('A choice with no options is refused, and saved once it has one', async () => {
      const { api, save } = await openSetup();
      await addNamedField('colour');
      await choose(user, lastBox(words.setup.ownKind), words.setup.ownKindChoice);
      await save();
      expect(await alertText()).toContain(refusedAs);
      await user.click(screen.getAllByText(words.setup.ownOptionAdd).at(-1) as HTMLElement);
      expect(screen.queryByLabelText(/option code/i)).toBeNull();
      set(lastOf(words.setup.ownOptionVi), 'Đỏ');
      set(lastOf(words.setup.ownOptionEn), 'Red');
      expect(api.saveStaffSetup).not.toHaveBeenCalled();
      await save();
      await screen.findByText(words.settings.savedMark);
      expect((await api.getStaffSetup()).setup.customFields?.at(-1)?.options).toEqual([
        { value: 'do', label: { vi: 'Đỏ', en: 'Red' } },
      ]);
    });

    it('An option and a field are removed from the editor', async () => {
      await openSetup();
      await addNamedField('colour');
      await choose(user, lastBox(words.setup.ownKind), words.setup.ownKindChoice);
      await user.click(screen.getAllByText(words.setup.ownOptionAdd).at(-1) as HTMLElement);
      set(lastOf(words.setup.ownOptionVi), 'Đỏ');
      await user.click(screen.getByLabelText(`${words.setup.ownOptionRemove} Đỏ`));
      expect(screen.queryByDisplayValue('Đỏ')).toBeNull();
      await user.click(screen.getByLabelText(`${words.setup.remove} colour`));
      expect(screen.queryByDisplayValue('colour')).toBeNull();
    });
  });

  it('An option is renamed in the language shown, and a company with no field of its own says so', async () => {
    const { api } = openApp('/settings/staff');
    await staffForm();

    await user.click(await screen.findByRole('button', { name: edit('Loại hợp đồng') }));
    await user.clear(screen.getAllByLabelText(words.setup.ownOptionEn)[0]);
    await enter(screen.getAllByLabelText(words.setup.ownOptionEn)[0], 'B2 class');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.settings.savedMark);
    const licence = (await api.getStaffSetup()).setup.customFields?.[0];
    expect(licence?.options.map((option) => option.label.en)).toEqual(['B2 class', 'Permanent']);

    for (const [key, name] of [
      ['contract', 'Loại hợp đồng'],
      ['started', 'Ngày ký hợp đồng'],
      ['plate', 'Biển số xe'],
      ['dependants', 'Số người phụ thuộc'],
    ]) {
      await user.click(screen.getByRole('button', { name: edit(name) }));
      await user.click(screen.getByRole('button', { name: `${words.setup.remove} ${key}` }));
    }
    expect(screen.getAllByText(words.setup.none).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.settings.savedMark);
    expect((await api.getStaffSetup()).setup.customFields).toEqual([]);
  });

  it('A field’s key is a held box with no hint once it is saved, and a box to type in while the field is new', async () => {
    openApp('/settings/staff');
    await staffForm();

    await user.click(await screen.findByRole('button', { name: edit('Loại hợp đồng') }));
    const saved = screen.getByDisplayValue<HTMLInputElement>('contract');
    expect(saved.disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
    expect(lastOf(starting(words.setup.ownKey)).hasAttribute('disabled')).toBe(false);
  });
});

describe('the numbering', () => {
  it('A code left empty is the next number under the company’s prefix and length (`EMP-` and 4 digits until the root sets them), counted past every code ever given, people who left included', async () => {
    const { api } = openApp('/staff/new');
    const code = await screen.findByLabelText<HTMLInputElement>(starting(words.addPerson.code));
    expect(code.required).toBe(false);
    await user.type(screen.getByLabelText(starting(words.addPerson.name)), 'Mai Linh');

    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    expect(
      await screen.findByLabelText<HTMLInputElement>(words.addPerson.signInName),
    ).toMatchObject({
      value: 'EMP-0009',
    });
    expect(api.addEmployee).toHaveBeenCalledWith({
      id: AN_ID,
      name: 'Mai Linh',
      extra: {},
      departmentId: null,
      positionId: null,
    });
  });

  it('The root sets the prefix and the digits, sees the first code they give, and a numbering the BFF would refuse is said and not sent', async () => {
    const { api } = openApp('/settings/staff');
    await staffForm();
    expect(
      screen.getByText(words.setup.numberingExample.replace('{{code}}', 'EMP-0001')),
    ).toBeTruthy();

    await user.clear(screen.getByLabelText(words.setup.numberingPrefix));
    await user.type(screen.getByLabelText(words.setup.numberingPrefix), 'nv');
    await user.clear(screen.getByLabelText(words.setup.numberingDigits));
    await user.type(screen.getByLabelText(words.setup.numberingDigits), '0');
    expect(
      screen.queryByText(words.setup.numberingExample.replace('{{code}}', 'EMP-0001')),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.numberingInvalid);
    expect(api.saveStaffSetup).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(words.setup.numberingDigits));
    await user.type(screen.getByLabelText(words.setup.numberingDigits), '3');
    expect(
      screen.getByText(words.setup.numberingExample.replace('{{code}}', 'NV001')),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.settings.savedMark);
    expect((await api.getStaffSetup()).setup.numbering).toEqual({ prefix: 'NV', digits: 3 });
  });
});

/** The code's box of the person's page, drawn while the details are boxes. */
const codeBox = () => screen.findByLabelText<HTMLInputElement>(starting(words.person.code));
const saveDetails = () => user.click(screen.getByRole('button', { name: words.settings.save }));
/** What a refusal of the save as a code another holds is, as the service marks it. */
const taken = () => new ApiError(409, false, null, CODE_TAKEN);

describe('a code changed', () => {
  it('The code is a box beside the name, saved with it: the person signs in with the new one from the next sign-in, the page says it saved, and nothing that names the person changes', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await codeBox();
    expect(box.value).toBe('EMP-0004');
    expect(screen.queryByText(words.person.codeSignIn)).toBeNull();

    await user.clear(box);
    await user.type(box, 'nv-12');
    // under the box, only while it differs, what the new code is
    expect(screen.getByText(words.person.codeSignIn)).toBeTruthy();
    await saveDetails();

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({ code: 'NV-12', name: person('EMP-0004').name }),
    );
    expect(screen.getAllByText(/NV-12/).length).toBeGreaterThan(0);
    // the same person, by id: their department is still theirs
    expect(screen.getAllByText('Kho').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));
    expect(screen.queryByText(words.person.signInNotYet)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Change staff code/ })).toBeNull();
  });

  it('The code in capitals is no change: typed in small letters it adds nothing to the bar, and back to the one held the line under the box goes', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await codeBox();

    await user.clear(box);
    await user.type(box, 'emp-0004');

    expect(screen.queryByText(words.person.codeSignIn)).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    await user.clear(box);
    await user.type(box, 'nv-12');
    expect(screen.getByText(words.person.codeSignIn)).toBeTruthy();
    await user.clear(box);
    await user.type(box, 'EMP-0004');
    expect(screen.queryByText(words.person.codeSignIn)).toBeNull();
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });

  it('The bar counts the code beside the name: both changed make two, and the save sends both', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await codeBox();
    await user.clear(box);
    await user.type(box, 'nv-12');
    expect(screen.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();

    const name = await screen.findByLabelText(starting(words.person.name));
    await user.clear(name);
    await user.type(name, 'Tên mới');
    expect(screen.getByText(words.settings.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
    await saveDetails();

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect(api.saveEmployee).toHaveBeenCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({ code: 'NV-12', name: 'Tên mới' }),
    );
  });

  it('The bar counts the code beside the name and a third box beside them: name, code and phone changed make three', async () => {
    openApp(at('EMP-0004'));
    const box = await codeBox();
    await user.clear(box);
    await user.type(box, 'nv-12');
    await user.type(await screen.findByLabelText(starting(words.person.name)), ' x');
    await user.type(screen.getByLabelText(words.person.phone), '9');

    expect(screen.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '3'),
    );
  });

  it('A code not a code is said at its box and nothing is sent; one already taken names its holder from the staff copy, takes the focus, and the next try with another goes through', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await codeBox();

    await user.clear(box);
    await user.type(box, 'x');
    await saveDetails();
    expect(await screen.findByText(words.person.codeInvalid)).toBeTruthy();
    expect(api.saveEmployee).not.toHaveBeenCalled();

    await user.clear(box);
    await user.type(box, 'emp-0008');
    await saveDetails();
    const holder = words.person.codeTakenBy
      .replace('{{code}}', 'EMP-0008')
      .replace('{{name}}', person('EMP-0008').name);
    expect(await screen.findByText(holder)).toBeTruthy();
    // said once, at the box: no second message over the page
    expect(screen.queryByText(words.person.saveFailed)).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(api.saveEmployee).toHaveBeenCalledOnce();

    await user.clear(box);
    await user.type(box, 'nv-12');
    await saveDetails();

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect(screen.queryByText(holder)).toBeNull();
    expect(api.saveEmployee).toHaveBeenCalledTimes(2);
  });

  it('A code held by somebody not named yet, whose name is their code, is refused in the plain words, never as "belongs to" their own code', async () => {
    openApp(at('EMP-0004'), {
      override: (spied, original) => {
        spied.staffCopy.mockImplementation(async (version) => {
          const read = await original.staffCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  ...read.data,
                  people: read.data.people.map((one) =>
                    one.employee.code === 'EMP-0008'
                      ? { ...one, employee: { ...one.employee, name: 'EMP-0008' } }
                      : one,
                  ),
                },
              }
            : read;
        });
      },
    });
    const box = await codeBox();

    await user.clear(box);
    await user.type(box, 'emp-0008');
    await saveDetails();

    expect(await screen.findByText(words.person.codeTaken)).toBeTruthy();
    expect(screen.queryByText(/already belongs to/)).toBeNull();
  });

  it('A code the service says is taken whose holder the staff copy does not hold is refused in today’s words', async () => {
    openApp(at('EMP-0004'), {
      override: (spied) => spied.saveEmployee.mockRejectedValueOnce(taken()),
    });
    const box = await codeBox();

    await user.clear(box);
    await user.type(box, 'zz-99');
    await saveDetails();

    expect(await screen.findByText(words.person.codeTaken)).toBeTruthy();
  });

  it('A refusal of the code met from the permissions tab opens the profile, with the code’s box in focus and the refusal under it', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await codeBox();
    await user.clear(box);
    await user.type(box, 'emp-0008');
    await user.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));

    await saveDetails();

    const holder = words.person.codeTakenBy
      .replace('{{code}}', 'EMP-0008')
      .replace('{{name}}', person('EMP-0008').name);
    expect(await screen.findByText(holder)).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: words.person.tab.profile }).getAttribute('aria-selected'),
    ).toBe('true');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(starting(words.person.code))),
    );
    expect(api.saveEmployee).toHaveBeenCalledOnce();
  });

  it('A save sent over someone else’s newer one is the usual conflict, and what was typed in the code’s box stays', async () => {
    openApp(at('EMP-0004'), { cue: 'saveEmployee:409' });
    const box = await codeBox();
    await user.clear(box);
    await user.type(box, 'nv-12');

    await saveDetails();

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.conflict);
    expect((await codeBox()).value).toBe('nv-12');
  });

  it('Whoever may edit a person has the code’s box, not the root alone; a person who left has none', async () => {
    const office = openApp(at('EMP-0002'), { as: 'EMP-0001' });
    expect((await codeBox()).value).toBe('EMP-0002');
    office.unmount();

    openApp(readAt('EMP-0008'));
    await screen.findAllByText(words.staff.chipInactive);
    expect(screen.queryByLabelText(starting(words.person.code))).toBeNull();
  });
});

describe('a photo', () => {
  const camera = async () =>
    user.click(await screen.findByRole('button', { name: words.person.photoChange }));
  const choose = (file = new File(['x'], 'face.png', { type: 'image/png' })) =>
    user.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, file);
  const dialog = async () => within(await screen.findByRole('dialog'));

  it('The department in the head, read from 768, is drawn in its slot’s colour, as words and never as a chip', async () => {
    const hung = person('EMP-0002');
    const unit = DEMO_STAFF_SETUP.departments.find((each) => each.id === hung.department?.id)!;
    openApp(readAt('EMP-0002'));
    const drawn = await screen.findAllByText(unit.name);
    // the head's words alone: no basic card repeats them
    expect(drawn).toHaveLength(1);
    expect(screen.queryByText(words.person.department)).toBeNull();
    for (const node of drawn) {
      expect(node.closest('.mantine-Badge-root')).toBeNull();
      expect(node.getAttribute('style')).toContain(`color: var(--credo-dept-${unit.colourSlot})`);
    }
  });

  it('The picture’s preview sits on the person’s department’s colour, the page’s avatar too, and a person with no department is white in a dashed ring', async () => {
    const hung = person('EMP-0002');
    const slot = DEMO_STAFF_SETUP.departments.find(
      (unit) => unit.id === hung.department?.id,
    )?.colourSlot;
    const avatars = () => [...document.querySelectorAll('.mantine-Avatar-root')];
    const styles = () => avatars().map((each) => each.getAttribute('style') ?? '');
    const first = openApp(readAt('EMP-0002'));
    await camera();
    await dialog();
    expect(styles().length).toBeGreaterThanOrEqual(3);
    for (const style of styles()) expect(style).toContain(`--avatar-bg: var(--credo-dept-${slot})`);
    first.unmount();
    openApp(readAt('EMP-0007'));
    await camera();
    await dialog();
    expect(styles().length).toBeGreaterThanOrEqual(3);
    for (const style of styles()) expect(style).toContain('dashed');
  });

  it('The picture’s window draws the person icon, no letter, for a person not named yet', async () => {
    const hung = person('EMP-0002');
    openApp(readAt('EMP-0002'), {
      override: (spied, original) =>
        changePeople(spied, original, (employee) =>
          employee.id === hung.id ? { ...employee, name: employee.code } : employee,
        ),
    });
    await camera();
    const photo = await dialog();

    expect(photo.getByText(words.person.photoSmall)).toBeTruthy();
    expect(document.querySelectorAll('[role=dialog] svg.tabler-icon-user')).toHaveLength(2);
  });

  it('Someone allowed to change a person presses the avatar’s camera, chooses a picture, which the app makes small and shows as it will be kept, large and as the circle, and saves it; the page shows it and the list shows initials', async () => {
    vi.mocked(shrinkToPhoto).mockResolvedValue(PHOTO);
    const { api } = openApp(readAt('EMP-0002'));
    await camera();
    const photo = await dialog();
    expect(photo.getByRole('heading', { name: new RegExp(words.person.photo) })).toBeTruthy();
    // nothing chosen yet: the letters stand, and there is nothing to save
    expect(photo.queryByRole('img')).toBeNull();
    expect(
      photo.getByRole<HTMLButtonElement>('button', { name: words.person.photoSave }).disabled,
    ).toBe(true);

    await choose();

    await waitFor(() =>
      expect(photo.getAllByRole('img', { name: 'Trần Văn Hùng' })).toHaveLength(2),
    );
    expect(photo.getByText(words.person.photoLarge)).toBeTruthy();
    expect(photo.getByText(words.person.photoSmall)).toBeTruthy();
    expect(api.savePhoto).not.toHaveBeenCalled();
    await user.click(photo.getByRole('button', { name: words.person.photoSave }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.savePhoto).toHaveBeenCalledWith(person('EMP-0002').id, {
      photo: PHOTO,
      version: '',
    });
    const shown = await screen.findAllByRole('img', { name: 'Trần Văn Hùng' });
    expect(shown.map((img) => img.getAttribute('src'))).toEqual([PHOTO]);
    // a second photo goes over the first, at the version it was saved at
    await camera();
    await choose();
    await user.click((await dialog()).getByRole('button', { name: words.person.photoSave }));
    await waitFor(() => expect(api.savePhoto).toHaveBeenCalledTimes(2));
    expect(api.savePhoto).toHaveBeenLastCalledWith(person('EMP-0002').id, {
      photo: PHOTO,
      version: 'p1',
    });
    // the list shows initials, not the picture
    await user.click(menu().getByRole('link', { name: words.nav.staff }));
    const row = (await screen.findAllByText('Trần Văn Hùng')).at(-1)?.closest('tr') as HTMLElement;
    expect(row.textContent).toContain('H');
    expect(within(row).queryByRole('img')).toBeNull();
  });

  it('A photo the person already has is shown in the dialog, and a file that cannot be used is said and leaves nothing to save', async () => {
    vi.mocked(shrinkToPhoto).mockRejectedValueOnce(new Error('not a picture'));
    openApp(readAt('EMP-0003'));
    expect(
      (await screen.findAllByRole('img', { name: 'Lê Minh Châu' }))[0].getAttribute('src'),
    ).toBe(PHOTO);
    await camera();
    const photo = await dialog();
    expect(photo.getAllByRole('img', { name: 'Lê Minh Châu' })).toHaveLength(2);

    await choose();

    expect(await photo.findByText(words.person.photoUnusable)).toBeTruthy();
    expect(
      photo.getByRole<HTMLButtonElement>('button', { name: words.person.photoSave }).disabled,
    ).toBe(true);
  });

  it('A photo that fails to save says so in the dialog, and one over someone else’s newer photo says that', async () => {
    vi.mocked(shrinkToPhoto).mockResolvedValue(PHOTO);
    const failing = openApp(readAt('EMP-0003'), { cue: 'savePhoto:503' });
    await camera();
    await choose();
    await user.click((await dialog()).getByRole('button', { name: words.person.photoSave }));
    expect(await (await dialog()).findByText(words.person.photoFailed)).toBeTruthy();
    failing.unmount();

    openApp(readAt('EMP-0003'), { cue: 'savePhoto:409' });
    await camera();
    await choose();
    await user.click((await dialog()).getByRole('button', { name: words.person.photoSave }));
    expect(await (await dialog()).findByText(words.person.photoConflict)).toBeTruthy();
  });

  it('A photo is removed only after it is asked, and a removal that fails or meets a newer photo says so', async () => {
    const ask = async () => {
      await camera();
      await user.click((await dialog()).getByRole('button', { name: words.person.photoRemove }));
      expect((await dialog()).getByText(words.person.photoRemoveAsk)).toBeTruthy();
    };
    const confirm = async () =>
      user.click((await dialog()).getByRole('button', { name: words.person.photoRemove }));
    for (const [cue, said] of [
      ['removePhoto:503', words.person.photoRemoveFailed],
      ['removePhoto:409', words.person.photoRemoveConflict],
    ]) {
      const app = openApp(readAt('EMP-0003'), { cue });
      await ask();
      await confirm();
      expect(await (await dialog()).findByText(said)).toBeTruthy();
      app.unmount();
    }

    // a conflict that carries no newer photo keeps the one shown
    const bare = openApp(readAt('EMP-0003'), {
      override: (spied) => spied.removePhoto.mockResolvedValue({ kind: 'conflict', current: null }),
    });
    await ask();
    await confirm();
    expect(await (await dialog()).findByText(words.person.photoRemoveConflict)).toBeTruthy();
    bare.unmount();

    const { api } = openApp(readAt('EMP-0003'));
    await ask();
    await user.click((await dialog()).getByRole('button', { name: words.parts.cancel }));
    expect(api.removePhoto).not.toHaveBeenCalled();
    await user.click((await dialog()).getByRole('button', { name: words.person.photoRemove }));
    await confirm();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.removePhoto).toHaveBeenCalledWith(person('EMP-0003').id, 'p1');
    expect(screen.queryByRole('img', { name: 'Lê Minh Châu' })).toBeNull();
  });

  it('A cancelled choice saves nothing, and Cancel leaves the dialog', async () => {
    vi.mocked(shrinkToPhoto).mockClear();
    const { api } = openApp(readAt('EMP-0003'));
    await camera();
    await dialog();
    fireEvent.change(document.querySelector<HTMLInputElement>('input[type=file]')!, {
      target: { files: [] },
    });
    expect(shrinkToPhoto).not.toHaveBeenCalled();
    expect(api.savePhoto).not.toHaveBeenCalled();

    await user.click((await dialog()).getByRole('button', { name: words.parts.cancel }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A person who may only see has no camera, and still sees the photo', async () => {
    const { api } = openApp(readAt('EMP-0003'), { as: 'EMP-0004' });

    expect(await screen.findAllByRole('img', { name: 'Lê Minh Châu' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: words.person.photoChange })).toBeNull();
    expect(api.savePhoto).not.toHaveBeenCalled();
  });
});

describe('search and filters', () => {
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('button')[0]?.textContent);

  it('Search finds a person by any word the list shows, the company’s own fields included, with or without accents and in any case', async () => {
    openApp('/staff');
    const search = await screen.findByLabelText(words.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');

    // a name without its marks, in any case
    await enter(search, 'NGUYEN lan');
    expect(names()).toEqual(['Nguyễn Thị Lan']);
    // a code, a department, a position and a phone
    for (const [typed, found] of [
      ['emp-0004', 'Phạm Quốc Bảo'],
      ['van phong quan ly', 'Nguyễn Thị Lan'],
      ['0903 111 006', 'Đặng Hoài Nam'],
      ['thuc tap', 'Đặng Hoài Nam'],
      // the company's own fields the list shows, a choice by its name in the language
      ['probation', 'Đặng Hoài Nam'],
      // the short name, with the marks off
      ['hung t', 'Trần Văn Hùng'],
      // a date as the row writes it
      ['21 aug 2023', 'Võ Thanh Tùng'],
    ] as const) {
      await user.clear(search);
      await enter(search, typed);
      expect(names(), typed).toEqual([found].flat());
    }
    // nothing matches: the list says so, and a field not shown in the list is not searched
    await user.clear(search);
    await enter(search, '51C-123.45');
    expect(await screen.findByText(words.staff.noMatch)).toBeTruthy();
  });

  it('Search reads the language shown: a choice’s Vietnamese name finds it, and đ is d', async () => {
    openApp('/staff', { language: 'vi' });
    const search = await screen.findByLabelText(wordsVi.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');

    await user.type(search, 'thu viec');
    expect(names()).toEqual(['Đặng Hoài Nam']);
    await user.clear(search);
    await user.type(search, 'dang hoai');
    expect(names()).toEqual(['Đặng Hoài Nam']);
  });

  it('Filters choose by department, position, whether they left, and the company’s choice fields', async () => {
    openApp('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');

    await choose(user, screen.getByRole('combobox', { name: words.staff.filterDepartment }), 'Kho');
    expect(names()).toEqual(['Phạm Quốc Bảo', 'Lê Minh Châu']);
    await choose(user, await positionSelect(), 'Quản lý');
    expect(names()).toEqual(['Lê Minh Châu']);
    // people who left show with the status All, inside the others
    await choose(user, await positionSelect(), 'Nhân viên');
    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusAll,
    );
    expect(names()).toEqual(['Phạm Quốc Bảo', 'Hoàng Gia Huy']);
    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.filterDepartment }),
      words.staff.filterAllDepartments,
    );
    await choose(user, await positionSelect(), words.staff.filterAllPositions);
    await choose(
      user,
      screen.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusActive,
    );
    // a choice field shown in the list
    // from 1200 it is in its heading: a list of values, every one ticked until picked
    await user.click(
      screen.getByRole('button', {
        name: words.column.filterBy.replace('{{column}}', 'Contract type'),
      }),
    );
    await user.click(screen.getByRole('checkbox', { name: words.column.all }));
    await user.click(screen.getByRole('checkbox', { name: 'Probation' }));
    await user.click(screen.getByRole('button', { name: words.column.apply }));
    expect(names()).toEqual(['Đặng Hoài Nam']);
    await user.click(
      screen.getByRole('button', {
        name: words.column.filterByOn.replace('{{column}}', 'Contract type'),
      }),
    );
    await user.click(screen.getByRole('button', { name: words.column.clear }));
    expect(names()).toHaveLength(7);
    // no select of it in the bar from 1200, and a field not shown in the list has no filter
    expect(screen.queryByLabelText('Contract type')).toBeNull();
    expect(screen.queryByLabelText('Vehicle plate')).toBeNull();
    expect(screen.queryByLabelText('Contract date')).toBeNull();
  });

  it('The address keeps both, so a copied link opens the same list', async () => {
    const kho = DEMO_STAFF_SETUP.departments[0].id;
    openApp(staffAt({ q: 'bảo', department: kho, status: 'all' }));

    expect((await screen.findByLabelText<HTMLInputElement>(words.staff.search)).value).toBe('bảo');
    expect(names()).toEqual(['Phạm Quốc Bảo']);
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.filterDepartment }).value,
    ).toBe(DEMO_STAFF_SETUP.departments[0]?.name);
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.status }).value).toBe(
      words.staff.statusAll,
    );
    expect(
      screen.getByRole('button', {
        name: words.column.filterBy.replace('{{column}}', 'Contract type'),
      }),
    ).toBeTruthy();
  });
});

describe('the person’s page keeps what the person did', () => {
  const camera = async () =>
    user.click(await screen.findByRole('button', { name: words.person.photoChange }));
  const choose = () =>
    user.upload(
      document.querySelector<HTMLInputElement>('input[type=file]')!,
      new File(['x'], 'face.png', { type: 'image/png' }),
    );
  /** The photo dialog's save, pressed once a picture is chosen. */
  const save = async () =>
    user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.person.photoSave,
      }),
    );
  const typePhone = async (value: string) => {
    const phone = await screen.findByRole('textbox', { name: words.person.phone });
    await user.clear(phone);
    await user.type(phone, value);
  };

  it('A photo just saved stays shown after the details are saved, and the next photo goes over it at its version', async () => {
    vi.mocked(shrinkToPhoto).mockResolvedValue(PHOTO);
    const { api } = openApp(at('EMP-0002'));
    await camera();
    await choose();
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await typePhone('0903 999 000');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    expect(screen.getAllByRole('img', { name: 'Trần Văn Hùng' })[0].getAttribute('src')).toBe(
      PHOTO,
    );
    await camera();
    await choose();
    await save();
    await waitFor(() => expect(api.savePhoto).toHaveBeenCalledTimes(2));
    expect(api.savePhoto).toHaveBeenLastCalledWith(person('EMP-0002').id, {
      photo: PHOTO,
      version: 'p1',
    });
    expect(screen.queryByText(words.person.photoConflict)).toBeNull();
  });

  it('A photo over someone else’s newer one says so and takes the newer photo, so the next try goes over it', async () => {
    vi.mocked(shrinkToPhoto).mockResolvedValue(PHOTO);
    const { api } = openApp(at('EMP-0002'), {
      override: (spied, original) => {
        // read at a version the fake no longer holds: the first save is over a moved photo
        spied.getPhoto.mockResolvedValueOnce({ photo: null, version: 'p0' });
        void original;
      },
    });
    await camera();
    await choose();
    await save();
    expect(await screen.findByText(words.person.photoConflict)).toBeTruthy();
    // what was chosen is not kept: the newer photo is shown, and a new choice is made over it
    expect(
      within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
        name: words.person.photoSave,
      }).disabled,
    ).toBe(true);
    await choose();
    await save();

    await waitFor(() => expect(api.savePhoto).toHaveBeenCalledTimes(2));
    expect(api.savePhoto).toHaveBeenNthCalledWith(1, person('EMP-0002').id, {
      photo: PHOTO,
      version: 'p0',
    });
    expect(api.savePhoto).toHaveBeenNthCalledWith(2, person('EMP-0002').id, {
      photo: PHOTO,
      version: '',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A photo conflict that carries no newer photo is said all the same', async () => {
    vi.mocked(shrinkToPhoto).mockResolvedValue(PHOTO);
    openApp(at('EMP-0002'), {
      override: (spied) => {
        spied.savePhoto.mockResolvedValue({ kind: 'conflict', current: null });
      },
    });
    await camera();
    await choose();

    await save();

    expect(await screen.findByText(words.person.photoConflict)).toBeTruthy();
  });

  it('A person who left has no way to change the photo', async () => {
    openApp(at('EMP-0008'));
    await screen.findAllByText(words.staff.chipInactive);

    expect(screen.queryByRole('button', { name: words.person.photoChange })).toBeNull();
  });

  it('What was typed in the details survives a refusal of the code, and the problem said about one try is gone at the next', async () => {
    const { api } = openApp(at('EMP-0004'));
    await typePhone('0903 999 000');
    const box = await codeBox();
    await user.clear(box);
    await user.type(box, 'emp-0008');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    const refused = words.person.codeTakenBy
      .replace('{{code}}', 'EMP-0008')
      .replace('{{name}}', person('EMP-0008').name);
    expect(await screen.findByText(refused)).toBeTruthy();

    await user.clear(box);
    await user.type(box, 'nv-12');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.person.saved)).toBeTruthy();
    expect(screen.queryByText(refused)).toBeNull();
    expect(api.saveEmployee).toHaveBeenLastCalledWith(
      person('EMP-0004').id,
      expect.objectContaining({ code: 'NV-12' }),
    );
    expect(screen.getAllByText(/NV-12/).length).toBeGreaterThan(0);
  });

  it('A value kept on a person that no longer fits its field is theirs until another is typed: a removed choice is listed as itself, and only a changed value is refused', async () => {
    const { api } = openApp(at('EMP-0006'), {
      override: (spied, original) =>
        changeCopy(spied, original, (data) => ({
          setup: {
            ...data.setup,
            customFields: data.setup.customFields!.map((field) =>
              field.key === 'contract'
                ? { ...field, options: field.options.filter((o) => o.value !== 'probation') }
                : field,
            ),
          },
          people: data.people.map((held) => ({
            ...held,
            employee: {
              ...held.employee,
              extra: { ...held.employee.extra, dependants: 'abc' },
            },
          })),
        })),
    });
    const licence = await screen.findByRole<HTMLInputElement>('combobox', {
      name: 'Contract type',
    });
    // the stored value, no longer an option, is listed as itself and shown
    expect(licence.value).toBe('probation');
    await typePhone('0903 999 000');

    await user.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenCalledTimes(1);
    expect(api.saveEmployee.mock.calls[0]?.[1].extra).toMatchObject({
      contract: 'probation',
      dependants: 'abc',
    });

    // another value typed in a field that still has its stored one is checked
    await startEditing();
    const dependants = screen.getByLabelText('Dependants');
    await user.clear(dependants);
    await user.type(dependants, 'two');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(api.saveEmployee).toHaveBeenCalledTimes(1);
  });
});

describe('the list and its address', () => {
  /** The address, and a way back in the history. */
  function Probe() {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    return (
      <>
        <output aria-label="address">{`${pathname}${search}`}</output>
        <button type="button" onClick={() => void navigate(-1)}>
          history back
        </button>
      </>
    );
  }
  const address = () => readable(screen.getByLabelText('address').textContent ?? '');
  const appAt = (...entries: string[]) => {
    const { api, device, passkeys, build } = sceneParts({ language: 'en' });
    render(
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        <App api={api} device={device} passkeys={passkeys} build={build} test />
        <Probe />
      </MemoryRouter>,
    );
    return api;
  };

  it('A search or a filter replaces the address, so back leaves the list and does not step through its narrowings', async () => {
    appAt('/settings/staff', '/staff');
    await user.type(await screen.findByLabelText(words.staff.search), 'lan');
    await choose(user, await positionSelect(), 'Quản lý');
    await waitFor(() => expect(address()).toContain('{"q":"lan","p":"'));

    await user.click(screen.getByRole('button', { name: 'history back' }));

    await waitFor(() => expect(address()).toBe('/settings/staff'));
  });

  it('The menu’s Staff link brings the list’s kept narrowing back into the address and the search box, and history back leaves the bare address behind', async () => {
    appAt(`/staff?f=${encodeState({ q: 'lan' })}`);
    const search = await screen.findByLabelText<HTMLInputElement>(words.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');
    expect(search.value).toBe('lan');

    await user.click(menu().getByRole('link', { name: words.nav.staff }));
    await waitFor(() => expect(address()).toBe('/staff?{"q":"lan"}'));
    expect(screen.getByLabelText<HTMLInputElement>(words.staff.search).value).toBe('lan');
    await waitFor(() => expect(screen.queryByText('Trần Văn Hùng')).toBeNull());
  });

  it('Two narrowings before the router commits the first keep both', async () => {
    const { api, shrink } = sceneParts({ language: 'en' });
    const root = { name: 'root', root: true, permissions: {} };
    draw(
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
    const search = await screen.findByLabelText<HTMLInputElement>(words.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');
    const position = await positionSelect();
    const manager = DEMO_STAFF_SETUP.positions[0].id;
    // the drop-down is pressed open first, as a person does; its option is then pressed in the same turn as the typing
    await user.click(position);
    const option = screen.getByRole('option', { name: DEMO_STAFF_SETUP.positions[0].name });
    // Two discrete events with no render between, as two actions arriving inside one transition.
    const valueSetter = (prototype: object) =>
      // The native setter, called on the element: it does not use `this` of the descriptor.
      // eslint-disable-next-line @typescript-eslint/unbound-method
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set as (
        this: unknown,
        v: string,
      ) => void;
    const setValue = valueSetter(HTMLInputElement.prototype);
    const global = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    global.IS_REACT_ACT_ENVIRONMENT = false;
    setValue.call(search, 'phong');
    search.dispatchEvent(new Event('input', { bubbles: true }));
    option.click();
    await turns(5);
    global.IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {});

    expect(address()).toBe(`/settings?{"q":"phong","p":"${manager}"}`);
  });

  it('A word typed and undone inside one router update leaves nothing behind: the menu’s Staff link then brings back the word kept', async () => {
    const { api, device, passkeys, build } = sceneParts({ language: 'en' });
    render(
      <MemoryRouter initialEntries={['/staff']}>
        <App api={api} device={device} passkeys={passkeys} build={build} test />
        <Probe />
      </MemoryRouter>,
    );
    const search = await screen.findByLabelText<HTMLInputElement>(words.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');
    // The native setter, called on the element.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set as (
      this: unknown,
      v: string,
    ) => void;
    const global = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    global.IS_REACT_ACT_ENVIRONMENT = false;
    for (const text of ['a', '', 'a']) {
      setValue.call(search, text);
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await turns(5);
    global.IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {});
    expect(search.value).toBe('a');

    await user.click(menu().getByRole('link', { name: words.nav.staff }));

    await waitFor(() => expect(address()).toBe('/staff?{"q":"a"}'));
    expect(screen.getByLabelText<HTMLInputElement>(words.staff.search).value).toBe('a');
  });

  it('A criterion the page cannot show, a removed department or position or an option the field lacks, narrows nothing', async () => {
    appAt(
      staffAt({
        department: 'gone',
        position: 'gone',
        values: { contract: ['zzz'] },
      }),
    );
    await screen.findByLabelText(words.staff.search);
    await screen.findAllByText('Nguyễn Thị Lan');

    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.staff.filterDepartment }).value,
    ).toBe(words.staff.filterAllDepartments);
    expect(
      screen.getByRole('button', {
        name: words.column.filterBy.replace('{{column}}', 'Contract type'),
      }),
    ).toBeTruthy();
    expect(screen.queryByText(words.staff.noMatch)).toBeNull();
    // the next narrowing drops them from the address
    await user.type(screen.getByLabelText(words.staff.search), 'lan');
    await waitFor(() => expect(address()).toBe('/staff?{"q":"lan"}'));
  });

  /** The names the list shows, a row or a card each, in order. */
  const shownNames = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('button')[0]?.textContent);
  const column = (
    key: 'filterBy' | 'filterByOn' | 'sortBy' | 'sortByUp' | 'sortByDown',
    name: string,
  ) => words.column[key].replace('{{column}}', name);

  it('on a PC the person’s heading sorts the names, the order is written to the address, and a link opens the same table', async () => {
    appAt('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');
    // no sort chosen: the given-name order, Anh first
    expect(shownNames()[0]).toBe('Bùi Ngọc Anh');

    // two presses: A to Z, then Z to A
    await user.click(screen.getByRole('button', { name: column('sortBy', 'Staff') }));
    await user.click(screen.getByRole('button', { name: column('sortByUp', 'Staff') }));
    expect(shownNames()).toEqual([
      'Võ Thanh Tùng',
      'Trần Văn Hùng',
      'Phạm Quốc Bảo',
      'Nguyễn Thị Lan',
      'Lê Minh Châu',
      'Đặng Hoài Nam',
      'Bùi Ngọc Anh',
    ]);
    await waitFor(() => expect(address()).toBe('/staff?{"o":"-name"}'));
    expect(screen.getByRole('button', { name: column('sortByDown', 'Staff') })).toBeTruthy();

    // one more press puts the order back
    await user.click(screen.getByRole('button', { name: column('sortByDown', 'Staff') }));
    await waitFor(() => expect(address()).toBe('/staff'));
    expect(shownNames()[0]).toBe('Bùi Ngọc Anh');

    // department and position sort too, one column at a time; a person in no department comes last
    await user.click(
      screen.getByRole('button', { name: column('sortBy', 'Department · Position') }),
    );
    await waitFor(() => expect(address()).toBe('/staff?{"o":"unit"}'));
    expect(screen.getByRole('button', { name: column('sortBy', 'Staff') })).toBeTruthy();
    expect(shownNames().at(-1)).toBe('Bùi Ngọc Anh');
    await user.click(
      screen.getByRole('button', { name: column('sortByUp', 'Department · Position') }),
    );
    await user.click(
      screen.getByRole('button', { name: column('sortByDown', 'Department · Position') }),
    );
    await waitFor(() => expect(address()).toBe('/staff'));
    expect(shownNames()[0]).toBe('Bùi Ngọc Anh');
  });

  it('a link with a sort, values and a formula opens the same table; the value list and the formula narrow it from the headings, the address keeps each, and “Clear filters” returns when nothing matches', async () => {
    appAt(
      `/staff?f=${encodeState({ o: '-name', f: { contract: ['probation', '~'] }, c: { started: '>=01/01/2024' } })}`,
    );
    await screen.findByText('Đặng Hoài Nam');
    // probation or no contract, started from 2024: the empty date never passes a comparison
    expect(shownNames()).toEqual(['Lê Minh Châu', 'Đặng Hoài Nam']);
    expect(
      screen.getByRole('button', { name: column('filterByOn', 'Contract type') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: column('filterByOn', 'Contract date') }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Contract type')).toBeNull();

    // the formula: a bad one keeps the dropdown open with its message and changes nothing
    await user.click(screen.getByRole('button', { name: column('filterByOn', 'Contract date') }));
    const box = screen.getByRole('textbox', { name: words.column.formula });
    await user.clear(box);
    await user.type(box, '>>2025');
    await user.click(screen.getByRole('button', { name: words.column.apply }));
    expect(screen.getByText(words.column.formulaInvalid)).toBeTruthy();
    expect(address()).toContain('"c":{"started":">=01/01/2024"}');
    await user.clear(box);
    await user.type(box, '>=01/01/2026');
    await user.click(screen.getByRole('button', { name: words.column.apply }));
    await waitFor(() => expect(shownNames()).toEqual(['Đặng Hoài Nam']));
    expect(address()).toBe(
      '/staff?{"f":{"contract":["probation","~"]},"c":{"started":">=01/01/2026"},"o":"-name"}',
    );

    // nothing matches: the table is gone, and the clear in its place clears every filter, the sort kept
    await user.click(screen.getByRole('button', { name: column('filterByOn', 'Contract date') }));
    await user.clear(screen.getByRole('textbox', { name: words.column.formula }));
    await user.type(screen.getByRole('textbox', { name: words.column.formula }), '>31/12/2030');
    await user.click(screen.getByRole('button', { name: words.column.apply }));
    expect(await screen.findByText(words.staff.noMatch)).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: words.staff.filtersClear }).at(-1)!);
    await screen.findAllByText('Nguyễn Thị Lan');
    expect(address()).toBe('/staff?{"o":"-name"}');
    expect(shownNames()[0]).toBe('Võ Thanh Tùng');
  });

  it('a value list offers “No contract type” only where a cell is empty, and the formula box, emptied and applied, takes its filter away', async () => {
    openApp('/staff', {
      override: (spied, original) =>
        changePeople(spied, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, contract: 'permanent' },
        })),
    });
    await screen.findAllByText('Nguyễn Thị Lan');
    await user.click(screen.getByRole('button', { name: column('filterBy', 'Contract type') }));
    expect(screen.getByRole('checkbox', { name: 'Permanent' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'No contract type' })).toBeNull();
    await user.keyboard('{Escape}');

    appAt(staffAt({ formulas: { started: '>=01/01/2024' } }));
    await user.click(
      await screen.findByRole('button', { name: column('filterByOn', 'Contract date') }),
    );
    await user.clear(screen.getByRole('textbox', { name: words.column.formula }));
    await user.click(screen.getByRole('button', { name: words.column.apply }));
    await waitFor(() => expect(address()).toBe('/staff'));
  });

  it('below 1200 the contract’s select returns with “No contract type”, a set of two values is a greyed “2 chosen” and a chip, a formula and a sort are chips, and removing a chip takes only it away', async () => {
    atWidth('rows');
    appAt(
      staffAt({
        sort: { by: 'unit', down: true },
        values: { contract: ['probation', '~'] },
        formulas: { started: '>=01/01/2024' },
      }),
    );
    await screen.findAllByText('Đặng Hoài Nam');

    // below 1200 the contract's select sits in “More”, whose badge counts it as set
    const more = () =>
      user.click(
        screen.getByRole('button', {
          name: `${words.staff.filterMore} (${words.staff.filterMoreSet.replace('{{count}}', '1')})`,
        }),
      );
    const selectOf = async () => {
      if (!screen.queryByRole('dialog')) await more();
      return within(await screen.findByRole('dialog')).getByRole<HTMLInputElement>('combobox', {
        name: 'Contract type',
      });
    };
    const select = await selectOf();
    // a list of values: the two chosen are its pills, and its options are the values and the empty cell
    expect(await optionsOf(user, select)).toEqual(['Probation', 'Permanent', 'No contract type']);
    const pills = within(screen.getByRole('dialog')).getAllByText(/^(Probation|No contract type)$/);
    expect(pills.filter((pill) => pill.className.includes('Pill'))).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Sort by|Filter by/ })).toBeNull();
    const chip = (name: string) =>
      screen.getByRole('button', { name: words.staff.filterRemove.replace('{{name}}', name) });
    expect(chip('Probation, No contract type')).toBeTruthy();
    expect(chip('Contract date >=01/01/2024')).toBeTruthy();
    await user.click(chip('Department · Position Z → A'));
    await waitFor(() => expect(address()).not.toContain('"o"'));
    await user.click(chip('Contract date >=01/01/2024'));
    await waitFor(() => expect(address()).not.toContain('"c"'));
    // picking an option adds it to the set, and picking it again takes it out
    await choose(user, await selectOf(), 'Permanent');
    await waitFor(() => expect(address()).toContain('"permanent"'));
    expect(address()).toContain('"probation"');
    await choose(user, await selectOf(), 'Permanent');
    await waitFor(() => expect(address()).not.toContain('permanent'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    // the last of the set taken out leaves no filter
    await choose(user, await selectOf(), 'Probation');
    await choose(user, await selectOf(), 'No contract type');
    await waitFor(() => expect(address()).toBe('/staff'));
  });

  it('a text column’s values are a chip of the words typed, kept as they are', async () => {
    atWidth('rows');
    openApp(staffAt({ values: { plate: ['51C-123.45'] } }), {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          customFields: setup.customFields!.map((field) =>
            field.key === 'plate' ? { ...field, inList: true } : field,
          ),
        })),
    });
    expect(
      await screen.findByRole('button', {
        name: words.staff.filterRemove.replace('{{name}}', '51C-123.45'),
      }),
    ).toBeTruthy();
  });

  it('chips taken away before the router commits the first take away all of them', async () => {
    atWidth('rows');
    openApp(
      staffAt({
        values: { contract: ['probation', '~'] },
        formulas: { started: '>=01/01/2024', dependants: '>1' },
      }),
      {
        override: (spied, original) =>
          changeSetup(spied, original, (setup) => ({
            ...setup,
            customFields: setup.customFields!.map((field) =>
              field.key === 'dependants' ? { ...field, inList: true } : field,
            ),
          })),
      },
    );
    const chip = async (name: string) =>
      screen.findByRole('button', { name: words.staff.filterRemove.replace('{{name}}', name) });
    const first = await chip('Contract date >=01/01/2024');
    const second = await chip('Dependants >1');
    const third = await chip('Probation, No contract type');
    // Two discrete presses with no render between, as two actions arriving inside one transition.
    const global = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    global.IS_REACT_ACT_ENVIRONMENT = false;
    first.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    second.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    third.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await turns(5);
    global.IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {});

    await waitFor(() => expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull());
  });

  it('on a phone the values and the formula are sections of the filter drawer, the sort set by a PC is not shown, and “Clear filters” in the drawer takes them away and keeps the sort in the address', async () => {
    atWidth('phone');
    appAt(
      staffAt({
        sort: { by: 'name', down: false },
        values: { contract: ['probation', '~'] },
        formulas: { started: '>=01/01/2024' },
      }),
    );
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.staff.filterButton}`) }),
    );

    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByRole('radiogroup', { name: 'Contract type' })).toBeTruthy();
    expect(
      within(drawer.getByRole('radiogroup', { name: 'Contract date' }))
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual([words.staff.pickAll, 'Contract date >=01/01/2024']);
    expect(screen.queryByText(/Staff A → Z/)).toBeNull();

    await user.click(drawer.getByRole('button', { name: words.staff.filtersClear }));
    await user.click(drawer.getByRole('button', { name: /^Show/ }));
    await waitFor(() => expect(address()).toBe('/staff?{"o":"name"}'));
  });

  it('A choice field the list does not show has no filter', async () => {
    openApp('/staff', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          customFields: setup.customFields!.map((field) =>
            field.key === 'contract' ? { ...field, inList: false } : field,
          ),
        })),
    });
    await screen.findAllByText('Nguyễn Thị Lan');

    expect(screen.queryByRole('button', { name: /Contract type/ })).toBeNull();
  });

  it('The page’s own Back returns to the list as it was narrowed, and to the bare list when the person was opened by address', async () => {
    appAt(`/staff?f=${encodeState({ q: 'lan' })}`);
    await openFromList('Nguyễn Thị Lan');
    await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' });

    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.staff.title }),
    );

    expect((await screen.findByLabelText<HTMLInputElement>(words.staff.search)).value).toBe('lan');
    expect(address()).toBe('/staff?{"q":"lan"}');
  });

  it('A person deleted from their page leaves for the list as it was narrowed', async () => {
    appAt(`/staff?f=${encodeState({ q: 'lan' })}`);
    await openFromList('Nguyễn Thị Lan');
    await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' });
    const zone = (
      await screen.findByRole('heading', { level: 3, name: words.parts.dangerZone })
    ).closest('section')!;

    await user.click(within(zone).getByRole('button', { name: words.person.delete }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(words.person.deleteCodeLabel), 'EMP-0001');
    await user.click(dialog.getByRole('button', { name: words.person.delete }));

    await waitFor(() => expect(address()).toBe('/staff?{"q":"lan"}'));
    expect(
      await screen.findByText(words.staff.deleted.replace('{{name}}', 'Nguyễn Thị Lan')),
    ).toBeTruthy();
  });

  it('The row menu’s “Open profile” leads Back to the list as it was narrowed, as the quick view’s foot does', async () => {
    appAt(`/staff?f=${encodeState({ q: 'lan' })}`);
    await user.click((await screen.findAllByRole('button', { name: words.person.moreActs }))[0]);
    await user.click(screen.getByRole('menuitem', { name: words.staff.openProfile }));
    await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' });

    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.staff.title }),
    );

    expect((await screen.findByLabelText<HTMLInputElement>(words.staff.search)).value).toBe('lan');
    expect(address()).toBe('/staff?{"q":"lan"}');
  });

  it('A person opened by address goes back to the bare list', async () => {
    appAt(readAt('EMP-0001'));
    await screen.findByRole('heading', { level: 2, name: 'Nguyễn Thị Lan' });

    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.staff.title }),
    );

    await screen.findByLabelText(words.staff.search);
    expect(address()).toBe('/staff');
  });
});

describe('a person’s short name and personal information', () => {
  const heading = () =>
    screen.queryByRole('heading', { level: 3, name: words.fields.personalCard });
  const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
  const TUNG = '000100000005';
  /** What the data set holds of Tùng that only the right draws. */
  const SECRETS = /000100000005|000 100 000 005|C0054321|1985-01-30|30 Jan 1985|Lê Lợi/;
  /** A copy kept from before the server withheld the items: the page reads the staff's copy as a holder
   * of the right is sent it, whoever is signed in. */
  const keptWhole = async () => {
    const holder = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
    });
    const whole = await holder.staffCopy('');
    expect(JSON.stringify(whole)).toContain(TUNG);
    return (spied: Spied) => void spied.staffCopy.mockResolvedValue(whole);
  };

  it('draws the personal card, the items the company keeps and the short name for the root, as the person holds them', async () => {
    openApp(at('EMP-0005'));

    expect(
      await screen.findByRole('heading', { level: 3, name: words.fields.personalCard }),
    ).toBeTruthy();
    expect(input(words.person.shortName).value).toBe('Tùng');
    expect(input(words.fields.idCard).value).toBe(TUNG);
    expect(input(words.fields.licenceNumber).value).toBe('C0054321');
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.fields.licenceClass }).value,
    ).toBe('C');
    expect(input(words.fields.licenceExpires).value).toBe(boxDay('2029-08-21'));
    expect(input(words.fields.birthDate).value).toBe(boxDay('1985-01-30'));
    expect(input(words.fields.startDate).value).toBe(boxDay('2023-08-21'));
    expect(input(words.fields.address).value).toBe('45 Lê Lợi, Quận 3, TP. Hồ Chí Minh');
  });

  it('draws none of it to someone without the right in the list, its quick view or its search, though a copy still holds it', async () => {
    const { api } = openApp('/staff', { as: 'EMP-0003', override: await keptWhole() });
    const tung = person('EMP-0005');
    await user.click(await screen.findByRole('button', { name: tung.name }));
    const sheet = within(await screen.findByRole('dialog', { name: tung.name }));
    expect(sheet.queryByText(words.staff.sectionPersonal)).toBeNull();
    expect(document.body.innerHTML).not.toMatch(SECRETS);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.type(screen.getByRole('textbox', { name: words.staff.search }), TUNG);
    expect(await screen.findByText(words.staff.noMatch)).toBeTruthy();
    // nothing has replaced the copy the page was given
    expect(api.checkCopies).not.toHaveBeenCalled();
  });

  it('draws the card for someone holding the right; someone without it is sent no personal item, and the page draws neither the card nor any of it, in its text or its boxes, though a copy still holds it', async () => {
    const holder = openApp(at('EMP-0005'), { as: 'EMP-0001' });
    expect(
      await screen.findByRole('heading', { level: 3, name: words.fields.personalCard }),
    ).toBeTruthy();
    expect(input(words.fields.idCard).value).toBe(TUNG);
    holder.unmount();

    const keep = await keptWhole();
    let fake!: Api;
    const { api } = openApp(at('EMP-0005'), {
      as: 'EMP-0003',
      override: (spied, original) => {
        fake = original;
        keep(spied);
        spied.me.mockResolvedValue({
          user: {
            name: 'Lê Minh Châu',
            root: false,
            permissions: { 'staff.canView': true, 'staff.canEdit': true },
          },
        });
      },
    });
    // the short name is the company's to show; the personal part is the right's
    expect((await screen.findByLabelText<HTMLInputElement>(words.person.shortName)).value).toBe(
      'Tùng',
    );
    expect(heading()).toBeNull();
    expect(screen.queryByLabelText(words.fields.idCard)).toBeNull();
    // what this person is sent holds no personal item; what the page was given still does
    const sent = await personOf(fake, person('EMP-0005').id);
    expect(sent.employee).not.toHaveProperty('personal');
    expect(api.checkCopies).not.toHaveBeenCalled();
    const boxes = [...document.querySelectorAll('input, textarea')].map(
      (box) => (box as HTMLInputElement).value,
    );
    expect(`${document.body.innerHTML} ${boxes.join(' ')}`).not.toMatch(SECRETS);
    // saving sends no `personal` and keeps the short name
    await enter(screen.getByLabelText(words.person.phone, { exact: true }), '0903 999 000');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(() => expect(api.saveEmployee).toHaveBeenCalledTimes(1));
    expect(api.saveEmployee.mock.calls[0]?.[1]).not.toHaveProperty('personal');
    expect(api.saveEmployee.mock.calls[0]?.[1]).toMatchObject({ shortName: 'Tùng' });
  });

  it('refuses an ID card that is not 12 digits on its field, and sends nothing', async () => {
    const { api } = openApp(at('EMP-0005'));
    await screen.findByRole('heading', { level: 3, name: words.fields.personalCard });

    await user.clear(input(words.fields.idCard));
    await enter(input(words.fields.idCard), '12345678901');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.fields.invalidIdCard)).toBeTruthy();
    expect(api.saveEmployee).not.toHaveBeenCalled();
    // fixed, it goes
    await user.clear(input(words.fields.idCard));
    await enter(input(words.fields.idCard), '000123456789');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee.mock.calls[0]?.[1].personal?.idCard).toBe('000123456789');
  });

  it('refuses a licence number that does not fit on its field, and sends nothing', async () => {
    const { api } = openApp(at('EMP-0005'));
    await screen.findByRole('heading', { level: 3, name: words.fields.personalCard });

    await user.clear(input(words.fields.licenceNumber));
    await enter(input(words.fields.licenceNumber), 'a b');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.fields.invalidLicenceNumber)).toBeTruthy();
    expect(api.saveEmployee).not.toHaveBeenCalled();
  });

  it('sends an emptied item empty, an item typed as typed, and the short name emptied as null', async () => {
    const { api } = openApp(at('EMP-0005'));
    await screen.findByRole('heading', { level: 3, name: words.fields.personalCard });

    await user.clear(input(words.fields.address));
    typeDay(input(words.fields.birthDate), '');
    await choose(user, screen.getByRole('combobox', { name: words.fields.licenceClass }), 'B');
    await user.clear(input(words.person.shortName));
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    const request = api.saveEmployee.mock.calls[0]?.[1];
    expect(request?.shortName).toBeNull();
    expect(request?.personal).toEqual({
      idCard: TUNG,
      licence: { number: 'C0054321', class: 'B', expires: '2029-08-21' },
      startDate: '2023-08-21',
      birthDate: null,
      address: null,
    });
    // the bag no longer holds the personal keys
    expect(request?.extra).not.toHaveProperty('birthDate');
    expect(request?.extra).not.toHaveProperty('address');
  });

  it('a save from a copy that drew none of the person’s personal items empties none of them, and one that never drew the second phone keeps it', async () => {
    const { api } = openApp(at('EMP-0005'), {
      override: (spied, original) =>
        changePeople(spied, original, (employee) => {
          const { personal: _personal, ...rest } = employee;
          return { ...rest, extra: { ...employee.extra, personalPhone: undefined } };
        }),
    });
    await screen.findByLabelText(starting(words.person.name));
    await enter(screen.getByLabelText(words.person.phone, { exact: true }), '0903 999 000');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    const request = api.saveEmployee.mock.calls[0]?.[1];
    expect(request?.personal ?? {}).toEqual({});
    expect(request?.extra).not.toHaveProperty('personalPhone');
    const done = await (api.saveEmployee.mock.results[0].value as ReturnType<Api['saveEmployee']>);
    expect(done.kind === 'saved' && done.doc.employee.personal?.idCard).toBe(TUNG);
  });

  it('an emptied second phone is sent null, which empties it, and one never drawn is left out, which keeps it', async () => {
    const { api } = openApp(at('EMP-0004'));
    const box = await screen.findByLabelText<HTMLInputElement>(words.person.personalPhone);
    await user.clear(box);
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    expect(api.saveEmployee.mock.calls[0]?.[1].extra).toHaveProperty('personalPhone', null);
    expect((await personOf(api, person('EMP-0004').id)).employee.extra).not.toHaveProperty(
      'personalPhone',
    );
  });

  it('draws nothing of the card while the company keeps none of its items', async () => {
    openApp(at('EMP-0005'), {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          fields: NO_FIELDS,
        })),
    });

    await screen.findByLabelText(starting(words.person.name));
    expect(heading()).toBeNull();
    expect(screen.queryByLabelText(words.person.shortName)).toBeNull();
  });

  it('adds a person with a short name and personal items from the root, and from someone with no right to them, neither the card nor any of it', async () => {
    const root = openApp('/staff/new');
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await openMore();
    await enter(screen.getByLabelText(words.addPerson.shortName), 'Linh');
    await enter(screen.getByLabelText(words.fields.idCard), '000200000007');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    await waitFor(() => expect(root.api.addEmployee).toHaveBeenCalledTimes(1));
    expect(root.api.addEmployee).toHaveBeenCalledWith(
      expect.objectContaining({ shortName: 'Linh', personal: { idCard: '000200000007' } }),
    );
    root.unmount();

    const clerk = openApp('/staff/new', {
      as: 'EMP-0001',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: {
            name: 'Hạnh',
            root: false,
            permissions: { 'staff.canView': true, 'staff.canCreate': true },
          },
        }),
    });
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Mai Linh');
    await openMore();
    expect(screen.queryByLabelText(words.fields.idCard)).toBeNull();
    expect(screen.getByLabelText(words.addPerson.shortName)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    await waitFor(() => expect(clerk.api.addEmployee).toHaveBeenCalledTimes(1));
    expect(clerk.api.addEmployee.mock.calls[0]?.[0]).not.toHaveProperty('personal');
  });

  it('shows each person in the list with the avatar’s one letter and, where it says more than the given name, the short name leading the line under the name', async () => {
    openApp('/staff');
    const lan = (await screen.findAllByText('Nguyễn Thị Lan')).at(-1)?.closest('tr') as HTMLElement;
    expect(within(lan).getByText('L')).toBeTruthy();
    // "Lan" is Nguyễn Thị Lan's given name again, so it is not drawn
    expect(within(lan).queryByText(/^Lan\b/)).toBeNull();
    const hung = screen.getAllByText('Trần Văn Hùng').at(-1)?.closest('tr') as HTMLElement;
    expect(within(hung).getByText('H')).toBeTruthy();
    expect(within(hung).getByText('Hùng T. · EMP-0002')).toBeTruthy();
    // a person with no short name: the given name's letter, and none shown
    const bao = screen.getAllByText('Phạm Quốc Bảo').at(-1)?.closest('tr') as HTMLElement;
    expect(within(bao).getByText('B')).toBeTruthy();
  });
});
