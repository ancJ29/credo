import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { FilterChips } from './FilterChips';

/** The row’s width as a browser would give it: jsdom has no layout. */
function layout(row: { client: number; scroll: number; left?: number }) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(row.client);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(row.scroll);
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockReturnValue(row.left ?? 0);
}

afterEach(() => vi.restoreAllMocks());

describe('FilterChips', () => {
  it('names its chips as a group and fades the row’s end only where chips lie past it', () => {
    layout({ client: 300, scroll: 500 });
    draw(
      <FilterChips label="Filters">
        <button type="button">One</button>
        <button type="button">Two</button>
      </FilterChips>,
    );

    const group = screen.getByRole('group', { name: 'Filters' });
    expect(group.querySelectorAll('button')).toHaveLength(2);
    expect(screen.getByTestId('chips-fade').getAttribute('aria-hidden')).toBe('true');
  });

  it('draws no fade where the chips fit', () => {
    layout({ client: 300, scroll: 300 });
    draw(
      <FilterChips label="Filters">
        <button type="button">One</button>
      </FilterChips>,
    );

    expect(screen.queryByTestId('chips-fade')).toBeNull();
  });

  it('takes the fade away once scrolled to the last chip, and brings it back when the row’s width changes', () => {
    layout({ client: 300, scroll: 500 });
    const watched: (() => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(call: () => void) {
          watched.push(call);
        }
        observe() {}
        disconnect() {}
      },
    );
    draw(
      <FilterChips label="Filters">
        <button type="button">One</button>
      </FilterChips>,
    );
    expect(screen.getByTestId('chips-fade')).toBeDefined();

    layout({ client: 300, scroll: 500, left: 200 });
    act(() => {
      screen.getByRole('group').dispatchEvent(new Event('scroll'));
    });
    expect(screen.queryByTestId('chips-fade')).toBeNull();

    layout({ client: 300, scroll: 500, left: 0 });
    act(() => watched.forEach((call) => call()));
    expect(screen.getByTestId('chips-fade')).toBeDefined();
    vi.unstubAllGlobals();
  });
});
