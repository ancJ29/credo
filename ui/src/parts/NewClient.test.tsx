import { DEMO_CONFIG } from '@credo/shared/demo';
import { SETTINGS_FILE_MAX_BYTES, settingsFileOf } from '@credo/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { WIDTHS } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import { NewClient } from './NewClient';

const user = userEvent.setup({ delay: null });

/** The most width the nearest box around it allows, as the app writes it (`WIDTHS` in rem). */
const widest = (from: HTMLElement) =>
  from.closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth;

const words = DICTIONARIES.en.operator;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const fileBox = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

const box = (word: string) => screen.getByLabelText<HTMLInputElement>(labelled(word));
const make = () => user.click(screen.getByRole('button', { name: words.make }));
/** The code's box, opened by the press where the name's own code stands. */
const openCode = () => user.click(screen.getByRole('button', { name: words.codeEdit }));
const PHONE = '0903123456';

/** The three boxes every company needs; the code is made from the name. */
async function fill(name = 'Minh Phát', owner = 'Nguyễn Thị Hoa') {
  await user.type(box(words.companyName), name);
  await user.type(box(words.ownerPhone), PHONE);
  await user.type(box(words.ownerName), owner);
}
/** What a filled form sends: the code, the name, the owner, the box, the file and the phone. */
const SENT = ['minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa', undefined, undefined, PHONE] as const;

describe('NewClient', () => {
  it('has a way back to the list above its title', () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);

    expect(
      screen.getByRole('link', { name: DICTIONARIES.en.nav.clients }).getAttribute('href'),
    ).toBe('/operator/clients');
  });

  it('holds its form in a column of the settings’ width, not the page’s', () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);

    expect(widest(screen.getByRole('button', { name: words.make }))).toContain(
      `${WIDTHS.column / 16}rem `,
    );
  });

  it('ends the form with “Cancel” back to the list and then the main act', () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);

    const cancel = screen.getByRole('link', { name: DICTIONARIES.en.parts.cancel });
    const main = screen.getByRole('button', { name: words.make });
    expect(cancel.getAttribute('href')).toBe('/operator/clients');
    expect(cancel.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('asks for the company’s name, its owner’s phone and full name, and reads the address made from the name before the press', async () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);

    expect(box(words.companyName)).toBeTruthy();
    expect(box(words.ownerPhone)).toBeTruthy();
    expect(box(words.ownerName)).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.code))).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    await user.type(box(words.companyName), 'Minh Phát');

    expect(screen.getByText(`${window.location.origin}/login?client-code=minh-phat`)).toBeTruthy();
    expect(screen.getByText(words.codeOnce)).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.code))).toBeNull();
  });

  it('sends what was typed, the code made from the name', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await fill();
    await make();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(...SENT);
  });

  it('a code already held is passed over for the next free one, said, and that one is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" held={['minh-phat']} onSubmit={onSubmit} />);

    await fill();
    expect(screen.getByText(words.codeHeld.replace('{{code}}', 'minh-phat'))).toBeTruthy();
    await make();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('minh-phat-2', ...SENT.slice(1));
  });

  it('a name with no Latin letter opens an empty code box that says why', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await fill('商店');

    expect(box(words.code).value).toBe('');
    expect(screen.getByText(words.codeNoLetter)).toBeTruthy();
    await make();
    expect(screen.getByText(words.codeShort)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('the code typed by hand stands, whatever the name becomes after', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await fill();
    await openCode();
    expect(document.activeElement).toBe(box(words.code));
    await user.clear(box(words.code));
    await user.type(box(words.code), 'hoa-moc');

    await user.type(box(words.companyName), ' Sài Gòn');
    await make();

    expect(box(words.code).value).toBe('hoa-moc');
    expect(onSubmit.mock.calls[0][0]).toBe('hoa-moc');
  });

  it('a phone left empty or half typed is refused on its box, and nothing is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await user.type(box(words.companyName), 'Minh Phát');
    await user.type(box(words.ownerName), 'Nguyễn Thị Hoa');

    await make();
    expect(screen.getByText(DICTIONARIES.en.phone.invalid)).toBeTruthy();
    await user.type(box(words.ownerPhone), '090');
    await make();

    expect(screen.getByText(DICTIONARIES.en.phone.invalid)).toBeTruthy();
    expect(box(words.ownerPhone).getAttribute('aria-invalid')).toBe('true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says the companies a typed phone already opens, or that it could not tell', () => {
    const { rerender } = draw(<NewClient status="idle" onSubmit={vi.fn()} />);
    expect(screen.queryByText(words.phoneUnchecked)).toBeNull();

    rerender(
      <NewClient
        status="idle"
        found={{ companies: [{ code: 'hoa-moc', name: 'Hoa Mộc' }], whole: true }}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByText(words.phoneHas.replace('{{names}}', 'Hoa Mộc'))).toBeTruthy();

    rerender(
      <NewClient status="idle" found={{ companies: [], whole: false }} onSubmit={vi.fn()} />,
    );
    expect(screen.getByText(words.phoneUnchecked)).toBeTruthy();
    rerender(<NewClient status="idle" found="failed" onSubmit={vi.fn()} />);
    expect(screen.getByText(words.phoneUnchecked)).toBeTruthy();
  });

  it('waits while the service answers', () => {
    draw(<NewClient status="busy" onSubmit={vi.fn()} />);

    expect(screen.getByRole('button', { name: words.make }).hasAttribute('data-loading')).toBe(
      true,
    );
  });

  it('a failure says so and leaves the code unmarked', async () => {
    draw(<NewClient status="failed" onSubmit={vi.fn()} />);
    await user.type(box(words.companyName), 'Minh Phát');
    await openCode();

    expect(screen.getByRole('alert').textContent).toBe(words.failed);
    expect(box(words.code).getAttribute('aria-invalid')).toBeNull();
  });

  it('a taken code typed by hand marks the box, offers a free one and sends nothing until it is used', async () => {
    const onSubmit = vi.fn();
    const { rerender } = draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await fill();
    await openCode();

    rerender(<NewClient status="taken" refused={['minh-phat']} onSubmit={onSubmit} />);

    expect(screen.getByText(words.codeHeld.replace('{{code}}', 'minh-phat'))).toBeTruthy();
    expect(box(words.code).getAttribute('aria-invalid')).toBe('true');
    await make();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: words.codeUse.replace('{{code}}', 'minh-phat-2') }),
    );
    await make();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('minh-phat-2', ...SENT.slice(1));
  });

  it('a code of the name’s own the server refused moves on by itself, and says so', async () => {
    const { rerender } = draw(<NewClient status="idle" onSubmit={vi.fn()} />);
    await fill();

    rerender(<NewClient status="taken" refused={['minh-phat']} onSubmit={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toBe(
      words.codeMoved.replace('{{code}}', 'minh-phat'),
    );
    expect(
      screen.getByText(`${window.location.origin}/login?client-code=minh-phat-2`),
    ).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.code))).toBeNull();
  });

  it('A code not in the form is refused on its field, saying the rule, and nothing is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await fill();
    await openCode();
    await user.clear(box(words.code));
    await user.type(box(words.code), '9 bad code');

    await make();

    expect(screen.getByText(words.codeLetterFirst)).toBeTruthy();
    expect(box(words.code).getAttribute('aria-invalid')).toBe('true');
    expect(box(words.companyName).getAttribute('aria-invalid')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('A name of spaces alone is refused on its field, and a fixed form is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await fill('   ');
    await make();

    expect(screen.getByText(words.nameInvalid)).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.code))).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(box(words.companyName), ' Minh Phát ');
    await make();

    expect(screen.queryByText(words.nameInvalid)).toBeNull();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(...SENT);
  });

  it('A code typed in capitals or with spaces around it is lowered and trimmed before it is checked and sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await fill();
    await openCode();
    await user.clear(box(words.code));
    await user.type(box(words.code), '  Minh-PHAT ');

    await make();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(...SENT);
  });

  it('An owner’s name of spaces alone is refused on its own field, and nothing is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await fill('Minh Phát', '   ');
    await make();

    expect(screen.getByText(words.ownerNameInvalid)).toBeTruthy();
    expect(box(words.ownerName).getAttribute('aria-invalid')).toBe('true');
    expect(box(words.companyName).getAttribute('aria-invalid')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a group’s file read is sent with the form, said without pictures, and dropped when cleared', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    const text = settingsFileOf({ departments: [] }, 'mau');

    await fill();
    await user.upload(fileBox(), new File([text], 'mau.json', { type: 'application/json' }));
    expect(await screen.findByText(words.groupFileNoPictures)).toBeTruthy();
    await make();

    expect(onSubmit).toHaveBeenLastCalledWith(...SENT.slice(0, 4), text, PHONE);

    fireEvent.change(fileBox(), { target: { files: [] } });
    await make();

    expect(onSubmit).toHaveBeenLastCalledWith(...SENT);
  });

  it('says which of stock and reconciliation the new company starts without, where the file names no choice', async () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);
    const settings = DICTIONARIES.en.settings.group;
    const off = (...parts: string[]) => words.groupFileOff.replace('{{parts}}', parts.join(', '));
    const chosen = (text: string) =>
      user.upload(fileBox(), new File([text], 'mau.json', { type: 'application/json' }));
    const said = (stock: object) =>
      settingsFileOf({ settings: { ...DEMO_CONFIG, ...stock } }, 'mau');

    await chosen(settingsFileOf({ departments: [] }, 'mau'));
    expect(await screen.findByText(off(settings.stock.name, settings.reconcile.name))).toBeTruthy();
    await chosen(said({ stock: true, reconcile: undefined }));
    expect(await screen.findByText(off(settings.reconcile.name))).toBeTruthy();
    await chosen(said({ stock: true, reconcile: false }));
    await waitFor(() => expect(screen.queryByText(/says nothing of/)).toBeNull());
  });

  it('a group’s file refused is told at once, and nothing is sent while it stays', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    await fill();
    const file = DICTIONARIES.en.settings.file;

    for (const [text, said] of [
      ['{', file.notJson],
      [
        settingsFileOf({ presses: { 'order/cancelled': ['Kho'] } }, 'mau'),
        file.pressDepartment
          .replace('{{name}}', 'Kho')
          .replace('{{step}}', 'Cancelled (order/cancelled)'),
      ],
    ]) {
      await user.upload(fileBox(), new File([text], 'mau.json', { type: 'application/json' }));
      expect(await screen.findByText(said)).toBeTruthy();
      await make();
    }

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a file over the bound is refused unread, and a read overtaken by another choice is dropped', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    const chosen = (text: string) =>
      fireEvent.change(fileBox(), { target: { files: [new File([text], 'mau.json')] } });

    chosen('x'.repeat(SETTINGS_FILE_MAX_BYTES + 1));
    expect(
      await screen.findByText(DICTIONARIES.en.settings.file.tooBig.replace('{{max}}', '256')),
    ).toBeTruthy();

    chosen('{');
    chosen(settingsFileOf({}, 'mau'));
    expect(await screen.findByText(words.groupFileNoPictures)).toBeTruthy();
    expect(screen.queryByText(DICTIONARIES.en.settings.file.notJson)).toBeNull();
  });
});
