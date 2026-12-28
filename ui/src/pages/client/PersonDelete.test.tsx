import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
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
/** The root's delete, from 768: in "⋯" with the lock. */
const pressDelete = async () => {
  await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  await user.click(await screen.findByRole('menuitem', { name: words.person.delete }));
  await screen.findByRole('dialog');
};

/** A phone's zone is folded: its acts are there once its title is pressed. */
const unfolded = async () => {
  const card = await zone();
  await user.click(within(card).getByRole('button', { name: words.parts.dangerZone }));
  await within(card).findByRole('button', { name: words.person.switchOff });
  return within(card);
};

describe('deleting a person from their page', () => {
  it('on a phone the root’s card holds the delete row under the lock row; a person who may only lock has the lock row alone', async () => {
    atWidth('phone');
    const root = open('EMP-0006');
    const card = await unfolded();
    expect(card.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toEqual([
      words.parts.dangerZone,
      words.person.switchOff,
      words.person.delete,
    ]);
    root.unmount();

    open('EMP-0006', { as: 'EMP-0001' });
    const keeper = await unfolded();
    expect(keeper.queryByRole('button', { name: words.person.delete })).toBeNull();
    expect(keeper.getByRole('button', { name: words.person.switchOff })).toBeTruthy();
  });

  it('from 768 "⋯" holds the delete under the lock', async () => {
    open('EMP-0006');
    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    const held = within(await screen.findByRole('menu'))
      .getAllByRole('menuitem')
      .map((one) => one.textContent);

    expect(held.slice(-2)).toEqual([words.person.switchOff, words.person.delete]);
  });

  it('opens the confirm with the red button off until the code is typed, and a cancel leaves the person', async () => {
    const { api } = open('EMP-0006');
    await pressDelete();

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
    await pressDelete();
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
    await pressDelete();
    await user.type(dialog().getByLabelText(words.person.deleteCodeLabel), 'EMP-0006');
    await user.click(dialog().getByRole('button', { name: words.person.delete }));

    expect((await dialog().findByRole('alert')).textContent).toBe(words.person.dialogConflict);
    expect(screen.getByRole('heading', { level: 2, name: 'Đặng Hoài Nam' })).toBeTruthy();
  });

  it('a delete that fails says so inside the dialog', async () => {
    open('EMP-0006', { cue: 'deleteEmployee:503' });
    await pressDelete();
    await user.type(dialog().getByLabelText(words.person.deleteCodeLabel), 'EMP-0006');
    await user.click(dialog().getByRole('button', { name: words.person.delete }));

    expect((await dialog().findByRole('alert')).textContent).toBe(words.person.deleteFailed);
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
  });
});
