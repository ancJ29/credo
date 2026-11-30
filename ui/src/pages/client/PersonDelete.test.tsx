import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const open = (code: string, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(`/staff/${person(code).id}`, options);
const zone = async () =>
  (await screen.findByRole('heading', { level: 3, name: words.parts.dangerZone })).closest(
    'section',
  ) as HTMLElement;
const dialog = () => within(screen.getByRole('dialog'));

describe('deleting a person from their page', () => {
  it('the root’s card holds the delete row under the lock row, with its line; a person who may only lock has the lock row alone', async () => {
    const root = open('EMP-0006');
    const card = within(await zone());
    expect(card.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toEqual([
      words.person.switchOff,
      words.person.delete,
    ]);
    expect(card.getByText(words.person.deleteLine)).toBeTruthy();
    root.unmount();

    open('EMP-0006', { as: 'EMP-0001' });
    const keeper = within(await zone());
    expect(keeper.queryByRole('button', { name: words.person.delete })).toBeNull();
    expect(keeper.getByRole('button', { name: words.person.switchOff })).toBeTruthy();
  });

  it('opens the confirm with the red button off until the code is typed, and a cancel leaves the person', async () => {
    const { api } = open('EMP-0006');
    await user.click(within(await zone()).getByRole('button', { name: words.person.delete }));

    expect(
      dialog().getByRole('button', { name: words.person.delete }).hasAttribute('disabled'),
    ).toBe(true);
    await user.click(dialog().getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.deleteEmployee).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 2, name: 'Đặng Hoài Nam' })).toBeTruthy();
  });

  it('after the code is typed it deletes, lands on the list with the line above it, and the person is gone from the list and from their old address', async () => {
    const { api } = open('EMP-0006');
    await user.click(within(await zone()).getByRole('button', { name: words.person.delete }));
    await user.type(dialog().getByLabelText(words.person.deleteCodeLabel), 'emp-0006');
    await user.click(dialog().getByRole('button', { name: words.person.delete }));

    expect(
      await screen.findByText(words.staff.deleted.replace('{{name}}', 'Đặng Hoài Nam')),
    ).toBeTruthy();
    expect(api.deleteEmployee).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { level: 2, name: words.staff.title })).toBeTruthy();
    await screen.findByText('Nguyễn Thị Lan');
    expect(screen.queryByText('Đặng Hoài Nam', { selector: 'button' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a delete over a newer record says another change came first and the person stays', async () => {
    open('EMP-0006', { cue: 'deleteEmployee:409' });
    await user.click(within(await zone()).getByRole('button', { name: words.person.delete }));
    await user.type(dialog().getByLabelText(words.person.deleteCodeLabel), 'EMP-0006');
    await user.click(dialog().getByRole('button', { name: words.person.delete }));

    expect((await dialog().findByRole('alert')).textContent).toBe(words.person.dialogConflict);
    expect(screen.getByRole('heading', { level: 2, name: 'Đặng Hoài Nam' })).toBeTruthy();
  });

  it('a delete that fails says so inside the dialog', async () => {
    open('EMP-0006', { cue: 'deleteEmployee:503' });
    await user.click(within(await zone()).getByRole('button', { name: words.person.delete }));
    await user.type(dialog().getByLabelText(words.person.deleteCodeLabel), 'EMP-0006');
    await user.click(dialog().getByRole('button', { name: words.person.delete }));

    expect((await dialog().findByRole('alert')).textContent).toBe(words.person.deleteFailed);
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
  });
});
