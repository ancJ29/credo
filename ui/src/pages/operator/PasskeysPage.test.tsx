import { DEMO_PASSKEYS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const wordsVi = DICTIONARIES.vi;

const words = DICTIONARIES.en;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/operator/passkeys', { operator: true, ...options });

/** The rows of the list, as their texts: what the key's cell says, and the day last used. */
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .slice(0, 2)
        .map((cell) => cell.textContent),
    );
const moreActs = words.person.moreActs;
const keyOf = (day: string, language: 'en' | 'vi' = 'en') =>
  DICTIONARIES[language].passkey.keyOf.replace('{{day}}', day);
const usedLine = (day: string) => words.passkey.usedLine.replace('{{day}}', day);

/** Asks to remove the key added on a day: its menu, then its Delete. */
async function askToRemove(day: string) {
  const row = screen.getAllByRole('row').find((one) => within(one).queryByText(keyOf(day)))!;
  await userEvent.click(within(row).getByRole('button', { name: moreActs }));
  await userEvent.click(await screen.findByRole('menuitem', { name: words.passkey.remove }));
}
/** The dialog's own press, which does the removing. */
const confirmRemoval = async () =>
  userEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: words.passkey.removeConfirm,
    }),
  );

describe('the operator’s own passkeys', () => {
  it('lists each passkey by when it was added and when last used, and says so for one never used; no secret and no name', async () => {
    open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.passkey.title }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows()).toEqual([
      [keyOf('5 Oct 2026') + usedLine('28 Oct 2026'), '28 Oct 2026'],
      [keyOf('25 Oct 2026') + words.passkey.never, words.passkey.never],
    ]);
    // The intro is the title's subtitle; each key's delete waits in its menu, never bare on the row.
    expect(screen.getByText(words.passkey.intro)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: moreActs })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: words.passkey.remove })).toBeNull();
    expect(screen.getByRole('button', { name: words.passkey.add })).toBeTruthy();
  });

  it('says it in Vietnamese: the days as the day first, and the words of the language', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.passkey.title }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows()[1]).toEqual([
      keyOf('25/10/2026', 'vi') + wordsVi.passkey.never,
      wordsVi.passkey.never,
    ]);
  });

  it('Adding one makes a passkey on this device and lists it beside the others, never used', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 3));
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith('add');
    expect(api.operatorPasskeyAddOptions).toHaveBeenCalledOnce();
    expect(api.operatorPasskeyAdd).toHaveBeenCalledOnce();
    const sent = api.operatorPasskeyAdd.mock.calls[0]?.[0];
    expect(sent?.token).toBe('fake.token');
    expect(sent?.confirm.token).toBe('fake.token');
    expect(rows()[2]?.[1]).toBe(words.passkey.never);
  });

  it('A passkey not given says so and lists the same; a failure of the service says it was not added', async () => {
    open({ cue: 'passkey:notGiven' });
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('The touch is asked before an add and before a remove, and a touch not given sends neither', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    await screen.findAllByRole('row');
    await askToRemove('5 Oct 2026');
    await confirmRemoval();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith('remove');
    expect(api.operatorPasskeyRemove).not.toHaveBeenCalled();
    expect(api.operatorPasskeyAddOptions).not.toHaveBeenCalled();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('An add the service fails says the passkey was not added, and the next try clears it', async () => {
    open({ cue: 'operatorPasskeyAdd:503' });
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.addFailed);

    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3);
  });

  it('Removing one takes it off the list; removing the last says it cannot be removed, and it stays', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await askToRemove('5 Oct 2026');
    // Asked first: nothing is sent until the dialog's own press.
    expect(
      within(screen.getByRole('dialog'))
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([words.passkey.removeGone, words.passkey.removeKept, words.team.undoneTitle]);
    expect(api.operatorPasskeyRemove).not.toHaveBeenCalled();
    await confirmRemoval();

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledWith('remove');
    expect(api.operatorPasskeyRemove).toHaveBeenCalledExactlyOnceWith(
      DEMO_PASSKEYS[0]?.id,
      expect.objectContaining({ token: 'fake.token' }),
    );

    await askToRemove('25 Oct 2026');
    await confirmRemoval();
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.lastOne);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 1);
  });

  it('A removal the service fails says it was not removed', async () => {
    open({ cue: 'operatorPasskeyRemove:503' });
    await screen.findAllByRole('row');
    await askToRemove('5 Oct 2026');
    await confirmRemoval();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.removeFailed);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('A list that cannot be loaded offers another try', async () => {
    open({ cue: 'operatorPasskeys:503' });

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findAllByRole('row')).toHaveLength(1 + 2);
  });

  it('A 401 on the list opens the prompt over the page', async () => {
    open({ cue: 'operatorPasskeys:401' });
    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('An add that meets a 401 opens the prompt, and the page stays', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    api.operatorPasskeyAdd.mockRejectedValueOnce(new ApiError(401));
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('A removal that meets a 401 opens the prompt, and the list is as it was', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    api.operatorPasskeyRemove.mockRejectedValueOnce(new ApiError(401));
    await askToRemove('5 Oct 2026');
    await confirmRemoval();

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('Cancelling the dialog removes nothing, and asks for no touch', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await askToRemove('5 Oct 2026');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.operatorPasskeyRemove).not.toHaveBeenCalled();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });
});
