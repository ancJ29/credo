import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { LanguageRow } from './LanguageRow';
import classes from './LanguageRow.module.css';
import menuClasses from '../atoms/MenuRow.module.css';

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

  it('draws its own row and its own look, borrowing no other part’s stylesheet', () => {
    draw(<LanguageRow label="Language" current="en" name="English" onOpen={vi.fn()} />);

    const own = screen.getByRole('button').className.split(' ');
    expect(own).toContain(classes.row);
    expect(own).not.toContain(menuClasses.row);
  });
});
