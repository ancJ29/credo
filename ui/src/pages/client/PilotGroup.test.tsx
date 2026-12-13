import { screen, waitFor } from '@testing-library/react';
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

describe('a new company adds a person by the name alone, on a phone', () => {
  it('draws the one box, the line that the name is enough, and the rest under the fold', async () => {
    atWidth('phone');
    openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });

    await nameBox();
    expect(screen.getByText(words.addPerson.nameEnough)).toBeTruthy();
    expect(screen.queryByText(words.addPerson.intro)).toBeNull();
    expect(screen.queryByText(words.addPerson.passwordNote)).toBeNull();
    for (const label of [
      words.addPerson.code,
      words.addPerson.department,
      words.addPerson.position,
    ]) {
      expect(screen.queryByLabelText(starting(label))).toBeNull();
    }
    expect(screen.getByRole('button', { name: new RegExp(words.addPerson.more) })).toBeTruthy();
  });

  it('adds Tuấn in the group with his sign-in name and password, and he signs in and lands on the orders', async () => {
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
    const group = (await api.getStaffSetup()).setup.departments[0];
    expect(group?.name).toBe('Mọi người');

    await user.type(await nameBox(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    expect(await screen.findByText(words.addPerson.firstPassword)).toBeTruthy();
    expect(api.addEmployee).toHaveBeenCalledWith({
      name: 'Tuấn',
      extra: {},
      departmentId: group?.id,
      positionId: null,
    });
    if (result?.kind !== 'added') throw new Error('the add was not made');
    expect(result.reply.employee.employee.department).toEqual({ id: group?.id, name: group?.name });
    const signedIn = await api.signIn(
      result.reply.employee.signIn.name,
      result.reply.password ?? '',
    );
    expect(signedIn.user.root).toBe(false);
    expect(homeOf(signedIn.user)?.path).toBe('/orders');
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

  it('stands on the group in the fold, and sends none when it is emptied', async () => {
    atWidth('phone');
    const { api } = openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });

    await user.type(await nameBox(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: new RegExp(words.addPerson.more) }));
    const box = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.addPerson.department,
    });
    expect(box.value).toBe('Mọi người');
    await user.click(box);
    await user.click(await screen.findByRole('option', { name: words.staff.noDepartment }));
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    await waitFor(() =>
      expect(api.addEmployee).toHaveBeenCalledWith({
        name: 'Tuấn',
        extra: {},
        departmentId: null,
        positionId: null,
      }),
    );
  });
});

describe('a company with departments draws the window as before', () => {
  it('has the code, phone, department and position in view and the old line, the group’s one-name window not drawn', async () => {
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
