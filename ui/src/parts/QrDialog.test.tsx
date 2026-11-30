import type { UserView } from '@credo/shared';
import { QR_MINUTES } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { QrDialog } from './QrDialog';

const en = DICTIONARIES.en;
const words = en.person;
const user = userEvent.setup({ delay: null });
const lan = { id: 'p1', name: 'Nguyễn Thị Lan', code: 'EMP-0001', shortName: 'Lan' };
const MINUTE = 60_000;

/** A reply whose code ends `ms` from now. */
const reply = (link: string, ms = QR_MINUTES * MINUTE) => ({
  link,
  expiresAt: Date.now() + ms,
});

const setup = (issueQr: ReturnType<typeof vi.fn>) => {
  const page = {
    api: { issueQr },
    user: { name: 'root', root: true, permissions: {} } satisfies UserView,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => '2026-11-29',
    shrink: vi.fn(),
  } as unknown as PageProps;
  const onClose = vi.fn();
  draw(<QrDialog page={page} person={lan} onClose={onClose} />);
  return { page, onClose };
};
const press = (name: string) => user.click(screen.getByRole('button', { name }));
const linkButton = () => screen.findByRole('button', { name: new RegExp(en.operator.copyLink) });

describe('QrDialog', () => {
  it('issues a code when it opens and shows, in order, the title, the line for the person, the code, the picture copy, how long it holds, the address copy and the new code; no steps, no address field, no countdown, no Done', async () => {
    const issueQr = vi.fn().mockResolvedValue(reply('/qr/one'));
    const { onClose } = setup(issueQr);

    expect(await screen.findByRole('img', { name: words.qrImage })).toBeDefined();
    expect(issueQr).toHaveBeenCalledExactlyOnceWith('p1');
    expect(screen.getByRole('dialog', { name: words.qrTitle })).toBeDefined();
    expect(screen.getByText(words.qrFor.replace('{{name}}', lan.name))).toBeDefined();
    expect(screen.getByText(words.qrOnce.replace('{{minutes}}', String(QR_MINUTES)))).toBeDefined();
    const order = [
      screen.getByRole('img', { name: words.qrImage }),
      screen.getByRole('button', { name: words.qrCopyImage }),
      screen.getByText(words.qrOnce.replace('{{minutes}}', String(QR_MINUTES))),
      await linkButton(),
      screen.getByRole('button', { name: words.qrNewConfirm }),
    ];
    order.slice(1).forEach((node, at) => {
      expect(
        order[at].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('button', { name: en.parts.done })).toBeNull();
    await user.click(screen.getByRole('button', { name: en.parts.close }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('copies the address and says it is copied', async () => {
    const written = vi.fn().mockResolvedValue(undefined);
    const user2 = userEvent.setup({ delay: null });
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(written);

    await user2.click(await linkButton());

    expect(written).toHaveBeenCalledWith(`${window.location.origin}/qr/one`);
    expect(await screen.findByText(en.operator.copied)).toBeDefined();
  });

  it('says the browser cannot copy a picture, where it has no ClipboardItem', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    await screen.findByRole('img', { name: words.qrImage });

    await press(words.qrCopyImage);

    expect((await screen.findByRole('alert')).textContent).toBe(words.qrCopyRefused);
    vi.unstubAllGlobals();
  });

  it('waits, drawing a loader, while the code is on its way', async () => {
    setup(vi.fn().mockReturnValue(new Promise(() => {})));

    expect(await screen.findByRole('button', { name: words.qrNewConfirm })).toBeDefined();
    expect(document.querySelector('.mantine-Loader-root')).not.toBeNull();
    expect(screen.queryByRole('img', { name: words.qrImage })).toBeNull();
  });

  it('asks before a new code while one is live, keeps the code on “Keep this one” and makes the new one on the ask’s yes', async () => {
    const issueQr = vi
      .fn()
      .mockResolvedValueOnce(reply('/qr/one'))
      .mockResolvedValueOnce(reply('/qr/two'));
    setup(issueQr);
    await linkButton();

    await press(words.qrNewConfirm);

    expect(screen.getByText(words.qrNewAsk)).toBeDefined();
    expect(issueQr).toHaveBeenCalledOnce();
    // the ask has its own two acts: the one new-code button is the ask's yes
    expect(screen.getAllByRole('button', { name: words.qrNewConfirm })).toHaveLength(1);
    await press(words.qrNewCancel);
    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
    await linkButton();
    expect(issueQr).toHaveBeenCalledOnce();

    await press(words.qrNewConfirm);
    await press(words.qrNewConfirm);

    await vi.waitFor(() => expect(issueQr).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
  });

  it('draws a code whose time is up faded, with the ended words, and a new one is made at once, with no ask', async () => {
    const issueQr = vi
      .fn()
      .mockResolvedValueOnce(reply('/qr/one', -1_000))
      .mockResolvedValueOnce(reply('/qr/two'));
    setup(issueQr);

    expect(await screen.findByText(words.qrExpired)).toBeDefined();
    const faded = await vi.waitFor(() => {
      const image = screen.getByRole('img', { name: words.qrImage });
      const box = image.parentElement!;
      expect(box.getAttribute('style') ?? '').toContain('opacity: 0.3');
      return box;
    });
    expect(faded).toBeDefined();

    await press(words.qrNewConfirm);

    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
    await vi.waitFor(() => expect(issueQr).toHaveBeenCalledTimes(2));
    // the new code is drawn live
    await vi.waitFor(() => expect(screen.queryByText(words.qrExpired)).toBeNull());
    expect(
      screen.getByRole('img', { name: words.qrImage }).parentElement!.getAttribute('style') ?? '',
    ).toContain('opacity: 1');
  });

  it('says a failure in the dialog with no code drawn, and “Make a new code” tries again', async () => {
    const issueQr = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValueOnce(reply('/qr/one'));
    setup(issueQr);

    expect((await screen.findByRole('alert')).textContent).toBe(words.qrFailed);
    expect(screen.queryByRole('img', { name: words.qrImage })).toBeNull();
    expect(document.querySelector('.mantine-Loader-root')).toBeNull();

    await press(words.qrNewConfirm);

    expect(await screen.findByRole('img', { name: words.qrImage })).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('leaves a 401 to the app, which signs the person out', async () => {
    const { page } = setup(vi.fn().mockRejectedValue(new ApiError(401)));

    await vi.waitFor(() => expect(page.onSignedOut).toHaveBeenCalledOnce());
  });
});
