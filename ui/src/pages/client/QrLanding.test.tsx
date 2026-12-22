import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DICTIONARIES } from '../../i18n';
import { draw } from '../../../tests/render';
import { QrLanding } from './QrLanding';
import { SignIn } from '../SignIn';

const brand = { name: 'Minh Phát', logo: null };

/** What frames a door, in its order: the header, the ground, the card. */
const frameOf = (container: HTMLElement) => {
  const header = container.querySelector('header');
  return [
    header?.className,
    header?.getAttribute('style'),
    header?.nextElementSibling?.getAttribute('style'),
  ];
};

describe('the QR landing', () => {
  it('draws the same frame as the password sign-in, busy or refused', () => {
    const signIn = draw(<SignIn brand={brand} status="idle" onSubmit={vi.fn()} />);
    const expected = frameOf(signIn.container);
    cleanup();

    for (const status of ['busy', 'refused'] as const) {
      const { container } = draw(<QrLanding brand={brand} status={status} onPassword={vi.fn()} />);
      expect(frameOf(container), status).toEqual(expected);
      expect(screen.getByRole('heading', { level: 1 }).textContent, status).toBe('Minh Phát');
      expect(screen.getByRole('status'), status).toBeTruthy();
      cleanup();
    }
  });

  it('an invitation asks first: the company’s name in the title, the one button, and no person named', async () => {
    const onEnter = vi.fn();
    draw(
      <QrLanding brand={brand} kind="invite" status="ask" onEnter={onEnter} onPassword={vi.fn()} />,
      'vi',
    );

    expect(
      screen.getByText(DICTIONARIES.vi.inviteSignIn.title.replace('{{company}}', 'Minh Phát')),
    ).toBeTruthy();
    expect(screen.getByText(DICTIONARIES.vi.inviteSignIn.text).getAttribute('data-size')).toBe(
      'sm',
    );
    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.vi.inviteSignIn.enter }));
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('a refused invitation says it no longer works, to ask the sender, and leads to the password', async () => {
    const onPassword = vi.fn();
    draw(<QrLanding brand={brand} kind="invite" status="refused" onPassword={onPassword} />, 'vi');

    expect(screen.getByText(DICTIONARIES.vi.inviteSignIn.refusedTitle)).toBeTruthy();
    expect(screen.getByText(DICTIONARIES.vi.inviteSignIn.refusedText)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.vi.qrSignIn.password }));
    expect(onPassword).toHaveBeenCalledTimes(1);
  });
});
