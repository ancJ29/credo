import type { UserView } from '@credo/shared';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { ApiError } from '../api';
import { PHONE_QUERY } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { PasswordDialog } from './PasswordDialog';

const words = DICTIONARIES.en.person;
const user = userEvent.setup({ delay: null });
const lan = { id: 'p1', name: 'Nguyễn Thị Lan', code: 'EMP-0001', shortName: 'Lan' };

const setup = (setPassword = vi.fn().mockResolvedValue({ password: 'Made-1234!' })) => {
  const page = {
    api: { setPassword },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-11-29',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const onClose = vi.fn();
  const onGiven = vi.fn();
  const { unmount } = draw(
    <PasswordDialog page={page} person={lan} onClose={onClose} onGiven={onGiven} />,
  );
  return { page, setPassword, onClose, onGiven, unmount };
};
/** A required box's label carries a star: it is found by the word it starts with. */
const starred = (word: string) => new RegExp(`^${word}`);
const press = (name: string) => user.click(screen.getByRole('button', { name }));

describe('PasswordDialog', () => {
  it('opens on “made by the app”, saying who is signed out, and asks the app for a password with none typed', async () => {
    const { setPassword, onGiven } = setup();

    expect(screen.getByRole('dialog', { name: /Nguyễn Thị Lan · EMP-0001/ })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: words.passwordAuto }).checked).toBe(
      true,
    );
    expect(screen.getByText(words.passwordSignedOut.replace('{{name}}', 'Lan'))).toBeDefined();
    expect(screen.queryByLabelText(words.passwordNew)).toBeNull();

    await press(words.passwordSet);

    expect(setPassword).toHaveBeenCalledExactlyOnceWith('p1', null);
    expect(onGiven).toHaveBeenCalledOnce();
  });

  it('shows the password once, with a copy button and that the person is signed out, and “Done” closes', async () => {
    const { onClose } = setup();

    await press(words.passwordSet);

    const shown = await screen.findByLabelText<HTMLInputElement>(words.passwordShown);
    expect(shown.value).toBe('Made-1234!');
    expect(shown.readOnly).toBe(true);
    expect(
      screen.getByRole('button', { name: new RegExp(DICTIONARIES.en.operator.copy) }),
    ).toBeDefined();
    expect(screen.getByText(words.passwordOnce)).toBeDefined();
    // the form is gone: nothing to set twice
    expect(screen.queryByRole('button', { name: words.passwordSet })).toBeNull();
    await press(DICTIONARIES.en.parts.done);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('draws the five rules unmet at first and ticks each as the typing meets it', async () => {
    setup();
    await user.click(screen.getByText(words.passwordTyped));
    const met = () =>
      screen
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('data-met'))
        .join(',');
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(met()).toBe('false,false,false,false,false');

    await user.type(screen.getByLabelText(starred(words.passwordNew)), 'a');
    expect(met()).toBe('false,false,true,false,false');
    await user.type(screen.getByLabelText(starred(words.passwordNew)), 'B1');
    expect(met()).toBe('false,true,true,true,false');
    await user.type(screen.getByLabelText(starred(words.passwordNew)), '!cdef');
    expect(met()).toBe('true,true,true,true,true');
    for (const rule of Object.values(words.passwordRules))
      expect(screen.getByText(rule), rule).toBeDefined();
  });

  it('waits for all five rules and for the two boxes to agree, and sends what was typed', async () => {
    const { setPassword } = setup();
    await user.click(screen.getByText(words.passwordTyped));
    const give = () => screen.getByRole<HTMLButtonElement>('button', { name: words.passwordSet });
    expect(give().disabled).toBe(true);

    await user.type(screen.getByLabelText(starred(words.passwordNew)), 'weak');
    expect(give().disabled).toBe(true);
    await user.clear(screen.getByLabelText(starred(words.passwordNew)));
    await user.type(screen.getByLabelText(starred(words.passwordNew)), 'Abcdef1!');
    expect(give().disabled).toBe(true);
    await user.type(screen.getByLabelText(starred(words.passwordAgain)), 'Abcdef1?');
    expect(screen.getByText(words.passwordMismatch)).toBeDefined();
    expect(give().disabled).toBe(true);
    await user.clear(screen.getByLabelText(starred(words.passwordAgain)));
    await user.type(screen.getByLabelText(starred(words.passwordAgain)), 'Abcdef1!');
    expect(screen.queryByText(words.passwordMismatch)).toBeNull();
    expect(give().disabled).toBe(false);

    await user.click(give());

    expect(setPassword).toHaveBeenCalledExactlyOnceWith('p1', 'Abcdef1!');
    expect((await screen.findByLabelText<HTMLInputElement>(words.passwordShown)).value).toBe(
      'Made-1234!',
    );
    // what was typed is gone from the screen
    expect(screen.queryByDisplayValue('Abcdef1!')).toBeNull();
  });

  it('is drawn fresh when it is opened again: no old password, and “made by the app” once more', async () => {
    const first = setup();
    await press(words.passwordSet);
    await screen.findByLabelText(words.passwordShown);
    expect(first.setPassword).toHaveBeenCalledOnce();
    first.unmount();

    setup();

    expect(screen.queryByDisplayValue('Made-1234!')).toBeNull();
    expect(screen.getByRole('button', { name: words.passwordSet })).toBeDefined();
  });

  it('says a failure in the dialog and keeps what was typed, and a refusal is the app’s to answer', async () => {
    const { page, setPassword } = setup(vi.fn().mockRejectedValue(new ApiError(503)));
    await user.click(screen.getByText(words.passwordTyped));
    await user.type(screen.getByLabelText(starred(words.passwordNew)), 'Abcdef1!');
    await user.type(screen.getByLabelText(starred(words.passwordAgain)), 'Abcdef1!');

    await press(words.passwordSet);

    expect((await screen.findByRole('alert')).textContent).toBe(words.passwordFailed);
    expect(screen.getByLabelText<HTMLInputElement>(starred(words.passwordNew)).value).toBe(
      'Abcdef1!',
    );
    expect(page.onSignedOut).not.toHaveBeenCalled();
    setPassword.mockRejectedValue(new ApiError(401));
    await press(words.passwordSet);
    await vi.waitFor(() => expect(page.onSignedOut).toHaveBeenCalledOnce());
  });

  it('closes by its cancel button without a call', async () => {
    const { setPassword, onClose } = setup();

    await press(DICTIONARIES.en.parts.cancel);

    expect(onClose).toHaveBeenCalledOnce();
    expect(setPassword).not.toHaveBeenCalled();
  });

  it('on a phone is a sheet as tall as it is for the app’s own password and the shown one, and the whole screen for the typed side', async () => {
    const realMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
    try {
      setup();
      expect(screen.getByRole('dialog').closest('.mantine-Drawer-content')).not.toBeNull();

      await user.click(screen.getByRole('radio', { name: words.passwordTyped }));
      expect(screen.getByRole('dialog').closest('.mantine-Modal-content')).not.toBeNull();

      await user.click(screen.getByRole('radio', { name: words.passwordAuto }));
      await press(words.passwordSet);
      await screen.findByText(words.passwordOnce);
      expect(screen.getByRole('dialog').closest('.mantine-Drawer-content')).not.toBeNull();
    } finally {
      window.matchMedia = realMatchMedia;
    }
  });

  it('on a phone keeps the shown password through a press outside the sheet, a pull on its handle and Escape, and closes it only by Done', async () => {
    atWidth('phone');
    const { onClose } = setup();
    await press(words.passwordSet);
    await screen.findByText(words.passwordOnce);

    await user.click(document.querySelector('.mantine-Drawer-overlay')!);
    fireEvent.pointerDown(screen.getByTestId('picker-handle'), { clientY: 0 });
    fireEvent.pointerMove(screen.getByTestId('picker-handle'), { clientY: 100 });
    await user.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(words.passwordOnce)).toBeDefined();
    expect(screen.queryByRole('button', { name: DICTIONARIES.en.parts.close })).toBeNull();
    await press(DICTIONARIES.en.parts.done);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('on a phone still closes the sheet of the app’s own password by a press outside it', async () => {
    atWidth('phone');
    const { onClose } = setup();

    await user.click(document.querySelector('.mantine-Drawer-overlay')!);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('on a PC keeps the shown password through a click on the overlay and Escape, with no close X, and closes it by Done', async () => {
    const { onClose } = setup();
    await press(words.passwordSet);
    await screen.findByText(words.passwordOnce);

    await user.click(document.querySelector('.mantine-Modal-overlay')!);
    await user.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(words.passwordOnce)).toBeDefined();
    expect(screen.queryByRole('button', { name: DICTIONARIES.en.parts.close })).toBeNull();
    await press(DICTIONARIES.en.parts.done);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
