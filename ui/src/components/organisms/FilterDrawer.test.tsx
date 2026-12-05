import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  none: 'No staff',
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

  it('reads “No staff”, disabled, where the draft keeps nobody (suggestion 7)', () => {
    const onApply = vi.fn();
    draw(
      <FilterDrawer
        words={words}
        groups={groups}
        set={0}
        countOf={(draft) => (draft.department === 'kho' ? 0 : 5)}
        onApply={onApply}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    expect(screen.getByRole('button', { name: 'Show 5 staff' })).toHaveProperty('disabled', false);
    fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
    const none = screen.getByRole('button', { name: 'No staff' });
    expect(none).toHaveProperty('disabled', true);
    fireEvent.click(none);
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Show 0/ })).toBeNull();
  });

  it('keeps the drawer out of the search row, so the button ends where the row does (later 8)', () => {
    const { container } = draw(
      <FilterDrawer
        words={words}
        groups={groups}
        set={0}
        lead={<input aria-label="Search" />}
        countOf={() => 1}
        onApply={vi.fn()}
      />,
    );
    const row = screen.getByRole('textbox', { name: 'Search' }).parentElement!.parentElement!;
    expect(row.children).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    expect(row.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('[role="dialog"]') ?? screen.getByRole('dialog')).toBeTruthy();
  });

  it('keeps the search row at the top under the app bar while the list scrolls (suggestion 3)', () => {
    const css = readFileSync(join(__dirname, 'FilterDrawer.module.css'), 'utf8');
    const row = /\n\.row \{([^}]*)\}/.exec(css)![1];
    expect(row).toMatch(/position:\s*sticky/);
    expect(row).toMatch(/top:\s*var\(--app-shell-header-height/);
    expect(row).toMatch(/z-index:\s*5/);
  });

  it('closes by its close, its handle’s close and Escape, dropping the draft', () => {
    const onApply = vi.fn();
    draw(
      <FilterDrawer words={words} groups={groups} set={0} countOf={() => 3} onApply={onApply} />,
    );
    for (const close of [
      () => fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]),
      () => fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!),
      () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }),
    ]) {
      fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
      fireEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));
      close();
    }
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    expect(screen.getByRole('radio', { name: 'All' }).getAttribute('aria-checked')).toBe('true');
    expect(onApply).not.toHaveBeenCalled();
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
