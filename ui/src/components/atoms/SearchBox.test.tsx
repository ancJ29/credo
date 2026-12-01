import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { SearchBox } from './SearchBox';

/** The box as a screen holds it: what is typed kept, the search said to `onSearch`. */
function Held({ onSearch, focused }: { onSearch: (text: string) => void; focused?: boolean }) {
  const [typed, setTyped] = useState('');
  return (
    <SearchBox
      label="Search"
      hint="Name, code"
      typed={typed}
      onType={setTyped}
      onSearch={onSearch}
      focused={focused}
      className="mine"
      flex={1}
    />
  );
}

describe('SearchBox', () => {
  it('is named by its label, hints by its words and says each typed change as a search', async () => {
    const onSearch = vi.fn();
    draw(<Held onSearch={onSearch} />);

    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' });
    expect(box.placeholder).toBe('Name, code');
    expect(document.activeElement).not.toBe(box);
    await userEvent.type(box, 'la');

    expect(box.value).toBe('la');
    expect(onSearch.mock.calls).toEqual([['l'], ['la']]);
  });

  it('keeps a syllable whole: nothing is searched while it is composed, the whole is searched when it ends', () => {
    const onSearch = vi.fn();
    draw(<Held onSearch={onSearch} />);
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' });

    fireEvent.compositionStart(box);
    fireEvent.change(box, { target: { value: 'ư' } });
    expect(box.value).toBe('ư');
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.compositionEnd(box, { target: { value: 'ư' } });

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('ư');
  });

  it('takes the keyboard only where it is asked to', () => {
    draw(<Held onSearch={vi.fn()} focused />);

    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search' }));
  });
});
