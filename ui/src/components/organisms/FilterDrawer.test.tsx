import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { FilterDrawer, type FilterGroup } from './FilterDrawer';

const words = {
  button: 'Filter',
  title: 'Filter staff',
  clear: 'Clear filters',
  show: (count: number) => `Show ${count} staff`,
  close: 'Close',
};
const groups: FilterGroup[] = [
  {
    key: 'department',
    label: 'Department',
    choices: [
      { value: '', label: 'All' },
      { value: 'kho', label: 'Warehouse' },
    ],
    chosen: '',
    reset: '',
  },
  {
    key: 'status',
    label: 'Status',
    choices: [
      { value: 'active', label: 'Working' },
      { value: 'inactive', label: 'Locked' },
    ],
    chosen: 'inactive',
  },
];

describe('FilterDrawer', () => {
  it('holds a draft until the main act applies it, and the clear leaves the status', () => {
    const onApply = vi.fn();
    draw(
      <FilterDrawer
        words={words}
        groups={groups}
        set={1}
        countOf={(draft) => (draft.department === 'kho' ? 2 : 5)}
        onApply={onApply}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
    expect(screen.getByRole('button', { name: 'Show 2 staff' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('radio', { name: 'Locked' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 staff' }));
    expect(onApply).toHaveBeenCalledWith({ department: 'kho', status: 'inactive' });
  });

  it('draws the clear beside the button while narrowing', () => {
    const onClick = vi.fn();
    draw(
      <FilterDrawer
        words={words}
        groups={groups}
        set={0}
        narrowing={{ label: 'Clear filters', onClick }}
        countOf={() => 0}
        onApply={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClick).toHaveBeenCalled();
  });
});
