import { DEMO_COLLEAGUE_ID } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/operator/operators', { operator: true, ...options });
const title = (name: string, dictionary = words) =>
  dictionary.team.linkTitle.replace('{{name}}', name);
/** One who has joined is invited to nothing: their new link replaces the old one. */
const replaceTitle = (name: string, dictionary = words) =>
  dictionary.team.replaceTitle.replace('{{name}}', name);
const rowOf = (name: string) =>
  screen.getAllByRole('row').find((one) => within(one).queryByText(name))!;

/** Opens a new link for one who has joined, from the “⋯” menu of their row. */
async function askActive(name = 'Minh Quân', dictionary = words) {
  await screen.findAllByRole('row');
  await userEvent.click(
    within(rowOf(name)).getByRole('button', { name: dictionary.person.moreActs }),
  );
  await userEvent.click(await screen.findByRole('menuitem', { name: dictionary.team.replaceLink }));
  return screen.findByRole('dialog', { name: replaceTitle(name, dictionary) });
}
const press = (dialog: HTMLElement, name = words.team.linkMake) =>
  userEvent.click(within(dialog).getByRole('button', { name }));

describe('a new link for a colleague, asked over the list', () => {
  it('the confirm says what the link does to an active colleague and that the passkey will be asked; a touch made for this act then shows the link once with a copy button', async () => {
    const { api } = open();
    const dialog = await askActive();

    expect(
      within(dialog).getByText(words.team.linkIntroActive.replace('{{name}}', 'Minh Quân')),
    ).toBeTruthy();
    expect(api.newOperatorLink).not.toHaveBeenCalled();
    await press(dialog);

    const made = await screen.findByRole('dialog', { name: words.team.linkMadeTitle });
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith(
      'operator-link',
      DEMO_COLLEAGUE_ID,
    );
    expect(api.newOperatorLink).toHaveBeenCalledExactlyOnceWith(DEMO_COLLEAGUE_ID, {
      confirm: expect.objectContaining({ token: 'fake.token' }) as unknown,
    });
    expect(within(made).getByRole('status').textContent).toBe(
      words.team.linkMadeIntro.replace('{{name}}', 'Minh Quân'),
    );
    const link = within(made).getByLabelText<HTMLTextAreaElement>(words.team.link).value;
    expect(link).toMatch(new RegExp(`^${window.location.origin}/operator/join#.{43}$`));
    expect(within(made).getByRole('button', { name: `Copy: ${words.team.link}` })).toBeTruthy();
  });

  it('for an invited colleague, from the row’s own act, it says the old link stops, and the link is made the same way', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    await userEvent.click(
      within(rowOf('Lan Anh')).getByRole('button', { name: words.team.newLink }),
    );
    const dialog = await screen.findByRole('dialog', { name: title('Lan Anh') });

    expect(within(dialog).getByText(words.team.linkIntroInvited)).toBeTruthy();
    await press(dialog);
    await screen.findByLabelText(words.team.link);
    expect(api.newOperatorLink).toHaveBeenCalledOnce();
  });

  it('the link is held in the dialog alone: gone once it is closed', async () => {
    open();
    await press(await askActive());
    const made = await screen.findByRole('dialog', { name: words.team.linkMadeTitle });
    await screen.findByLabelText(words.team.link);

    await userEvent.click(within(made).getByRole('button', { name: words.parts.done }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.innerHTML).not.toContain('/operator/join#');
  });

  it('review break 2: the made link stays through Escape and a press outside the sheet, and only Done closes it', async () => {
    open();
    await press(await askActive());
    const made = await screen.findByRole('dialog', { name: words.team.linkMadeTitle });
    await screen.findByLabelText(words.team.link);

    await userEvent.keyboard('{Escape}');
    await userEvent.click(document.body);
    expect(screen.getByRole('dialog', { name: words.team.linkMadeTitle })).toBeTruthy();
    expect(within(made).queryByRole('button', { name: words.parts.close })).toBeNull();

    await userEvent.click(within(made).getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('review break 2: while the touch and the call run, Escape does not close the dialog, so the link lands on it', async () => {
    const { api } = open();
    const dialog = await askActive();
    let land: (reply: { link: string }) => void = () => {};
    api.newOperatorLink.mockImplementationOnce(
      () => new Promise<{ link: string }>((resolve) => (land = resolve)),
    );
    await press(dialog);
    await waitFor(() => expect(api.newOperatorLink).toHaveBeenCalledOnce());

    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: replaceTitle('Minh Quân') })).toBeTruthy();

    land({ link: '/operator/join#made' });
    expect(await screen.findByLabelText(words.team.link)).toBeTruthy();
  });

  it('Cancel makes no link and asks for no touch', async () => {
    const { api } = open();
    await press(await askActive(), words.parts.cancel);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.newOperatorLink).not.toHaveBeenCalled();
  });

  it('a touch not given makes no link; the confirm stays for another try', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    const dialog = await askActive();
    await press(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.newOperatorLink).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: words.team.linkMake })).toBeTruthy();
  });

  it('a failure says so inside the confirm', async () => {
    open({ cue: 'newOperatorLink:503' });
    const dialog = await askActive();
    await press(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toBe(words.team.linkFailed);
  });

  it('a colleague already deleted answers 404: the confirm closes and the list is read again', async () => {
    const { api } = open({ cue: 'newOperatorLink:404' });
    await press(await askActive());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.listOperators).toHaveBeenCalledTimes(2);
  });

  it('a 401 opens the prompt over the page', async () => {
    const { api } = open();
    const dialog = await askActive();
    api.newOperatorLink.mockRejectedValueOnce(new ApiError(401));
    await press(dialog);

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('says it all in Vietnamese', async () => {
    const vi = DICTIONARIES.vi;
    open({ language: 'vi' });
    await press(await askActive('Minh Quân', vi), vi.team.linkMake);

    expect(await screen.findByRole('dialog', { name: vi.team.linkMadeTitle })).toBeTruthy();
  });
});
