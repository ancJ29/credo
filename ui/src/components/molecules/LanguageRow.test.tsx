import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { LanguageRow } from './LanguageRow';

describe('LanguageRow', () => {
  it('says the current language by its name beside its flag, and a tap asks to open the sheet', async () => {
    const onOpen = vi.fn();
    draw(<LanguageRow label="Language" current="en" name="English" onOpen={onOpen} />);

    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'English' })).toBeTruthy();
    const row = screen.getByRole('button', { name: /Language/ });
    expect(row.getAttribute('aria-haspopup')).toBe('dialog');
    await userEvent.click(row);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('draws its own line below, as the sheet stands between it and the next row', () => {
    draw(<LanguageRow label="Language" current="en" name="English" onOpen={vi.fn()} />);

    expect(screen.getByRole('button').className).toMatch(/below/);
  });
});
