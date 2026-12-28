import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { ApiError } from '../../api';
import { WIDTHS } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });

const wordsVi = DICTIONARIES.vi;

const words = DICTIONARIES.en;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const PATH = '/operator/operators/new';
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

const nameBox = () => screen.findByLabelText<HTMLInputElement>(labelled(words.team.nameLabel));
const makeButton = () => screen.getByRole('button', { name: words.team.make });
async function typeName(name: string) {
  await user.type(await nameBox(), name);
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('adding an operator', () => {
  it('keeps its form in the forms’ column, not the page’s width', async () => {
    open();
    const column = (await nameBox()).closest<HTMLElement>('[style*="max-width"]');
    expect(column?.style.maxWidth).toContain(`${WIDTHS.column / 16}rem`);
  });

  it('a name and a fresh touch made for this act add one, and the join link is shown once with a copy button', async () => {
    const { api } = open();
    await typeName('  Thu Hà ');
    await userEvent.click(makeButton());

    expect(
      await screen.findByRole('heading', { level: 2, name: words.team.addedTitle }),
    ).toBeTruthy();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith(
      'add-operator',
      undefined,
    );
    expect(api.addOperator).toHaveBeenCalledExactlyOnceWith({
      name: 'Thu Hà',
      confirm: expect.objectContaining({ token: 'fake.token' }) as unknown,
    });
    expect(screen.getByRole('status').textContent).toBe(
      words.team.addedIntro.replace('{{name}}', 'Thu Hà'),
    );
    const link = screen.getByLabelText<HTMLInputElement>(words.team.link).value;
    expect(link).toBe(
      `${window.location.origin}/operator/join#${'fake-join-link-01'.padEnd(43, '0')}`,
    );
    expect(screen.getByRole('button', { name: `Copy: ${words.team.link}` })).toBeTruthy();
    // the copy button stands beside the field with its whole word, never inside the field's small right section
    expect(
      screen.getByRole('button', { name: `Copy: ${words.team.link}` }).closest('[data-position]'),
    ).toBeNull();
  });

  it('the new operator is listed, invited, added by the one reading; the link is gone once the page is left', async () => {
    open();
    await typeName('Thu Hà');
    await userEvent.click(makeButton());
    await screen.findByLabelText(words.team.link);

    // the page's main press after a make, beside the way back above the title
    const main = screen
      .getAllByRole('link', { name: words.team.back })
      .find((link) => link.getAttribute('data-variant') === 'filled')!;
    await userEvent.click(main);
    await screen.findAllByRole('row');
    const row = (await screen.findByText('Thu Hà')).closest('tr')!;
    expect(row.textContent).toContain(words.team.invited);
    expect(row.textContent).toContain('operator');
    expect(document.body.innerHTML).not.toContain('fake-join-link');
  });

  it('Add another comes back to an empty form', async () => {
    open();
    await typeName('Thu Hà');
    await userEvent.click(makeButton());
    await userEvent.click(await screen.findByRole('button', { name: words.team.another }));

    expect((await nameBox()).value).toBe('');
  });

  it('a name already there, in other capitals and with spaces, is refused and says so; what was typed is kept and nothing is added', async () => {
    const { api } = open();
    await typeName(' LAN anh ');
    await userEvent.click(makeButton());

    await saidAt(() => screen.getByLabelText(labelled(words.team.nameLabel)), words.team.taken);
    expect((await nameBox()).value).toBe(' LAN anh ');
    expect(screen.queryByRole('heading', { name: words.team.addedTitle })).toBeNull();
    expect(api.addOperator).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('link', { name: words.parts.cancel }));
    await screen.findAllByRole('row');
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3);
  });

  it('ends the form with “Cancel” and then the main act, as every form’s foot does', async () => {
    open();
    await screen.findByRole('heading', { level: 2 });

    const cancel = screen.getByRole('link', { name: words.parts.cancel });
    const main = screen.getByRole('button', { name: words.team.make });
    expect(cancel.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a 409 the service answers is the same refusal', async () => {
    open({ cue: 'addOperator:409' });
    await typeName('Thu Hà');
    await userEvent.click(makeButton());

    await saidAt(() => screen.getByLabelText(labelled(words.team.nameLabel)), words.team.taken);
  });

  it('an empty name, or one past 60 characters, is refused on the form before the touch is asked', async () => {
    const { api } = open();
    await typeName('   ');
    await userEvent.click(makeButton());
    await saidAt(
      () => screen.getByLabelText(labelled(words.team.nameLabel)),
      words.team.nameInvalid,
    );

    await userEvent.clear(await nameBox());
    await userEvent.click(await nameBox());
    await userEvent.paste('x'.repeat(61));
    await userEvent.click(makeButton());
    await saidAt(
      () => screen.getByLabelText(labelled(words.team.nameLabel)),
      words.team.nameInvalid,
    );
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.addOperator).not.toHaveBeenCalled();
  });

  it('a touch not given adds no one and keeps the name', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    await typeName('Thu Hà');
    await userEvent.click(makeButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.addOperator).not.toHaveBeenCalled();
    expect((await nameBox()).value).toBe('Thu Hà');
  });

  it('only a touch not given reads “not given”: any other failure of the device says the operator was not added', async () => {
    const { passkeys } = open();
    vi.spyOn(passkeys, 'authenticate').mockRejectedValueOnce(new Error('the device broke'));
    await typeName('Thu Hà');
    await userEvent.click(makeButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.team.failed);
  });

  it('a service that fails says no one was added, and keeps the name', async () => {
    open({ cue: 'addOperator:503' });
    await typeName('Thu Hà');
    await userEvent.click(makeButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.team.failed);
    expect((await nameBox()).value).toBe('Thu Hà');
    expect(screen.queryByRole('heading', { name: words.team.addedTitle })).toBeNull();
  });

  it('a 401 opens the prompt over the page, the name kept', async () => {
    const { api } = open();
    await typeName('Thu Hà');
    api.addOperator.mockRejectedValueOnce(new ApiError(401));
    await userEvent.click(makeButton());

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>(labelled(words.team.nameLabel)).value).toBe(
        'Thu Hà',
      ),
    );
  });

  it('says it all in Vietnamese', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.team.newTitle }),
    ).toBeTruthy();
    await user.type(await screen.findByLabelText(labelled(wordsVi.team.nameLabel)), 'Thu Hà');
    await userEvent.click(screen.getByRole('button', { name: wordsVi.team.make }));
    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.team.addedTitle }),
    ).toBeTruthy();
  });
});
