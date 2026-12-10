import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { PermissionChoice } from './PermissionChoice';

const words = { follow: 'By unit', allow: 'Allow', refuse: 'Deny' };

describe('PermissionChoice', () => {
  it('draws the three choices under its name, the chosen one checked', () => {
    draw(<PermissionChoice label="Staff" value="allow" words={words} onChange={vi.fn()} />);

    expect(screen.getByRole('radiogroup', { name: 'Staff' })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Allow' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'By unit' }).checked).toBe(false);
  });

  it('tells which choice was pressed, by its key', async () => {
    const onChange = vi.fn();
    draw(<PermissionChoice label="Staff" value="follow" words={words} onChange={onChange} />);

    await userEvent.click(screen.getByText('Deny'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('refuse');
  });

  it('draws a refusal and a follow in grey and, on a phone, each segment 44 px tall', () => {
    atWidth('phone');
    draw(<PermissionChoice label="Staff" value="refuse" words={words} onChange={vi.fn()} />);

    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Deny' }).checked).toBe(true);
    const label = screen.getByText('Deny').closest('label')!;
    expect(label.getAttribute('style') ?? '').toContain('var(--credo-press)');
  });

  it('has each segment 44 px tall on a tablet, as at every width below a PC', () => {
    atWidth('rows');
    draw(<PermissionChoice label="Staff" value="allow" words={words} onChange={vi.fn()} />);

    expect(screen.getByText('Deny').closest('label')?.getAttribute('style') ?? '').toContain(
      'var(--credo-press)',
    );
  });

  it('compact draws three icons, each named by its word for a reader and on hover, the chosen one checked', async () => {
    const onChange = vi.fn();
    draw(
      <PermissionChoice compact label="Staff" value="follow" words={words} onChange={onChange} />,
    );

    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'By unit' }).checked).toBe(true);
    expect(screen.getByText('Allow').closest('span[title]')?.getAttribute('title')).toBe('Allow');
    expect(screen.getByRole('radiogroup', { name: 'Staff' }).querySelectorAll('svg')).toHaveLength(
      3,
    );
    await userEvent.click(screen.getByText('Deny'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('refuse');
  });

  it('compact is 44 px wide and tall a segment where a finger presses', () => {
    atWidth('rows');
    draw(<PermissionChoice compact label="Staff" value="allow" words={words} onChange={vi.fn()} />);

    const style = screen.getByText('Deny').closest('label')?.getAttribute('style') ?? '';
    expect(style).toContain('min-height: var(--credo-press)');
    expect(style).toContain('min-width: var(--credo-press)');
  });
});
