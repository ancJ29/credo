import { phoneShown } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { pressCompanyCard } from '../../../tests/clientMenu';
import { wayBack } from '../../../tests/wayBack';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { WIDTHS } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });

/** The most width the nearest box around it allows, as the app writes it (`WIDTHS` in rem). */
const widest = (from: HTMLElement) =>
  from.closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth;

const words = DICTIONARIES.en;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const PATH = '/operator/clients/hoa-sen/root-password';
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });
const GOOD = 'Abcdef1!';

const codeBox = () => screen.findByLabelText(labelled(words.operator.rootCodeLabel));
const setButton = () => screen.getByRole('button', { name: words.operator.rootSet });

async function fill({ code = 'hoa-sen', first = '', again = '' } = {}) {
  await user.type(await codeBox(), code);
  if (first) await user.type(screen.getByLabelText(starred(words.person.passwordNew)), first);
  if (again) await user.type(screen.getByLabelText(starred(words.person.passwordAgain)), again);
}

/** A required box's label carries a star: it is found by the word it starts with. */
const starred = (word: string) => new RegExp(`^${word}`);

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (label: RegExp, word: string) => {
  const line = await screen.findByText(word);
  expect(screen.getByLabelText(label).getAttribute('aria-describedby')?.split(' ')).toContain(
    line.id,
  );
};
/** The window of a password the app made. */
const madeWindow = () =>
  screen.findByRole('dialog', { name: new RegExp(words.operator.rootMadeTitle) });

describe('a client’s root password set anew', () => {
  it('The clients list offers New root password in each row’s menu, to a page titled by its name, with what it ends', async () => {
    openApp('/operator/clients', { operator: true });
    await pressCompanyCard('hoa-sen', words.operator.rootPassword);

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.rootPassword,
      }),
    ).toBeTruthy();
    expect(screen.getByText(words.operator.rootIntro)).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.operator.rootCodeLabel))).toBeTruthy();
    expect(
      screen.getByText(words.operator.rootCodeHint.replace('{{code}}', 'hoa-sen')),
    ).toBeTruthy();
  });

  it('Has one way back above the title and a Cancel at the foot of the form, both to the company’s page', async () => {
    open();
    await screen.findByLabelText(labelled(words.operator.rootCodeLabel));

    expect(
      screen
        .getAllByRole('link', { name: 'Hoa Sen' })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual(['/operator/clients/hoa-sen']);
    expect(screen.getByRole('link', { name: words.parts.cancel }).getAttribute('href')).toBe(
      '/operator/clients/hoa-sen',
    );
  });

  it('holds its messages and its form in a column of the settings’ width, not the page’s', async () => {
    open();
    await screen.findByRole('heading', { level: 2 });

    expect(widest(setButton())).toContain(`${WIDTHS.column / 16}rem `);
  });

  it('ends the form with “Cancel” and then the main act, as every form’s foot does', async () => {
    open();
    await screen.findByRole('heading', { level: 2 });

    const cancel = screen.getByRole('link', { name: words.parts.cancel });
    const main = screen.getByRole('button', { name: words.operator.rootSet });
    expect(cancel.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Nothing is sent until the code is typed: another code is refused on the form and the touch is not asked', async () => {
    const { api } = open();
    await fill({ code: 'binh-an', first: GOOD, again: GOOD });
    await userEvent.click(setButton());

    await saidAt(labelled(words.operator.rootCodeLabel), words.operator.rootCodeWrong);
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.setRootPassword).not.toHaveBeenCalled();
  });

  it('A code typed in capitals and with spaces around it is the code', async () => {
    const { api } = open();
    await fill({ code: '  HOA-Sen ', first: GOOD, again: GOOD });
    await userEvent.click(setButton());

    await screen.findByRole('heading', { level: 2, name: words.operator.rootDoneTitle });
    expect(api.setRootPassword).toHaveBeenCalledOnce();
  });

  it('A typed password breaking the rule, or two that differ, is refused on the form with piece 2’s words, before anything is sent', async () => {
    const { api } = open();
    await fill({ first: 'weak', again: 'weak' });
    await userEvent.click(setButton());
    await saidAt(starred(words.person.passwordNew), words.person.passwordInvalid);

    await userEvent.clear(screen.getByLabelText(starred(words.person.passwordNew)));
    await user.type(screen.getByLabelText(starred(words.person.passwordNew)), GOOD);
    await userEvent.click(setButton());
    await saidAt(starred(words.person.passwordAgain), words.person.passwordMismatch);
    expect(api.setRootPassword).not.toHaveBeenCalled();
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
  });

  it('A typed password is set with a fresh touch made for this act, said set, and never shown back', async () => {
    const { api } = open();
    await fill({ first: GOOD, again: GOOD });
    await userEvent.click(setButton());

    expect(
      await screen.findByRole('heading', { level: 2, name: words.operator.rootDoneTitle }),
    ).toBeTruthy();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith(
      'root-password',
      'hoa-sen',
    );
    expect(api.setRootPassword).toHaveBeenCalledExactlyOnceWith('hoa-sen', {
      password: GOOD,
      confirm: expect.objectContaining({ token: 'fake.token' }) as unknown,
    });
    expect(document.body.innerHTML).not.toContain(GOOD);
    expect(screen.queryByRole('textbox', { name: words.invite.message })).toBeNull();
  });

  it('A typed password of a root who signs in by phone is said set with the number to sign in with', async () => {
    const { api } = open();
    await fill({ first: GOOD, again: GOOD });
    api.setRootPassword.mockResolvedValueOnce({ made: null, ownerPhone: '0901234567' });

    await userEvent.click(setButton());

    expect(
      await screen.findByText(
        words.operator.rootDonePhone.replace('{{phone}}', phoneShown('0901234567')),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(words.operator.rootDoneIntro)).toBeNull();
  });

  it('Left empty, the app makes one: shown once with a copy button, and gone after the operator leaves', async () => {
    const { api } = open();
    await fill();
    await userEvent.click(setButton());

    const sheet = within(await madeWindow());
    expect(api.setRootPassword).toHaveBeenCalledWith(
      'hoa-sen',
      expect.objectContaining({ password: null }),
    );
    const { made } = (await api.setRootPassword.mock.results[0].value) as { made: string };
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message }).value,
    ).toContain(words.operator.messagePassword.replace('{{password}}', made));
    expect(screen.getByRole('button', { name: words.invite.copy })).toBeTruthy();

    // uncopied, a press that would leave asks first; back keeps the password
    await userEvent.click(sheet.getByRole('button', { name: words.parts.done }));
    await userEvent.click(screen.getByRole('button', { name: words.operator.leaveBack }));
    expect((await madeWindow()).textContent).toContain(words.operator.rootMadeIntro);
    await userEvent.click(screen.getByRole('button', { name: words.parts.done }));
    await userEvent.click(screen.getByRole('button', { name: words.operator.leaveAnyway }));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.companyTitle
          .replace('{{name}}', 'Hoa Sen')
          .replace('{{code}}', 'hoa-\u2060sen'),
      }),
    ).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(made);
  });

  it('A touch not given sets nothing and keeps what was typed', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    await fill({ first: GOOD, again: GOOD });
    await userEvent.click(setButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.setRootPassword).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.person.passwordNew)).value).toBe(
      GOOD,
    );
  });

  it('A setting that fails says the password is as it was, and keeps the code and the passwords typed', async () => {
    open({ cue: 'setRootPassword:503' });
    await fill({ first: GOOD, again: GOOD });
    await userEvent.click(setButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.rootFailed);
    expect(
      screen.getByLabelText<HTMLInputElement>(labelled(words.operator.rootCodeLabel)).value,
    ).toBe('hoa-sen');
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.person.passwordNew)).value).toBe(
      GOOD,
    );
    expect(screen.queryByRole('heading', { name: words.operator.rootDoneTitle })).toBeNull();
  });

  it('A 401 opens the prompt over the page, the code and the passwords typed kept', async () => {
    const { api } = open();
    await fill({ first: GOOD, again: GOOD });
    api.setRootPassword.mockRejectedValueOnce(new ApiError(401));
    await userEvent.click(setButton());

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.person.passwordNew)).value).toBe(
      GOOD,
    );
  });

  it('A code the list lacks shows the client unknown, with a way back', async () => {
    openApp('/operator/clients/nobody/root-password', { operator: true });

    expect((await screen.findByRole('status')).textContent).toBe(words.operator.rootUnknown);
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });

  it('A list that cannot be loaded offers another try', async () => {
    open({ cue: 'listClients:503' });

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(await codeBox()).toBeTruthy();
  });

  it('Says it all in Vietnamese', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: DICTIONARIES.vi.operator.rootPassword,
      }),
    ).toBeTruthy();
  });
});
