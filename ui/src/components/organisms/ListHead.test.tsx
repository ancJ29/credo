import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ListHead } from './ListHead';

const words = { open: 'Search staff', box: 'Search', hint: 'Name, code, phone', cancel: 'Cancel' };

/** The head as a screen holds it: the box open or not, and what is typed. */
function Held({
  start = '',
  onSearch,
  add = { label: 'Add staff', to: '/staff/new?q=lan' },
}: {
  start?: string;
  onSearch: (text: string) => void;
  add?: { label: string; to: string };
}) {
  const [searching, setSearching] = useState(start !== '');
  const [typed, setTyped] = useState(start);
  return (
    <ListHead
      title="Staff"
      searching={searching}
      onSearching={setSearching}
      typed={typed}
      onType={setTyped}
      onSearch={onSearch}
      words={words}
      add={add}
    />
  );
}

describe('ListHead', () => {
  it('draws the title with a search icon and the add as a link named by its words, to the address it is given', () => {
    draw(<Held onSearch={vi.fn()} />, 'en', '/staff');

    expect(screen.getByRole('heading', { level: 2, name: 'Staff' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Search staff' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Add staff' }).getAttribute('href')).toBe(
      '/staff/new?q=lan',
    );
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('draws no add where it is not given one', () => {
    draw(<Held onSearch={vi.fn()} add={undefined} />, 'en', '/staff');

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('opens the search box, focused, in the title row’s place, and each typed change is said as a search', async () => {
    const onSearch = vi.fn();
    draw(<Held onSearch={onSearch} />, 'en', '/staff');

    await userEvent.click(screen.getByRole('button', { name: 'Search staff' }));

    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' });
    expect(document.activeElement).toBe(box);
    expect(box.placeholder).toBe('Name, code, phone');
    expect(screen.queryByRole('heading')).toBeNull();
    await userEvent.type(box, 'lan');
    expect(box.value).toBe('lan');
    expect(onSearch.mock.calls.map(([text]) => text)).toEqual(['l', 'la', 'lan']);
  });

  it('says a search once a composed syllable is whole, never mid-way', () => {
    const onSearch = vi.fn();
    draw(<Held start="h" onSearch={onSearch} />, 'en', '/staff');
    const box = screen.getByRole('textbox', { name: 'Search' });

    fireEvent.compositionStart(box);
    fireEvent.change(box, { target: { value: 'hu' } });
    fireEvent.change(box, { target: { value: 'hù' } });
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.compositionEnd(box, { target: { value: 'hùng' } });
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('hùng');
    fireEvent.change(box, { target: { value: 'hùng t' } });
    expect(onSearch).toHaveBeenLastCalledWith('hùng t');
  });

  it('opens at once where words are already held, and cancel empties them and gives the title back', async () => {
    const onSearch = vi.fn();
    draw(<Held start="lan" onSearch={onSearch} />, 'en', '/staff');

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' }).value).toBe('lan');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeDefined();
  });
});
