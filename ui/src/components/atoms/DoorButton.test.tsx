import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { DoorButton } from './DoorButton';

describe('DoorButton', () => {
  it('draws the card’s full width in the brand’s gradient, and a press tells its caller', async () => {
    const press = vi.fn();
    draw(<DoorButton onClick={press}>Sign in</DoorButton>);
    const button = screen.getByRole('button', { name: 'Sign in' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.style.background).toContain('var(--credo-header-gradient)');
    expect(button.style.color).toBe('var(--credo-on-header)');
    expect(button.hasAttribute('data-block')).toBe(true);
    expect(button.style.height).toBe('');
    await userEvent.click(button);
    expect(press).toHaveBeenCalledOnce();
  });

  it('submits a form when asked, and is busy without a second press', () => {
    draw(
      <DoorButton submit busy>
        Sign in
      </DoorButton>,
    );
    const button = screen.getByRole('button', { name: 'Sign in' });
    expect(button.getAttribute('type')).toBe('submit');
    expect(button.hasAttribute('data-loading')).toBe(true);
  });

  it('draws its icon before the words, and lets the words wrap only when asked', () => {
    const { rerender } = draw(<DoorButton icon={<svg data-testid="mark" />}>Sign in</DoorButton>);
    expect(screen.getByTestId('mark')).toBeTruthy();
    expect(screen.getByText('Sign in').style.whiteSpace).toBe('');
    rerender(
      <DoorButton wrap icon={<svg data-testid="mark" />}>
        Sign in
      </DoorButton>,
    );
    expect(screen.getByText('Sign in').style.whiteSpace).toBe('normal');
    expect(screen.getByRole('button', { name: 'Sign in' }).style.height).toBe('auto');
    expect(screen.getByRole('button', { name: 'Sign in' }).style.height).toBe('auto');
  });

  it('holds the marks and tails of its words, and on a phone keeps an icon’s words small and its sides narrow', () => {
    atWidth('phone');
    const { rerender } = draw(<DoorButton icon={<svg />}>Sign in</DoorButton>);
    const label = () => screen.getByText('Sign in');
    const button = () => screen.getByRole('button', { name: 'Sign in' });
    expect(label().style.lineHeight).toBe('1.5');
    expect(label().style.fontSize).toBe('var(--mantine-font-size-sm)');
    expect(button().style.paddingInline).toBe('8px');
    rerender(<DoorButton>Sign in</DoorButton>);
    expect(label().style.lineHeight).toBe('1.5');
    expect(label().style.fontSize).toBe('');
    expect(button().style.paddingInline).toBe('');
  });
});
