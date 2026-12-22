import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { OpenPress } from './OpenPress';

describe('OpenPress', () => {
  it('says whether what it opens is open, and a press toggles', async () => {
    const toggle = vi.fn();
    const { rerender } = draw(
      <OpenPress stepColour="danger" icon={<svg />} open={false} onToggle={toggle}>
        Cannot deliver
      </OpenPress>,
    );
    const press = screen.getByRole('button', { name: 'Cannot deliver' });
    expect(press.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(press);
    expect(toggle).toHaveBeenCalledOnce();
    rerender(
      <OpenPress stepColour="danger" icon={<svg />} open onToggle={toggle}>
        Cannot deliver
      </OpenPress>,
    );
    expect(
      screen.getByRole('button', { name: 'Cannot deliver' }).getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('wears the status colour’s solid on its words and edge', () => {
    draw(
      <OpenPress stepColour="danger" icon={<svg />} open={false} onToggle={vi.fn()}>
        Tone
      </OpenPress>,
    );
    expect(
      screen.getByRole('button', { name: 'Tone' }).style.getPropertyValue('--open-tone'),
    ).not.toBe('');
  });
});
