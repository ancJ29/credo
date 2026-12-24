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

  it('asks for a code, the company’s name and its owner’s full name, and says what a code may be', () => {
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);

    expect(screen.getByLabelText(labelled(words.code))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.companyName))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.ownerName))).toBeTruthy();
    expect(screen.getByText(words.codeHint)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sends what was typed', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(labelled(words.code)), 'minh-phat');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
  });

  it('waits while the service answers', () => {
    draw(<NewClient status="busy" onSubmit={vi.fn()} />);

    expect(screen.getByRole('button', { name: words.make }).hasAttribute('data-loading')).toBe(
      true,
    );
  });

  it('a failure says so and leaves the code unmarked', () => {
    draw(<NewClient status="failed" onSubmit={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toBe(words.failed);
    expect(screen.getByLabelText(labelled(words.code)).getAttribute('aria-invalid')).toBeNull();
  });

  it('a taken code says so and marks the code', () => {
    draw(<NewClient status="taken" onSubmit={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toBe(words.taken);
    expect(screen.getByLabelText(labelled(words.code)).getAttribute('aria-invalid')).toBe('true');
  });

  it('A code not in the form is refused on its field, saying the rule, and nothing is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(labelled(words.code)), '9 bad code');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(screen.getByText(words.codeInvalid)).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.code)).getAttribute('aria-invalid')).toBe('true');
    expect(
      screen.getByLabelText(labelled(words.companyName)).getAttribute('aria-invalid'),
    ).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('A name of spaces alone is refused on its field, and a fixed form is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(labelled(words.code)), 'minh-phat');
    await user.type(screen.getByLabelText(labelled(words.companyName)), '   ');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(screen.getByText(words.nameInvalid)).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.code)).getAttribute('aria-invalid')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(labelled(words.companyName)), ' Minh Phát ');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(screen.queryByText(words.nameInvalid)).toBeNull();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
  });

  it('A code typed in capitals or with spaces around it is lowered and trimmed before it is checked and sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(labelled(words.code)), '  Minh-PHAT ');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
  });

  it('An owner’s name of spaces alone is refused on its own field, and nothing is sent', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(labelled(words.code)), 'minh-phat');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), '   ');
    await userEvent.click(screen.getByRole('button', { name: words.make }));

    expect(screen.getByText(words.ownerNameInvalid)).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.ownerName)).getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(
      screen.getByLabelText(labelled(words.companyName)).getAttribute('aria-invalid'),
    ).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a group’s file read is sent with the form, said without pictures, and dropped when cleared', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" onSubmit={onSubmit} />);
    const text = settingsFileOf({ departments: [] }, 'mau');
    const make = () => userEvent.click(screen.getByRole('button', { name: words.make }));

    await user.type(screen.getByLabelText(labelled(words.code)), 'minh-phat');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
    await user.upload(fileBox(), new File([text], 'mau.json', { type: 'application/json' }));
    expect(await screen.findByText(words.groupFileNoPictures)).toBeTruthy();
    await make();

    expect(onSubmit).toHaveBeenLastCalledWith(
      'minh-phat',
      'Minh Phát',
      'Nguyễn Thị Hoa',
      undefined,
      text,
    );

    fireEvent.change(fileBox(), { target: { files: [] } });
    await make();

    expect(onSubmit).toHaveBeenLastCalledWith('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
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
    await user.type(screen.getByLabelText(labelled(words.code)), 'minh-phat');
    await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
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
      await userEvent.click(screen.getByRole('button', { name: words.make }));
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
