import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TextSizeChoice } from './TextSizeChoice';

const data = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
  { value: 'larger', label: 'Larger' },
];

describe('TextSizeChoice', () => {
  it('1: names the row, marks the chosen size and tells the screen the size pressed; each segment is 44 px grown by the scale', async () => {
    const onChange = vi.fn();
    const { container } = draw(
      <TextSizeChoice label="Text size" value="large" data={data} onChange={onChange} />,
    );

    expect(screen.getByText('Text size')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Large' })).toHaveProperty('checked', true);
    await userEvent.click(screen.getByText('Larger'));
    expect(onChange).toHaveBeenCalledWith('larger');

    const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('');
    expect(css + container.innerHTML).toContain('calc(44px * var(--credo-scale, 1))');
  });
});
