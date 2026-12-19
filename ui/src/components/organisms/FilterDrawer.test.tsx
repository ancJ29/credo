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

  it('reads “No staff”, disabled, where the draft keeps nobody', () => {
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

  it('keeps the drawer out of the search row, so the button ends where the row does', () => {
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

  it('draws a department’s pill with a dot of its colour, and a pill with no slot without one', () => {
    draw(
      <FilterDrawer
        words={words}
        groups={[
          {
            key: 'department',
            label: 'Department',
            choices: [
              { value: '', label: 'All' },
              { value: 'kho', label: 'Warehouse', slot: 6 },
            ],
            chosen: '',
          },
        ]}
        set={0}
        countOf={() => 1}
        onApply={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    const dot = screen.getByRole('radio', { name: 'Warehouse' }).querySelector('span[style]');
    expect(dot?.getAttribute('style') ?? '').toContain('--dot: var(--credo-dept-6)');
    expect(screen.getByRole('radio', { name: 'All' }).querySelector('span')).toBeNull();
  });

  it('draws the button with the brand’s tint while a filter is set, the number a small count beside its words', () => {
    const none = draw(
      <FilterDrawer words={words} groups={groups} set={0} countOf={() => 3} onApply={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Filter' }).getAttribute('data-set')).toBe('false');
    expect(none.container.querySelector('[data-count]')).toBeNull();
    none.unmount();
    const some = draw(
      <FilterDrawer words={words} groups={groups} set={2} countOf={() => 3} onApply={vi.fn()} />,
    );
    const button = screen.getByRole('button', { name: /Filter/ });
    expect(button.getAttribute('data-set')).toBe('true');
    expect(some.container.querySelector('[data-count]')!.textContent).toBe('2');
  });

  it('lets a multi filter hold several choices at once: a press toggles its key in the list, “All” clears the list', () => {
    const onApply = vi.fn();
    draw(
      <FilterDrawer
        words={words}
        groups={[
          {
            key: 'state',
            label: 'State',
            multi: true,
            choices: [
              { value: '', label: 'All' },
              { value: 'new', label: 'New' },
              { value: 'done', label: 'Done' },
            ],
            chosen: '',
          },
        ]}
        set={0}
        countOf={() => 4}
        onApply={onApply}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    const on = (name: string) =>
      screen.getByRole('checkbox', { name }).getAttribute('aria-checked');
    expect(on('All')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'New' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Done' }));
    expect([on('All'), on('New'), on('Done')]).toEqual(['false', 'true', 'true']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'New' }));
    expect([on('All'), on('New'), on('Done')]).toEqual(['false', 'false', 'true']);
    fireEvent.click(screen.getByRole('button', { name: 'Show 4 staff' }));
    expect(onApply).toHaveBeenCalledWith({ state: 'done' });

    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'All' }));
    expect([on('All'), on('New'), on('Done')]).toEqual(['true', 'false', 'false']);
  });
});
