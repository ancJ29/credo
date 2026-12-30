import type { UserView } from '@credo/shared';
import { QR_MINUTES } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError, type OwnQrResult } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { OwnQrDialog } from './OwnQrDialog';

const en = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

const issued = (
  secret: string,
  { ms = QR_MINUTES * 60_000, replaced }: { ms?: number; replaced?: true } = {},
): OwnQrResult => ({
  kind: 'issued',
  reply: { link: `/login?client-code=c&qr=a.${secret}`, expiresAt: Date.now() + ms, replaced },
});

const setup = (...answers: (OwnQrResult | Error)[]) => {
  const issueOwnQr = vi.fn((_current: string): Promise<OwnQrResult> => {
    const answer = answers.shift()!;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  const page = {
    api: { issueOwnQr },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
  } as unknown as PageProps;
  const onClose = vi.fn();
  draw(<OwnQrDialog page={page} name="Nguyễn Thị Hoa" onClose={onClose} />);
  return { issueOwnQr, onClose };
};
const box = () =>
  screen.getByLabelText(new RegExp(`^${en.ownPassword.current}`), { selector: 'input' });
const press = (name: string) => user.click(screen.getByRole('button', { name }));
const type = async (text: string) => await user.type(box(), `${text}{Enter}`);

describe('the root’s own QR code', () => {
  it('asks for the password first, says what is wrong by the box and keeps what was typed', async () => {
    const { issueOwnQr, onClose } = setup(
      { kind: 'wrong' },
      { kind: 'wait', seconds: 30 },
      new ApiError(403),
      new ApiError(null),
    );

    await press(en.user.qrMake);
    expect(screen.getByText(en.ownPassword.currentEmpty)).toBeTruthy();
    expect(issueOwnQr).not.toHaveBeenCalled();

    await type('secret');
    expect(await screen.findByText(en.ownPassword.wrong)).toBeTruthy();
    expect((box() as HTMLInputElement).value).toBe('secret');

    await press(en.user.qrMake);
    expect(await screen.findByText(/30 seconds/)).toBeTruthy();

    // the switch turned off meanwhile and the service away read the same, never as a wrong password
    for (let n = 0; n < 2; n++) {
      await press(en.user.qrMake);
      expect(await screen.findByText(en.person.qrFailed)).toBeTruthy();
      expect(screen.queryByText(en.ownPassword.wrong)).toBeNull();
    }
    await press(en.parts.cancel);
    expect(onClose).toHaveBeenCalled();
  });

  it('draws the code with whose account it opens, and forgets the password as it does', async () => {
    const { issueOwnQr } = setup(
      { kind: 'wrong' },
      issued('one'),
      issued('two', { replaced: true }),
    );

    await type('secret');
    expect(await screen.findByText(en.ownPassword.wrong)).toBeTruthy();
    expect((box() as HTMLInputElement).value).toBe('secret');
    await press(en.user.qrMake);
    expect(await screen.findByText(en.user.qrYours)).toBeTruthy();
    expect(screen.getByRole('img', { name: en.person.qrImage })).toBeTruthy();

    // a new code while one is live is asked for first, then asks for the password anew, nothing made yet
    await press(en.person.qrNewConfirm);
    await press(en.person.qrNewConfirm);
    expect((box() as HTMLInputElement).value).toBe('');
    await press(en.user.qrMake);
    expect(screen.getByText(en.ownPassword.currentEmpty)).toBeTruthy();
    expect(issueOwnQr.mock.calls).toEqual([['secret'], ['secret']]);

    await type('again');
    expect(await screen.findByText(en.user.qrYours)).toBeTruthy();
    expect(issueOwnQr).toHaveBeenLastCalledWith('again');
    // nothing was sent to anybody, so no word of the code this one took the place of
    expect(screen.queryByText(en.person.signInReplaced)).toBeNull();
  });

  it('drops the line of whose account once the code’s time is up', async () => {
    setup(issued('one', { ms: 0 }));

    await type('secret');

    expect(await screen.findByText(en.person.qrExpired)).toBeTruthy();
    expect(screen.queryByText(en.user.qrYours)).toBeNull();
  });
});
