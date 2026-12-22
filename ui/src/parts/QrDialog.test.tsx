import type { UserView } from '@credo/shared';
import { QR_MINUTES } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

/** The browser's picture copy, which jsdom lacks: a ClipboardItem that holds the promise it is given, a clipboard whose write waits for that promise, and an Image and a canvas that draw at once. `blob` is what the canvas gives back, `loads` whether the Image loads. */
const pictureBrowser = ({ blob = new Blob(['png']), loads = true, context = true } = {}) => {
  const write = vi.fn(async (items: { picture: Promise<Blob> }[]) => {
    await items[0].picture;
  });
  vi.stubGlobal(
    'ClipboardItem',
    class {
      picture: Promise<Blob>;
      constructor(parts: Record<string, Promise<Blob>>) {
        this.picture = parts['image/png'];
      }
    },
  );
  vi.spyOn(navigator.clipboard, 'write').mockImplementation(write as never);
  URL.createObjectURL = vi.fn(() => 'blob:code');
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal(
    'Image',
    class {
      onload: () => void = () => {};
      onerror: () => void = () => {};
      set src(_: string) {
        queueMicrotask(() => (loads ? this.onload() : this.onerror()));
      }
    },
  );
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() =>
    context ? { drawImage } : null) as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(blob));
  return { write, drawImage };
};

describe('QrDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('issues a code when it opens and shows, in order, the title, the line for the person, the code, the picture copy, how long it holds, the address copy and the new code; no steps, no address field, no countdown, no Done', async () => {
    const issueQr = vi.fn().mockResolvedValue(reply('/qr/one'));
    const { onClose } = setup(issueQr);

    expect(await screen.findByRole('img', { name: words.qrImage })).toBeDefined();
    expect(issueQr).toHaveBeenCalledExactlyOnceWith('p1');
    expect(screen.getByRole('dialog', { name: new RegExp(words.qrTitle) })).toBeDefined();
    expect(screen.getByText(`${lan.name} · ${lan.code}`)).toBeDefined();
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

  it('says how long the code holds in the note block, as every note is drawn', async () => {
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    await screen.findByRole('img', { name: words.qrImage });
    expect(
      within(screen.getByTestId('note-block')).getByText(
        words.qrOnce.replace('{{minutes}}', String(QR_MINUTES)),
      ),
    ).toBeTruthy();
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

  it('copies the code as a picture, says it is copied for a moment, then the button is as it was', async () => {
    const { write, drawImage } = pictureBrowser();
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    await screen.findByRole('img', { name: words.qrImage });

    await press(words.qrCopyImage);

    expect(await screen.findByRole('button', { name: en.operator.copied })).toBeDefined();
    expect(write).toHaveBeenCalledOnce();
    expect(drawImage).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(
      () => expect(screen.getByRole('button', { name: words.qrCopyImage })).toBeDefined(),
      {
        timeout: 4000,
      },
    );
  });

  it('copies the picture also where the canvas gives no drawing surface', async () => {
    const { write, drawImage } = pictureBrowser({ context: false });
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    await screen.findByRole('img', { name: words.qrImage });

    await press(words.qrCopyImage);

    expect(await screen.findByRole('button', { name: en.operator.copied })).toBeDefined();
    expect(write).toHaveBeenCalledOnce();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('says the browser refused the picture when the canvas gives no picture, or the code cannot be loaded as one, or the clipboard says no; a new try clears the words', async () => {
    for (const lack of [{ blob: null as never }, { loads: false }]) {
      pictureBrowser(lack);
      const { unmount } = draw(
        <QrDialog
          page={
            {
              api: { issueQr: vi.fn().mockResolvedValue(reply('/qr/one')) },
              user: { name: 'root', root: true, permissions: {} },
              onSignedOut: vi.fn(),
              onForbidden: vi.fn(),
              today: () => '2026-11-29',
              shrink: vi.fn(),
            } as unknown as PageProps
          }
          person={lan}
          onClose={vi.fn()}
        />,
      );
      await screen.findByRole('img', { name: words.qrImage });
      await press(words.qrCopyImage);
      expect((await screen.findByRole('alert')).textContent).toBe(words.qrCopyRefused);
      unmount();
      vi.restoreAllMocks();
    }
    const { write } = pictureBrowser();
    write.mockRejectedValueOnce(new Error('denied'));
    setup(vi.fn().mockResolvedValue(reply('/qr/one')));
    await screen.findByRole('img', { name: words.qrImage });
    await press(words.qrCopyImage);
    expect((await screen.findByRole('alert')).textContent).toBe(words.qrCopyRefused);

    await press(words.qrCopyImage);
    expect(await screen.findByRole('button', { name: en.operator.copied })).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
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
