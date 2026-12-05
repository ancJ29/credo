import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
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

  it('draws what leads before the button in its row', () => {
    draw(
      <FilterDrawer
        words={words}
        groups={groups}
        set={0}
        lead={<input aria-label="Search" />}
        countOf={() => 0}
        onApply={vi.fn()}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
  });

  it('shows the number of filters set beside its words, none set none; a close and Escape drop the draft and the next opening starts from what is applied', () => {
    const onApply = vi.fn();
    const view = draw(
      <FilterDrawer words={words} groups={groups} set={0} countOf={() => 3} onApply={onApply} />,
    );
    expect(screen.getByRole('button', { name: 'Filter' }).getAttribute('data-set')).toBe('false');
    view.rerender(
      <FilterDrawer words={words} groups={groups} set={2} countOf={() => 3} onApply={onApply} />,
    );
    expect(screen.getByRole('button', { name: 'Filter2' }).getAttribute('data-set')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Filter2' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Filter2' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Filter2' }));
    expect(screen.getByRole('radio', { name: 'All' }).getAttribute('aria-checked')).toBe('true');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('closes on a pull down of its handle, and draws nothing of the drawer once closed', async () => {
    draw(
      <FilterDrawer words={words} groups={groups} set={0} countOf={() => 3} onApply={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    const handle = screen.getByTestId('picker-handle');
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 200 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
