import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
const PATH = '/operator/clients/hoa-sen/delete';
const open = (options: Parameters<typeof openApp>[1] = {}, path = PATH) =>
  openApp(path, { operator: true, ...options });

const codeBox = () => screen.findByLabelText(labelled(words.operator.deleteClientCodeLabel));
const deleteButton = () => screen.findByRole('button', { name: words.operator.deleteClientMake });

describe('a client deleted whole', () => {
  it('the page names the company and what goes; the code typed and a touch made for this act delete it, and the list comes back without it', async () => {
    const { api } = open();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.deleteCompany,
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(words.operator.deleteClientIntro.replace('{{name}}', 'Hoa Sen')),
    ).toBeTruthy();
    // The warning is titled by the danger, in red, not by the client's code; a way back stands above the title.
    expect(screen.getByRole('note').textContent).toContain(words.operator.undoneTitle);
    expect(
      screen
        .getAllByRole('link', { name: 'Hoa Sen' })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual(['/operator/clients/hoa-sen']);
    expect(screen.getByRole('link', { name: words.parts.cancel }).getAttribute('href')).toBe(
      '/operator/clients/hoa-sen',
    );
    // The red press stays shut until the code is typed.
    expect((await deleteButton()).hasAttribute('disabled')).toBe(true);
    await user.type(await codeBox(), 'hoa-sen');
    expect((await deleteButton()).hasAttribute('disabled')).toBe(false);
    await userEvent.click(await deleteButton());

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith(
      'delete-client',
      'hoa-sen',
    );
    expect(api.deleteClient).toHaveBeenCalledExactlyOnceWith('hoa-sen', {
      confirm: expect.objectContaining({ token: 'fake.token' }) as unknown,
    });
    await screen.findAllByRole('row');
    expect(screen.queryByRole('cell', { name: 'hoa-sen' })).toBeNull();
  });

  it('the code typed wrong leaves the red press shut, even on Enter: no touch and no call', async () => {
    const { api } = open();
    await user.type(await codeBox(), 'binh-an{Enter}');

    expect((await deleteButton()).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.deleteClient).not.toHaveBeenCalled();
  });

  it('holds its warning and its form in a column of the settings’ width, not the page’s', async () => {
    open();

    expect(widest(await deleteButton())).toContain(`${WIDTHS.column / 16}rem `);
  });

  it('ends the form with “Cancel” and then the main act, as every form’s foot does', async () => {
    open();
    await screen.findByRole('heading', { level: 2 });

    const cancel = screen.getByRole('link', { name: words.parts.cancel });
    const main = screen.getByRole('button', { name: words.operator.deleteClientMake });
    expect(cancel.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a client not in the list has no form and no touch: the page offers to continue a deletion that may have stopped, and says there is nothing left when the route finds none (404)', async () => {
    const { api } = open({}, '/operator/clients/nobody/delete');

    expect((await screen.findByRole('note')).textContent).toBe(
      words.operator.deleteClientUnfinished,
    );
    expect(screen.queryByRole('button', { name: words.operator.deleteClientMake })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.operator.deleteClientResume }));

    expect((await screen.findByRole('status')).textContent).toBe(
      words.operator.deleteClientFinished,
    );
    expect(api.deleteClient).toHaveBeenCalledExactlyOnceWith('nobody', null);
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
  });

  it('continuing a deletion presses on while records are left, with no touch, and lands on the list', async () => {
    const { api } = open({}, '/operator/clients/nobody/delete');
    api.deleteClient.mockResolvedValueOnce({ left: 3 }).mockResolvedValueOnce({ left: 0 });
    await userEvent.click(
      await screen.findByRole('button', { name: words.operator.deleteClientResume }),
    );

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(api.deleteClient).toHaveBeenCalledTimes(2);
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
  });

  it('a continued deletion that fails says to press again, with the count left so far; a 401 opens the prompt', async () => {
    const { api } = open({}, '/operator/clients/nobody/delete');
    api.deleteClient.mockResolvedValueOnce({ left: 4 }).mockRejectedValueOnce(new ApiError(503));
    await userEvent.click(
      await screen.findByRole('button', { name: words.operator.deleteClientResume }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.deleteClientFailed);
    expect(screen.getByRole('status').textContent).toBe(
      words.operator.deleteClientLeft.replace('{{count}}', '4'),
    );
    api.deleteClient.mockRejectedValueOnce(new ApiError(401));
    await userEvent.click(screen.getByRole('button', { name: words.operator.deleteClientResume }));
    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('a client already gone (404) leaves the page listing again', async () => {
    open({ cue: 'deleteClient:404' });
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
  });

  it('records left make the page press on and say how many, until none are', async () => {
    const { api } = open();
    api.deleteClient
      .mockResolvedValueOnce({ left: 2 })
      .mockResolvedValueOnce({ left: 1 })
      .mockResolvedValueOnce({ left: 0 });
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(api.deleteClient).toHaveBeenCalledTimes(3);
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledOnce();
  });

  it('a press that stops midway says so and says how many were left', async () => {
    const { api } = open();
    api.deleteClient.mockResolvedValueOnce({ left: 5 }).mockRejectedValueOnce(new ApiError(503));
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((alert) => alert.textContent)).toContain(words.operator.deleteClientFailed);
    expect(screen.getByRole('status').textContent).toBe(
      words.operator.deleteClientLeft.replace('{{count}}', '5'),
    );
  });

  it('a touch not given deletes nothing; the page stays', async () => {
    const { api } = open({ cue: 'passkey:notGiven' });
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.passkey.notGiven);
    expect(api.deleteClient).not.toHaveBeenCalled();
  });

  it('a 409 at the first press says nothing was deleted and the press keeps its first words', async () => {
    const { api } = open();
    api.deleteClient.mockRejectedValueOnce(new ApiError(409));
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.deleteClientRefused);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: words.operator.deleteClientMake })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.operator.deleteClientResume })).toBeNull();
  });

  it('a failure says the client may not be deleted; a 401 opens the prompt', async () => {
    const { api } = open({ cue: 'deleteClient:503' });
    await user.type(await codeBox(), 'hoa-sen');
    await userEvent.click(await deleteButton());
    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.deleteClientFailed);
    // the line says to press “Resume deletion”, so the press is drawn with those words
    expect(screen.queryByRole('button', { name: words.operator.deleteClientMake })).toBeNull();

    api.deleteClient.mockRejectedValueOnce(new ApiError(401));
    await userEvent.click(screen.getByRole('button', { name: words.operator.deleteClientResume }));
    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: words.operator.deleteClientResume })).toBeTruthy(),
    );
  });

  it('says it all in Vietnamese', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: DICTIONARIES.vi.operator.deleteCompany,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: DICTIONARIES.vi.operator.deleteClientMake }),
    ).toBeTruthy();
  });
});
