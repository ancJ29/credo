import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { PullMark } from './PullMark';

describe('PullMark', () => {
  it('draws nothing at rest', () => {
    const { container } = draw(<PullMark offset={0} checking={false} label="Refreshing" />);

    expect(container.textContent).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('while a finger pulls it is as tall as the pull and fades in as it goes', () => {
    draw(<PullMark offset={20} checking={false} label="Refreshing" />);

    const mark = screen.getByRole('status', { name: 'Refreshing' });
    expect(mark.style.height).toContain('1.25rem');
    expect(mark.style.opacity).toBe('0.5');
  });

  it('is fully shown from 40 px of pull', () => {
    draw(<PullMark offset={90} checking={false} label="Refreshing" />);

    expect(screen.getByRole('status').style.opacity).toBe('1');
  });

  it('while the copy checks it keeps a steady 40 px and is fully shown, pulled or not', () => {
    const view = draw(<PullMark offset={0} checking label="Refreshing" />);
    expect(screen.getByRole('status').style.height).toContain('2.5rem');
    expect(screen.getByRole('status').style.opacity).toBe('1');
    view.rerender(<PullMark offset={10} checking label="Refreshing" />);
    expect(screen.getByRole('status').style.height).toContain('0.625rem');
    expect(screen.getByRole('status').style.opacity).toBe('1');
  });
});
