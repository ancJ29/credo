import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { en } from '../../i18n/en';
import { FilterSheet } from './FilterSheet';

const sheet = (over: Partial<Parameters<typeof FilterSheet>[0]> = {}) => (
  <FilterSheet
    opened
    onClose={vi.fn()}
    title="Filters"
    clear={{ label: 'Clear filters', onClick: vi.fn() }}
    {...over}
  >
    <label>
      Status
      <input />
    </label>
  </FilterSheet>
);

describe('FilterSheet', () => {
  it('draws a dialog named by its title where it stands, not in a portal, with its filters between a close button and a foot of the clearing act and "Done"', () => {
    const onClose = vi.fn();
    const clear = vi.fn();
    const { container } = draw(
      sheet({ onClose, clear: { label: 'Clear filters', onClick: clear } }),
    );

    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    expect(container.contains(dialog)).toBe(true);
    const inside = within(dialog);
    expect(inside.getByLabelText('Status')).toBeDefined();
    expect(inside.getByRole('button', { name: en.parts.close })).toBeDefined();
    expect(inside.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '',
      'Clear filters',
      en.parts.done,
    ]);
    fireEvent.click(inside.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    const done = inside.getByRole('button', { name: en.parts.done });
    expect(done.getAttribute('data-variant')).toBe('filled');
    fireEvent.click(done);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('draws nothing while closed', () => {
    draw(sheet({ opened: false }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
