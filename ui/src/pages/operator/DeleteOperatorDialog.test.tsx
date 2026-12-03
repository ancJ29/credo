import { DEMO_COLLEAGUE_ID } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/operator/operators', { operator: true, ...options });
const title = (name = 'Minh Quân', dictionary = words) =>
  dictionary.team.deleteTitle.replace('{{name}}', name);

/** Opens the delete of the colleague named `name`, from the “⋯” menu of their row. */
async function ask(name = 'Minh Quân', dictionary = words) {
  await screen.findAllByRole('row');
  const row = screen.getAllByRole('row').find((one) => within(one).queryByText(name))!;
  await userEvent.click(within(row).getByRole('button', { name: dictionary.person.moreActs }));
  await userEvent.click(await screen.findByRole('menuitem', { name: dictionary.team.delete }));
  return screen.findByRole('dialog', { name: title(name, dictionary) });
}
const press = (dialog: HTMLElement, name = words.team.deleteMake) =>
  userEvent.click(within(dialog).getByRole('button', { name }));

describe('deleting a colleague, asked over the list', () => {
  it('B2 row 2: the confirm says what goes and that it cannot be undone and that the passkey will be asked; a touch made for this act then deletes them and the list comes back without them', async () => {
    const { api } = open();
    const dialog = await ask();

    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([words.team.undoneTitle, words.team.deleteIntro]);
    expect(within(dialog).getByText(words.passkey.willAsk)).toBeTruthy();
    expect(api.deleteOperator).not.toHaveBeenCalled();
    await press(dialog);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith('delete-operator');
    expect(api.deleteOperator).toHaveBeenCalledExactlyOnceWith(DEMO_COLLEAGUE_ID, {
      confirm: expect.objectContaining({ token: 'fake.token' }) as unknown,
    });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 2));
    expect(screen.queryByText('Minh Quân')).toBeNull();
  });

  it('B2 row 2: Cancel deletes no one and asks for no touch', async () => {
    const { api } = open();
    const dialog = await ask();

    await press(dialog, words.parts.cancel);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.deleteOperator).not.toHaveBeenCalled();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3);
  });

  it('review later 6: while the touch and the call run, Escape does not close the dialog, so the end of the delete has its dialog to land on', async () => {
    const { api } = open();
    const dialog = await ask();
    api.operatorPasskeyConfirmOptions.mockImplementationOnce(() => new Promise(() => {}));
    await press(dialog);
    await waitFor(() => expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledOnce());

    await userEvent.keyboard('{Escape}');

    expect(screen.getByRole('dialog', { name: title() })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: words.parts.close })).toBeNull();
  });

  it('B2 row 3: a colleague already gone (404) closes the confirm and the list is read again, without them', async () => {
    const { api } = open({ cue: 'deleteOperator:404' });
    await press(await ask());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.listOperators).toHaveBeenCalledTimes(2);
  });

  it('B2 row 4: a touch not given deletes no one; the confirm stays for another try', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    const dialog = await ask();
    await press(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.deleteOperator).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: words.team.deleteMake })).toBeTruthy();
  });

  it('B2 row 5: a failure says so inside the confirm, which stays', async () => {
    open({ cue: 'deleteOperator:503' });
    const dialog = await ask();
    await press(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toBe(words.team.deleteFailed);
    expect(within(dialog).getByRole('button', { name: words.team.deleteMake })).toBeTruthy();
  });

  it('B2 row 4: a 401 opens the prompt over the page', async () => {
    const { api } = open();
    const dialog = await ask();
    api.deleteOperator.mockRejectedValueOnce(new ApiError(401));
    await press(dialog);

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('B2: says it all in Vietnamese', async () => {
    const { api } = open({ language: 'vi' });
    const vi = DICTIONARIES.vi;
    const dialog = await ask('Minh Quân', vi);
    await press(dialog, vi.team.deleteMake);

    await waitFor(() => expect(api.deleteOperator).toHaveBeenCalledOnce());
  });
});
