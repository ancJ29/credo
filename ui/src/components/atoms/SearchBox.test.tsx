import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, backToWide } from '../../../tests/width';
import { SearchBox } from './SearchBox';

const user = userEvent.setup({ delay: null });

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
    // The theme's phone block keeps a search at the press, not the fields' 48, by this mark.
    expect(box.hasAttribute('data-search')).toBe(true);
    expect(document.activeElement).not.toBe(box);
    await user.type(box, 'la');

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

  it('has a clear x only where it is given words for it and the box holds words; it empties the box and says an empty search', async () => {
    const onSearch = vi.fn();
    function Clearing() {
      const [typed, setTyped] = useState('la');
      return (
        <SearchBox
          label="Search"
          hint="Name"
          typed={typed}
          onType={setTyped}
          onSearch={onSearch}
          clear="Clear the words"
        />
      );
    }
    draw(<Clearing />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear the words' }));

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' }).value).toBe('');
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('');
    expect(screen.queryByRole('button', { name: 'Clear the words' })).toBeNull();
  });

  it('has no clear x unless it is given words for it', () => {
    draw(<Held onSearch={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('puts the focus back in the box after a clear, and gives the x a 44 px slot', async () => {
    function Clearing() {
      const [typed, setTyped] = useState('la');
      return (
        <SearchBox
          label="Search"
          hint="Name"
          typed={typed}
          onType={setTyped}
          onSearch={vi.fn()}
          clear="Clear the words"
        />
      );
    }
    draw(<Clearing />);
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Search' });
    expect(box.closest('[style*="--input-right-section-width"]')?.getAttribute('style')).toContain(
      '--input-right-section-width: var(--credo-press)',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Clear the words' }));

    expect(document.activeElement).toBe(box);
  });

  it('draws its x light, at the inline size and in the placeholder’s grey, on a phone only', () => {
    const box = (
      <SearchBox
        label="Search"
        hint="Name"
        typed="la"
        onType={vi.fn()}
        onSearch={vi.fn()}
        clear="Clear the words"
      />
    );
    atWidth('phone');
    const { unmount } = draw(box);
    const quiet = screen.getByRole('button', { name: 'Clear the words' });
    const mark = quiet.querySelector('svg.tabler-icon-x')!;
    expect(mark.getAttribute('width')).toBe('16');
    expect(mark.getAttribute('stroke-width')).toBe('1.5');
    expect(quiet.getAttribute('style')).toContain('--mantine-color-placeholder');
    unmount();
    backToWide();

    draw(box);
    const plain = screen.getByRole('button', { name: 'Clear the words' });
    expect(plain.querySelector('svg.tabler-icon-x')).toBeNull();
    expect(plain.getAttribute('style') ?? '').not.toContain('--mantine-color-placeholder');
  });

  it('on a phone it draws its own look and keeps the screen’s own place; from 768 it draws none', async () => {
    const onSearch = vi.fn();
    const box = (
      <SearchBox
        label="Search"
        hint="Name"
        typed=""
        onType={vi.fn()}
        onSearch={onSearch}
        className="mine"
      />
    );
    atWidth('phone');
    const phone = draw(box);
    expect(phone.container.querySelector('.mine')!.className).toContain('phone');
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'a');
    expect(onSearch).toHaveBeenCalledWith('a');
    phone.unmount();
    backToWide();

    const wide = draw(box);
    expect(wide.container.querySelector('.mine')!.className).not.toContain('phone');
  });
});
