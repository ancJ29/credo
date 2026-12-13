import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { TOKENS, TYPE } from '../../design-system/tokens';
import { CopyCard, CopyText } from './CopyText';

const words = DICTIONARIES.en.operator;
const VALUE = 'https://an-phat.example/login';

describe('CopyText', () => {
  it('the button copies its value and says the copied word, alone', async () => {
    draw(<CopyText value={VALUE} label={words.copy} about="Sign-in link" />);
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: `${words.copy}: Sign-in link` }));

    expect(copied).toHaveBeenCalledOnce();
    expect(copied).toHaveBeenLastCalledWith(VALUE);
    expect(screen.getByRole('button', { name: `${words.copied}: Sign-in link` })).toBeDefined();
  });

  it('given a field, the value shows read-only in the code face beside the button', async () => {
    draw(<CopyText value={VALUE} label={words.copy} about="Sign-in link" field="Link" />);
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Link' });
    expect(input.value).toBe(VALUE);
    // a textarea that grows, so a long value wraps whole under itself and is never cut
    expect(input.tagName).toBe('TEXTAREA');
    expect(input.readOnly).toBe(true);
    expect(input.style.fontFamily).toBe(TOKENS.codeFace.fontFamily);
    const button = screen.getByRole('button', { name: `${words.copy}: Sign-in link` });
    // Beside the field, in a row of its own, never inside the field's frame, where a fixed width cut its word.
    expect(input.parentElement?.contains(button)).toBe(false);
    expect(button.closest('div')?.parentElement?.contains(input)).toBe(true);

    await user.click(button);
    expect(copied).toHaveBeenLastCalledWith(VALUE);
    expect(screen.getByRole('button', { name: `${words.copied}: Sign-in link` })).toBeDefined();
  });

  it('shows the value large and semibold in the code face, the act at the row’s end', () => {
    draw(<CopyText value={VALUE} label={words.copy} about="Sign-in link" field="Link" />);

    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Link' });
    expect(input.style.fontSize).toBe(`var(--mantine-font-size-${TYPE.credential.size})`);
    expect(input.style.fontWeight).toBe(String(TYPE.credential.fw));
    const row = input.closest('.mantine-Group-root')!;
    expect(row.lastElementChild!.contains(screen.getByRole('button'))).toBe(true);
  });

  it('draws several values as one card, a row each with its own act', async () => {
    draw(
      <CopyCard
        rows={[
          { value: 'EMP-0001', label: words.copy, about: 'Name', field: 'Sign-in name' },
          { value: 'Lan-7429-Kho!', label: words.copy, about: 'Password', field: 'Password' },
        ]}
      />,
    );
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    const first = screen.getByRole('textbox', { name: 'Sign-in name' });
    const second = screen.getByRole('textbox', { name: 'Password' });
    expect(first.closest('.mantine-Group-root')!.parentElement).toBe(
      second.closest('.mantine-Group-root')!.parentElement,
    );
    await user.click(screen.getByRole('button', { name: `${words.copy}: Password` }));
    expect(copied).toHaveBeenLastCalledWith('Lan-7429-Kho!');
  });

  it('marks a long value’s row, and not a short one’s, in one card of both', () => {
    draw(
      <CopyCard
        rows={[
          {
            value: 'https://an-phat.example/login?x=1',
            label: words.copy,
            about: 'Link',
            field: 'Link',
          },
          { value: 'Lan-7429-Kho!', label: words.copy, about: 'Password', field: 'Password' },
        ]}
      />,
    );

    const longRow = screen.getByRole('textbox', { name: 'Link' }).closest('.mantine-Group-root')!;
    const shortRow = screen
      .getByRole('textbox', { name: 'Password' })
      .closest('.mantine-Group-root')!;
    expect(longRow.hasAttribute('data-long')).toBe(true);
    expect(shortRow.hasAttribute('data-long')).toBe(false);
  });
});
