import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { Fold } from './Fold';

describe('Fold', () => {
  it('shows its title and the line naming what it holds, closed, and a press opens what is inside and a second closes it', async () => {
    draw(
      <Fold title="More information" line="Short name, note">
        <input aria-label="Inside" />
      </Fold>,
    );
    const press = screen.getByRole('button', { name: 'More information' });
    expect(press.textContent).toContain('Short name, note');
    // named by the title alone, described by the line
    expect(press.getAttribute('aria-label')).toBe('More information');
    expect(document.getElementById(press.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Short name, note',
    );
    expect(press.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('textbox', { name: 'Inside' })).toBeNull();
    // closed, what is inside stays in the page but is hidden from the reader of the screen
    expect(screen.getByLabelText('Inside')).toBeTruthy();

    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByRole('textbox', { name: 'Inside' })).toBeTruthy();

    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('false');
  });

  it('draws its title alone, described by nothing, where no line is given', () => {
    draw(
      <Fold title="More information">
        <input aria-label="Inside" />
      </Fold>,
    );
    const press = screen.getByRole('button', { name: 'More information' });
    expect(press.textContent).toBe('More information');
    expect(press.getAttribute('aria-describedby')).toBeNull();
  });
});
