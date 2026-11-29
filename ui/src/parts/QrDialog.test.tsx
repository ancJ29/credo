import type { UserView } from '@credo/shared';
import { QR_MINUTES } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { ApiError } from '../api';
import { TONES } from '../design-system/tokens';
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
const linkField = async () => (await screen.findByLabelText<HTMLInputElement>(words.qrLink)).value;

describe('QrDialog', () => {
  it('issues a code when it opens: the code, its link to copy, the time left in minutes and the two steps, by the person’s short name', async () => {
    const issueQr = vi.fn().mockResolvedValue(reply('/qr/one'));
    const { onClose } = setup(issueQr);

    expect(await screen.findByRole('img', { name: words.qrImage })).toBeDefined();
    expect(issueQr).toHaveBeenCalledExactlyOnceWith('p1');
    expect(await linkField()).toBe(`${window.location.origin}/qr/one`);
    expect(screen.getByRole('dialog', { name: /Nguyễn Thị Lan · EMP-0001/ })).toBeDefined();
    expect(screen.getByText(en.parts.countdownMinutes.replace('{{count}}', '15'))).toBeDefined();
    const steps = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(steps).toEqual([
      words.qrStepOpen.replace('{{name}}', 'Lan').replace('{{button}}', en.qrScan.button),
      words.qrStepScan.replace('{{minutes}}', String(QR_MINUTES)),
    ]);
    expect(screen.getByRole('button', { name: new RegExp(en.operator.copyLink) })).toBeDefined();
    await press(en.parts.done);
    expect(onClose).toHaveBeenCalledOnce();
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
    await linkField();

    await press(words.qrNewConfirm);

    expect(screen.getByText(words.qrNewAsk)).toBeDefined();
    expect(issueQr).toHaveBeenCalledOnce();
    // the ask has its own two acts, and “Done” is not among them
    expect(screen.queryByRole('button', { name: en.parts.done })).toBeNull();
    await press(words.qrNewCancel);
    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
    expect(await linkField()).toBe(`${window.location.origin}/qr/one`);
    expect(issueQr).toHaveBeenCalledOnce();

    await press(words.qrNewConfirm);
    await press(words.qrNewConfirm);

    expect(await screen.findByDisplayValue(`${window.location.origin}/qr/two`)).toBeDefined();
    expect(issueQr).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
  });

  it('reads by the second and in the warning tone in the last two minutes', async () => {
    setup(vi.fn().mockResolvedValue(reply('/qr/one', 90_000)));

    const left = await screen.findByText(/^\d\d:\d\d left$/);

    expect(left.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.warning}-`);
  });

  it('draws a code whose time is up faded, with the ended words, and a new one is made at once, with no ask', async () => {
    const issueQr = vi
      .fn()
      .mockResolvedValueOnce(reply('/qr/one', -1_000))
      .mockResolvedValueOnce(reply('/qr/two'));
    setup(issueQr);

    expect(await screen.findByText(words.qrEnded)).toBeDefined();
    const faded = await vi.waitFor(() => {
      const image = screen.getByRole('img', { name: words.qrImage });
      const box = image.parentElement!;
      expect(box.getAttribute('style') ?? '').toContain('opacity: 0.3');
      return box;
    });
    expect(faded).toBeDefined();

    await press(words.qrNewConfirm);

    expect(screen.queryByText(words.qrNewAsk)).toBeNull();
    expect(await screen.findByDisplayValue(`${window.location.origin}/qr/two`)).toBeDefined();
    expect(issueQr).toHaveBeenCalledTimes(2);
    // the new code is drawn live
    expect(screen.queryByText(words.qrEnded)).toBeNull();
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
