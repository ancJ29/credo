import { act, screen, within } from '@testing-library/react';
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

const chips = (...labels: string[]) =>
  labels.map((label) => ({ key: label, label, onClick: vi.fn() }));

describe('FilterChips', () => {
  it('names its chips as a group and fades the row’s end only where chips lie past it', () => {
    layout({ client: 300, scroll: 500 });
    draw(<FilterChips label="Filters" chips={chips('One', 'Two')} />);

    const group = screen.getByRole('group', { name: 'Filters' });
    expect(group.querySelectorAll('button')).toHaveLength(2);
    expect(within(group).getByRole('button', { name: 'Two' })).toBeDefined();
    expect(screen.getByTestId('chips-fade').getAttribute('aria-hidden')).toBe('true');
  });

  it('draws no fade where the chips fit', () => {
    layout({ client: 300, scroll: 300 });
    draw(<FilterChips label="Filters" chips={chips('One')} />);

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
    draw(<FilterChips label="Filters" chips={chips('One')} />);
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

  it('measures the fade again when a chip’s words change though the count does not', () => {
    layout({ client: 300, scroll: 300 });
    const view = draw(<FilterChips label="Filters" chips={chips('One', 'Two')} />, 'en');
    expect(screen.queryByTestId('chips-fade')).toBeNull();

    // a pick lengthens a chip: the row now runs past its edge
    layout({ client: 300, scroll: 420 });
    view.rerender(
      <FilterChips
        label="Filters"
        chips={[
          { key: 'one', label: 'One', onClick: vi.fn() },
          { key: 'two', label: 'Two', value: 'A much longer choice', onClick: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByTestId('chips-fade')).toBeDefined();
  });

  it('leads the row with a clear chip only while a clear is given, and a press calls it', () => {
    layout({ client: 300, scroll: 300 });
    const clear = vi.fn();
    const { rerender } = draw(<FilterChips label="Filters" chips={chips('One')} />);
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();

    rerender(
      <FilterChips
        label="Filters"
        chips={chips('One')}
        clear={{ label: 'Clear', onClick: clear }}
      />,
    );
    const group = screen.getByRole('group', { name: 'Filters' });
    expect(group.querySelectorAll('button')[0]).toBe(screen.getByRole('button', { name: 'Clear' }));
    screen.getByRole('button', { name: 'Clear' }).click();
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
