import { DEMO_PASSKEYS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { PasskeyNotGiven } from '../../passkeys';

const user = userEvent.setup({ delay: null });

const wordsVi = DICTIONARIES.vi;

const words = DICTIONARIES.en;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/operator/passkeys', { operator: true, ...options });

/** The rows of the list, as their texts: what the key's cell says, the day added and the day last used. */
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .slice(0, 3)
        .map((cell) => cell.textContent),
    );
const moreActs = words.person.moreActs;
const keyOf = (language: 'en' | 'vi' = 'en') => DICTIONARIES[language].passkey.keyOf;

const laptop = DEMO_PASSKEYS[0].name!;
const phone = keyOf();

/** Opens the menu of the key that reads as `title`, and presses the line named `act`. */
async function pressMenu(title: string, act: string) {
  const row = screen.getAllByRole('row').find((one) => within(one).queryByText(title))!;
  await userEvent.click(within(row).getByRole('button', { name: moreActs }));
  await userEvent.click(await screen.findByRole('menuitem', { name: act }));
}
/** Asks to remove the key that reads as `title`: its menu, then its Delete. */
const askToRemove = (title: string) => pressMenu(title, words.passkey.remove);
/** The dialog's own press, which does the removing. */
const confirmRemoval = async () =>
  userEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: words.passkey.removeConfirm,
    }),
  );

describe('the operator’s own passkeys', () => {
  it('lists each passkey by its name, or the day it was added where it has none, with the day added and last used, the one in use tagged; no secret', async () => {
    open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.passkey.title }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows()).toEqual([
      [laptop + words.passkey.inUse, '5 Oct 2026', '28 Oct 2026'],
      [phone, '25 Oct 2026', words.passkey.never],
    ]);
    expect(screen.getAllByText(words.passkey.inUse)).toHaveLength(1);
    // The last use is a column here, so no line under the name repeats it; each key's delete waits in its menu, never bare on the row.
    expect(screen.getAllByRole('button', { name: moreActs })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: words.passkey.remove })).toBeNull();
    expect(screen.getByRole('button', { name: words.passkey.add })).toBeTruthy();
  });

  it('the last use is said under the name where there is no column (a row at 768, a plain row on a phone), and once in its column at 1280', async () => {
    const used = words.passkey.usedLine.replace('{{day}}', '28 Oct 2026');
    atWidth('rows');
    const tablet = open();
    await screen.findAllByTestId('record');
    expect(screen.getAllByTestId('record')[0]?.textContent).toContain(used);
    tablet.unmount();
    atWidth('phone');
    const phone = open();
    expect((await screen.findAllByText(used)).length).toBe(1);
    expect(screen.queryAllByTestId('record')).toHaveLength(0);
    phone.unmount();
    atWidth('wide');
    open();
    await screen.findAllByRole('row');
    expect(screen.queryByText(used)).toBeNull();
  });

  it('says it in Vietnamese: the days as the day first, and the words of the language', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.passkey.title }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows()[1]).toEqual([keyOf('vi'), '25/10/2026', wordsVi.passkey.never]);
    expect(screen.getByText(wordsVi.passkey.inUse)).toBeTruthy();
  });

  it('Adding one makes a passkey on this device and lists it beside the others, never used', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 3));
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith('add', undefined);
    expect(api.operatorPasskeyAddOptions).toHaveBeenCalledOnce();
    expect(api.operatorPasskeyAdd).toHaveBeenCalledOnce();
    const sent = api.operatorPasskeyAdd.mock.calls[0]?.[0];
    expect(sent?.token).toBe('fake.token');
    expect(sent?.confirm.token).toBe('fake.token');
    expect(rows()[2]?.[2]).toBe(words.passkey.never);
  });

  it('on a phone the title row holds the title and a “+” that adds a key, in place of a filled button on its own row', async () => {
    atWidth('phone');
    const { api } = open();
    expect(
      await screen.findByRole('heading', { level: 2, name: words.passkey.title }),
    ).toBeTruthy();
    const add = screen.getByRole('button', { name: words.passkey.add });
    expect(add.textContent).toBe('');

    await userEvent.click(add);

    await waitFor(() => expect(api.operatorPasskeyAdd).toHaveBeenCalledOnce());
  });

  it('on a phone its title row starts with the way back to More, as the activity page’s does', async () => {
    atWidth('phone');
    open();

    await screen.findByRole('heading', { level: 2, name: words.passkey.title });
    expect(
      within(document.querySelector('main')!)
        .getByRole('link', { name: words.nav.more })
        .getAttribute('href'),
    ).toBe('/operator/more');
  });

  it('review later 5: on a phone a second press of the “+” while the first touch runs starts no second touch', async () => {
    atWidth('phone');
    const { api } = open();
    api.operatorPasskeyConfirmOptions.mockImplementationOnce(() => new Promise(() => {}));
    const add = await screen.findByRole('button', { name: words.passkey.add });

    await userEvent.click(add);
    await waitFor(() => expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledOnce());
    await userEvent.click(add);

    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledOnce();
  });

  it('a second press of the filled button while the first add is out starts no second touch', async () => {
    const { api } = open();
    api.operatorPasskeyConfirmOptions.mockImplementation(() => new Promise(() => {}));
    await screen.findAllByRole('row');
    const add = screen.getByRole('button', { name: words.passkey.add });

    await userEvent.click(add);
    await userEvent.click(add);

    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledOnce();
  });

  it('A device that already holds one of the operator’s passkeys says so, and lists the same', async () => {
    const { api, passkeys } = open({
      override: (spied, original) => {
        spied.operatorPasskeyAddOptions.mockImplementation(async () => {
          const reply = await original.operatorPasskeyAddOptions();
          return { ...reply, options: { ...reply.options, excludeCredentials: [{ id: 'held' }] } };
        });
      },
    });
    passkeys.hold('held');
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.alreadyHere);
    expect(api.operatorPasskeyAdd).not.toHaveBeenCalled();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('A new passkey not given after the touch says so, and sends no add', async () => {
    const { api, passkeys } = open();
    vi.spyOn(passkeys, 'register').mockRejectedValueOnce(new PasskeyNotGiven());
    await screen.findAllByRole('row');
    await userEvent.click(screen.getByRole('button', { name: words.passkey.add }));

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.operatorPasskeyAdd).not.toHaveBeenCalled();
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
    await askToRemove(laptop);
    await confirmRemoval();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith('remove', undefined);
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
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 3));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Removing a key with no name asks by the day it was added, in a title of its own', async () => {
    open();
    await screen.findAllByRole('row');
    await askToRemove(phone);
    expect(
      screen.getByRole('dialog', {
        name: words.passkey.removeTitleUnnamed.replace('{{day}}', '25 Oct 2026'),
      }),
    ).toBeTruthy();
  });

  it('Removing one takes it off the list; removing the last says it cannot be removed, and it stays', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await askToRemove(laptop);
    // Asked first, by the key's name: nothing is sent until the dialog's own press.
    expect(
      screen.getByRole('dialog', { name: words.passkey.removeTitle.replace('{{name}}', laptop) }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('dialog'))
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([words.passkey.removeGone, words.team.undoneTitle]);
    expect(api.operatorPasskeyRemove).not.toHaveBeenCalled();
    await confirmRemoval();

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(1 + 1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledWith('remove', undefined);
    expect(api.operatorPasskeyRemove).toHaveBeenCalledExactlyOnceWith(
      DEMO_PASSKEYS[0]?.id,
      expect.objectContaining({ token: 'fake.token' }),
    );

    await askToRemove(phone);
    await confirmRemoval();
    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.lastOne);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 1);
  });

  it('A removal the service fails says it was not removed', async () => {
    open({ cue: 'operatorPasskeyRemove:503' });
    await screen.findAllByRole('row');
    await askToRemove(laptop);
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
    await askToRemove(laptop);
    await confirmRemoval();

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });

  it('Cancelling the dialog removes nothing, and asks for no touch', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await askToRemove(laptop);
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.operatorPasskeyRemove).not.toHaveBeenCalled();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2);
  });
});

describe('the operator’s passkeys are renamed from the row’s menu', () => {
  const nameBox = () =>
    screen.getByRole('textbox', { name: new RegExp(words.passkey.renameLabel) });
  const save = () => userEvent.click(screen.getByRole('button', { name: words.parts.save }));

  it('puts Rename above Delete in each key’s menu', async () => {
    open();
    await screen.findAllByRole('row');
    const row = screen.getAllByRole('row')[1];
    await userEvent.click(within(row).getByRole('button', { name: moreActs }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.passkey.rename,
      words.passkey.remove,
    ]);
  });

  it('opens the box on the name held, empty for a key with none, and a new name reads in the row', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await pressMenu(laptop, words.passkey.rename);
    expect((nameBox() as HTMLInputElement).value).toBe(laptop);
    await userEvent.clear(nameBox());
    await user.type(nameBox(), 'Work laptop');
    await save();

    await waitFor(() => expect(rows()[0]?.[0]).toContain('Work laptop'));
    expect(api.operatorPasskeyRename).toHaveBeenCalledExactlyOnceWith(
      DEMO_PASSKEYS[0]?.id,
      'Work laptop',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()[0]?.[0]).toContain(words.passkey.inUse);

    await pressMenu(phone, words.passkey.rename);
    expect((nameBox() as HTMLInputElement).value).toBe('');
    expect((nameBox() as HTMLInputElement).maxLength).toBe(40);
    await user.type(nameBox(), 'Spare phone');
    await save();
    await waitFor(() => expect(rows()[1]?.[0]).toContain('Spare phone'));
  });

  it('refuses an empty name at the field and sends nothing; Cancel leaves the list as it was', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await pressMenu(phone, words.passkey.rename);
    await save();

    expect(await screen.findByText(words.passkey.renameEmpty)).toBeTruthy();
    expect(api.operatorPasskeyRename).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()[1]?.[0]).toContain(phone);
  });

  it('a failure is told inside the box, which stays open on what was typed', async () => {
    open({ cue: 'operatorPasskeyRename:503' });
    await screen.findAllByRole('row');
    await pressMenu(phone, words.passkey.rename);
    await user.type(nameBox(), 'Spare');
    await save();

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.renameFailed);
    expect((nameBox() as HTMLInputElement).value).toBe('Spare');
  });

  it('a rename that meets a 401 opens the prompt', async () => {
    open({ cue: 'operatorPasskeyRename:401' });
    await screen.findAllByRole('row');
    await pressMenu(phone, words.passkey.rename);
    await user.type(nameBox(), 'Spare');
    await save();

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });
});
