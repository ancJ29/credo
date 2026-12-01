import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { FilterChip } from './FilterChip';

describe('FilterChip', () => {
  it('unset it says the filter’s name with a chevron and no check, and a press asks to open its sheet', async () => {
    const onClick = vi.fn();
    const { container } = draw(<FilterChip label="Department" onClick={onClick} />);

    const chip = screen.getByRole('button', { name: 'Department' });
    expect(chip.textContent).toBe('Department');
    expect(chip.getAttribute('aria-haspopup')).toBe('dialog');
    expect(chip.getAttribute('data-set')).toBe('false');
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    await userEvent.click(chip);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('set it says a check and the choice’s words in the brand’s tint, and a reader hears the name with the choice', () => {
    const { container } = draw(
      <FilterChip label="Department" value="Warehouse" onClick={vi.fn()} />,
    );

    const chip = screen.getByRole('button', { name: 'Department: Warehouse' });
    expect(chip.textContent).toBe('Warehouse');
    expect(chip.getAttribute('data-set')).toBe('true');
    expect(chip.className).toContain('set');
    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });
});
