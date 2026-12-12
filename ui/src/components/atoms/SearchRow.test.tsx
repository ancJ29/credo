import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { SearchRow } from './SearchRow';

describe('SearchRow', () => {
  it('draws the box and what stands at its end in one row, the box first', () => {
    draw(
      <SearchRow end={<button type="button">End</button>}>
        <input aria-label="Box" />
      </SearchRow>,
    );

    const row = screen.getByRole('textbox', { name: 'Box' }).parentElement!.parentElement!;
    expect(row.children).toHaveLength(2);
    expect(row.lastElementChild).toBe(screen.getByRole('button', { name: 'End' }));
  });

  it('draws the box alone, and what stands at its end alone', () => {
    const alone = draw(
      <SearchRow>
        <input aria-label="Box" />
      </SearchRow>,
    );
    expect(
      screen.getByRole('textbox', { name: 'Box' }).parentElement!.parentElement!.children,
    ).toHaveLength(1);

    alone.rerender(<SearchRow end={<button type="button">End</button>} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'End' }).parentElement!.children).toHaveLength(1);
  });
});
