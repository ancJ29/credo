import { INVITE_DAYS, type UserView } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { InviteDialog, type InviteAdded } from './InviteDialog';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const tuan = { id: 'p1', name: 'Nguyễn Văn Tuấn', code: 'EMP-0001', shortName: undefined };
const LINK = '/login?invite=p1.secret-secret-secret&client-code=hoa-phat';
const ADDRESS = `http://localhost:3000${LINK}`;
const SENTENCE = words.invite.text
  .replace('{{name}}', 'Tuấn')
  .replace('{{company}}', 'Vật liệu Hoa Phát Đạt');
const MESSAGE = `${SENTENCE}\n${ADDRESS}`;

function setup(
  issueInvite = vi.fn(() => Promise.resolve({ link: LINK, expiresAt: Date.now() + 1000 })),
  added?: InviteAdded,
  person: typeof tuan = tuan,
) {
  const page = {
    api: { issueInvite },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    company: 'Vật liệu Hoa Phát Đạt',
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-12-13',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const onClose = vi.fn();
  draw(<InviteDialog page={page} person={person} added={added} onClose={onClose} />, 'vi');
  return { page, onClose, issueInvite };
}
const box = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message });
const button = (name: string) => screen.findByRole('button', { name });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
});

const withShare = (share: ReturnType<typeof vi.fn>) =>
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
const withClipboard = (writeText: ReturnType<typeof vi.fn> | undefined) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });

describe('InviteDialog', () => {
  it('makes the link as it opens and holds the message in a read-only box, with the line on its life and the other sign-ins', async () => {
    const { issueInvite } = setup();

    const message = await box();

    expect(issueInvite).toHaveBeenCalledTimes(1);
    expect(issueInvite).toHaveBeenCalledWith('p1');
    expect(message.readOnly).toBe(true);
    expect(message.value).toBe(MESSAGE);
    expect(screen.getByRole('dialog', { name: /Gửi thông tin đăng nhập cho Tuấn/ })).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`${words.invite.once.replace('{{days}}', String(INVITE_DAYS))}`)),
    ).toBeTruthy();
    expect(screen.getByText(/sẽ bị đăng xuất khỏi các thiết bị khác/)).toBeTruthy();
  });

  it('says the life of the link in the note block, as every note is drawn', async () => {
    setup();
    await box();
    expect(within(screen.getByTestId('note-block')).getByText(/sẽ bị đăng xuất/)).toBeTruthy();
  });

  it('invites a person not named yet as "you", never by the code, which greets nobody', async () => {
    setup(undefined, undefined, { ...tuan, name: 'EMP-0001' });

    const message = await box();

    expect(message.value).toBe(
      `${words.staffNames.inviteUnnamed.replace('{{company}}', 'Vật liệu Hoa Phát Đạt')}\n${ADDRESS}`,
    );
    expect(message.value).toContain('Mời bạn vào ứng dụng của');
    expect(message.value).not.toContain('EMP-0001');
  });

  it('invites a person not named yet with no company named where the page is given none', async () => {
    const issueInvite = vi.fn(() => Promise.resolve({ link: LINK, expiresAt: 1 }));
    const page = {
      api: { issueInvite },
      user: { name: 'root', root: true, permissions: {} } satisfies UserView,
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    draw(
      <InviteDialog page={page} person={{ ...tuan, name: 'EMP-0001' }} onClose={vi.fn()} />,
      'vi',
    );

    expect((await box()).value).toContain('Mời bạn vào ứng dụng của');
  });

  it('names no company where the page is given none', async () => {
    const issueInvite = vi.fn(() => Promise.resolve({ link: LINK, expiresAt: 1 }));
    const page = {
      api: { issueInvite },
      user: { name: 'root', root: true, permissions: {} } satisfies UserView,
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    draw(<InviteDialog page={page} person={tuan} onClose={vi.fn()} />, 'vi');

    expect((await box()).value).toBe(
      `${SENTENCE.replace('Vật liệu Hoa Phát Đạt', '')}\n${ADDRESS}`,
    );
  });

  it('calls the share sheet inside the press, with the sentence as the text and the link as the url', async () => {
    const share = vi.fn(() => Promise.resolve());
    withShare(share);
    setup();
    await box();

    await user.click(await button(words.invite.send));

    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ text: SENTENCE, url: ADDRESS });
    // the copy is the quiet act beside it
    expect(await button(words.invite.copy)).toBeTruthy();
  });

  it('says nothing when the share sheet is closed, and points to the copy for any other failure', async () => {
    const share = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('closed', 'AbortError'))
      .mockRejectedValueOnce(new Error('no app'));
    withShare(share);
    setup();
    await box();

    await user.click(await button(words.invite.send));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(words.invite.sendFailed)).toBeNull();

    await user.click(await button(words.invite.send));
    expect(await screen.findByText(words.invite.sendFailed)).toBeTruthy();
  });

  it('with no share sheet (a plain http address), the copy is the main button and it copies the message', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    withClipboard(writeText);
    setup();
    await box();

    expect(screen.queryByRole('button', { name: words.invite.send })).toBeNull();
    await user.click(await button(words.invite.copy));

    expect(writeText).toHaveBeenCalledWith(MESSAGE);
    expect(await button(words.operator.copied)).toBeTruthy();
    // a moment later it says the act again
    expect(
      await screen.findByRole('button', { name: words.invite.copy }, { timeout: 4000 }),
    ).toBeTruthy();
  });

  it('a press on the box selects the whole message', async () => {
    setup();
    const message = await box();
    const select = vi.spyOn(message, 'select');

    await user.click(message);

    expect(select).toHaveBeenCalled();
  });

  it('where the browser cannot copy either, the message is selected for the hand', async () => {
    withClipboard(undefined);
    const exec = vi.fn(() => false);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    setup();
    const message = await box();
    const select = vi.spyOn(message, 'select');

    await user.click(await button(words.invite.copy));

    expect(select).toHaveBeenCalled();
    expect(exec).toHaveBeenCalledWith('copy');
    expect(screen.queryByText(words.operator.copied)).toBeNull();
  });

  it('a copy the clipboard refuses falls back to selecting, and said copied when the old way copies', async () => {
    withClipboard(vi.fn(() => Promise.reject(new Error('denied'))));
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => true),
      configurable: true,
    });
    setup();
    await box();

    await user.click(await button(words.invite.copy));

    expect(await button(words.operator.copied)).toBeTruthy();
  });

  it('says it could not make the invitation, and offers no message', async () => {
    setup(vi.fn(() => Promise.reject(new ApiError(500))));

    expect(await screen.findByText(words.invite.failed)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.invite.message })).toBeNull();
  });

  it('after an add it says the person is added, keeps the password sign-in in a fold, and adds another beside the act', async () => {
    const onClick = vi.fn();
    setup(undefined, {
      signInName: 'emp-0001',
      password: 'Aa1!aaaa',
      next: { label: words.addPerson.another, onClick },
    });
    await box();

    expect(screen.getByRole('dialog', { name: /Đã thêm Tuấn/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(words.invite.byPassword) })).toBeTruthy();
    expect(screen.queryByText(/sẽ bị đăng xuất khỏi các thiết bị khác/)).toBeNull();
    await user.click(await button(words.addPerson.another));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('draws the caller’s next act in place of "add another", and no fold where there is no password', async () => {
    const onClick = vi.fn();
    setup(undefined, {
      signInName: 'emp-0001',
      password: null,
      next: { label: words.orders.toOrder, onClick },
    });
    await box();

    expect(screen.queryByRole('button', { name: words.addPerson.another })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(words.invite.byPassword) })).toBeNull();
    await user.click(await button(words.orders.toOrder));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'offers "Thử lại" as its main act where the invitation could not be made (the share sheet %s), and the press makes it again',
    async (shared) => {
      if (shared) withShare(vi.fn());
      const issueInvite = vi
        .fn()
        .mockRejectedValueOnce(new ApiError(500))
        .mockResolvedValue({ link: LINK, expiresAt: 1 });
      setup(issueInvite, {
        signInName: 'emp-0001',
        password: 'Aa1!aaaa',
        next: { label: words.orders.toOrder, onClick: vi.fn() },
      });
      await screen.findByText(words.invite.failed);

      expect(screen.queryByRole('button', { name: words.invite.send })).toBeNull();
      expect(screen.queryByRole('button', { name: words.invite.copy })).toBeNull();
      expect(screen.getByRole('button', { name: words.orders.toOrder })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.common.retry }));

      expect((await box()).value).toBe(MESSAGE);
      expect(issueInvite).toHaveBeenCalledTimes(2);
    },
  );

  it('warns that the old way in is gone where the invitation replaced one', async () => {
    setup(
      vi.fn(() =>
        Promise.resolve({ link: LINK, expiresAt: Date.now() + 1000, replaced: true as const }),
      ),
    );

    expect(await screen.findByText(words.person.signInReplaced)).toBeTruthy();
  });
});
