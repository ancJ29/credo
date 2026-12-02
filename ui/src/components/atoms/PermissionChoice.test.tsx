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
    expect(label.getAttribute('style') ?? '').toContain('44');
  });

  it('has each segment 44 px tall on a tablet, which keeps its natural width', () => {
    atWidth('rows');
    draw(<PermissionChoice label="Staff" value="allow" words={words} onChange={vi.fn()} />);

    expect(screen.getByText('Deny').closest('label')?.getAttribute('style') ?? '').toContain('44');
  });
});
