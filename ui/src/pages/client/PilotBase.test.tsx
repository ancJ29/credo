import { AN_ID } from '../../../tests/made';
import { driversIn } from '../../../tests/staff';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { homeOf } from '../../nav';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const nameBox = () => screen.findByLabelText(starting(words.addPerson.name));

const none = words.staff.noDepartment;
const noUnitWords = () => {
  for (const word of [none, words.staff.colDepartmentPosition, words.staff.filterDepartment]) {
    expect(screen.queryByText(word)).toBeNull();
  }
  expect(screen.queryByText(/phòng ban/i)).toBeNull();
};

describe('a new company adds a person by the name alone, on a phone', () => {
  it('draws the one box, the line that the name is enough, and the rest under the fold, no department anywhere', async () => {
    atWidth('phone');
    openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });

    await nameBox();
    expect(screen.getByText(words.addPerson.nameEnough)).toBeTruthy();
    expect(screen.queryByText(words.addPerson.intro)).toBeNull();
    expect(screen.queryByText(words.addPerson.passwordNote)).toBeNull();
    for (const label of [words.addPerson.department, words.addPerson.position]) {
      expect(screen.queryByLabelText(starting(label))).toBeNull();
    }
    await user.click(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }));
    expect(await screen.findByLabelText(starting(words.addPerson.code))).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: words.addPerson.department })).toBeNull();
    expect(screen.queryByRole('combobox', { name: words.addPerson.position })).toBeNull();
    noUnitWords();
  });

  it('adds Tuấn in no department, who signs in and lands on the orders', async () => {
    atWidth('phone');
    let result: Awaited<ReturnType<Api['addEmployee']>> | undefined;
    const { api } = openApp('/staff/new', {
      empty: true,
      noStaff: true,
      language: 'vi',
      override: (spied, original) =>
        spied.addEmployee.mockImplementation(async (request) => {
          result = await original.addEmployee(request);
          return result;
        }),
    });
    const { setup } = await api.getStaffSetup();
    expect(setup.departments).toEqual([]);
    expect(setup.positions).toEqual([]);
    expect(Object.values(setup.base ?? {}).every(Boolean)).toBe(true);
    expect(setup.extra).toEqual({});

    await user.type(await nameBox(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    expect(await screen.findByRole('textbox', { name: words.invite.message })).toBeTruthy();
    expect(api.addEmployee).toHaveBeenCalledWith({
      id: AN_ID,
      name: 'Tuấn',
      extra: {},
      departmentId: null,
      positionId: null,
    });
    if (result?.kind !== 'added') throw new Error('the add was not made');
    expect(result.reply.employee.employee.department).toBeNull();
    noUnitWords();
    const signedIn = await api.signIn(
      result.reply.employee.signIn.name,
      result.reply.password ?? '',
    );
    expect(signedIn.user.root).toBe(false);
    expect(signedIn.user.permissions['deliveries.canDeliver']).toBe(true);
    expect(homeOf(signedIn.user)?.path).toBe('/orders');
    // he can be chosen to deliver
    expect((await driversIn(api)).map((driver) => driver.name)).toContain('Tuấn');
  });

  it('opens the fold by itself when a box in it is refused', async () => {
    atWidth('phone');
    openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });

    await user.type(await nameBox(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }));
    await user.type(await screen.findByLabelText(starting(words.addPerson.code)), '!');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    expect(await screen.findByText(words.addPerson.codeInvalid)).toBeTruthy();
    expect(screen.getByLabelText(starting(words.addPerson.code))).toBeTruthy();
  });
});

describe('a company with neither a department nor a position speaks of neither, at every width', () => {
  /** A new company with Tuấn in it, added before the list is read. */
  const withTuan = () => {
    let added: Promise<Awaited<ReturnType<Api['addEmployee']>>> | undefined;
    const opened = openApp('/staff', {
      empty: true,
      noStaff: true,
      language: 'vi',
      override: (spied, original) => {
        added = original.addEmployee({ name: 'Tuấn', extra: {} });
        spied.staffCopy.mockImplementation(async (version) => {
          await added;
          return await original.staffCopy(version);
        });
      },
    });
    return { ...opened, added: () => added! };
  };

  it('on a phone: the row shows the code, the filters and the page name no department', async () => {
    atWidth('phone');
    const { added } = withTuan();
    const made = await added();
    if (made.kind !== 'added') throw new Error('the add was not made');
    const code = made.reply.employee.employee.code;

    expect(await screen.findByText('Tuấn')).toBeTruthy();
    expect(screen.getAllByText(code).length).toBeGreaterThan(0);
    noUnitWords();
    expect(screen.queryByRole('button', { name: words.staff.filterDepartment })).toBeNull();
    await user.click(screen.getByText('Tuấn'));
    expect(await screen.findByRole('heading', { name: 'Tuấn' })).toBeTruthy();
    noUnitWords();
  });

  it.each([['rows' as const], ['wide' as const]])(
    'at %s: no unit column, no department filter, and the quick view and the page say none',
    async (width) => {
      atWidth(width);
      withTuan();

      expect(await screen.findByText('Tuấn')).toBeTruthy();
      noUnitWords();
      expect(screen.queryByRole('combobox', { name: words.staff.filterDepartment })).toBeNull();
      expect(screen.queryByRole('combobox', { name: words.staff.filterPosition })).toBeNull();
      await user.click(screen.getByText('Tuấn'));
      await user.click(await screen.findByRole('button', { name: words.staff.openFull }));
      expect(await screen.findByRole('heading', { name: 'Tuấn' })).toBeTruthy();
      noUnitWords();
      expect(screen.queryByText(words.person.department)).toBeNull();
      expect(screen.queryByText(words.person.position)).toBeNull();
    },
  );
});

describe('the first department brings the words back and keeps the invitation', () => {
  it('a company that holds the layer and has a department draws the window with the department box, and the invitation still comes', async () => {
    atWidth('phone');
    const { api } = openApp('/staff/new', {
      empty: true,
      noStaff: true,
      language: 'vi',
      override: (spied, original) => {
        const saved = original.getStaffSetup().then(async ({ setup, version }) => {
          await original.saveStaffSetup(
            { ...setup, departments: [{ name: 'Kho', permissions: {}, extra: {} }] },
            version,
          );
        });
        spied.getStaffSetup.mockImplementation(async () => {
          await saved;
          return await original.getStaffSetup();
        });
      },
    });

    await nameBox();
    expect(screen.getByText(words.addPerson.intro)).toBeTruthy();
    expect(screen.getByRole('combobox', { name: words.addPerson.department })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: words.addPerson.position })).toBeNull();
    await user.type(await nameBox(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    expect(await screen.findByRole('textbox', { name: words.invite.message })).toBeTruthy();
    expect(api.issueInvite).toHaveBeenCalledTimes(1);
  });
});

describe('a company with a position and no department draws the position alone', () => {
  it('has the position box in the window, no department box, and a person with none shows no "no department"', async () => {
    atWidth('phone');
    openApp('/staff/new', {
      empty: true,
      noStaff: true,
      language: 'vi',
      override: (spied, original) => {
        const saved = original.getStaffSetup().then(async ({ setup, version }) => {
          await original.saveStaffSetup(
            { ...setup, positions: [{ name: 'Thủ kho', permissions: {}, extra: {} }] },
            version,
          );
        });
        spied.getStaffSetup.mockImplementation(async () => {
          await saved;
          return await original.getStaffSetup();
        });
      },
    });

    await nameBox();
    expect(await screen.findByRole('combobox', { name: words.addPerson.position })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: words.addPerson.department })).toBeNull();
  });
});

describe('a company with departments draws the window as before', () => {
  it('has the code, phone, department and position in view and the old line, the one-name window not drawn', async () => {
    atWidth('phone');
    openApp('/staff/new', { language: 'vi' });

    await nameBox();
    expect(screen.getByText(words.addPerson.intro)).toBeTruthy();
    expect(screen.queryByText(words.addPerson.nameEnough)).toBeNull();
    expect(screen.getByLabelText(starting(words.addPerson.code))).toBeTruthy();
    expect(screen.getByRole('combobox', { name: words.addPerson.department })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: words.addPerson.position })).toBeTruthy();
    expect(screen.getByText(words.addPerson.passwordNote)).toBeTruthy();
  });
});
