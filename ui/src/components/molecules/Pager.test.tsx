import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { choose, optionsOf } from '../../../tests/choose';
import { atWidth } from '../../../tests/width';
import { draw } from '../../../tests/render';
import type { PageSize } from '../../design-system/tokens';
import { PagerStates } from '../../design-system/PagerStates';
import { DICTIONARIES } from '../../i18n';
import { Pager } from './Pager';

const user = userEvent.setup();

/** The pager over `total` rows, its presses spied. */
function pager(
  total: number,
  own: { page?: number; pageSize?: PageSize; shown?: number; narrowed?: boolean } = {},
) {
  const calls = { onPage: vi.fn(), onSize: vi.fn(), onMore: vi.fn() };
  const node = (more: typeof own) => (
    <Pager total={total} page={1} pageSize={20} shown={20} {...more} {...calls} />
  );
  const view = draw(node(own));
  return { ...calls, view, again: (more: typeof own) => view.rerender(node(more)) };
}

describe('Pager', () => {
  it('draws nothing while the list holds the smallest page or fewer, at any width', () => {
    for (const width of ['wide', 'rows', 'phone'] as const) {
      atWidth(width);
      const { view } = pager(20);
      expect(view.container.querySelector('button, input')).toBeNull();
      view.unmount();
    }
  });

  it('while a search or a filter narrows, says the range of one page from a tablet’s width, with no size to choose, and nothing on a phone', () => {
    atWidth('rows');
    const { view, again } = pager(8, { narrowed: true });
    expect(screen.getByText('1–8 / 8')).toBeDefined();
    expect(screen.queryByRole('combobox')).toBeNull();
    again({ narrowed: false });
    expect(screen.queryByText('1–8 / 8')).toBeNull();
    view.unmount();

    atWidth('phone');
    const phone = pager(8, { narrowed: true });
    expect(phone.view.container.querySelector('button, input')).toBeNull();
    expect(screen.queryByText('1–8 / 8')).toBeNull();
  });

  it('says the range over the total and draws the pages and the page size from a tablet’s width', async () => {
    atWidth('rows');
    pager(37);
    expect(screen.getByText('1–20 / 37')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Page 2' })).toBeDefined();
    const size = screen.getByRole('combobox', { name: 'Rows per page' });
    expect((size as HTMLInputElement).value).toBe('20');
    await optionsOf(user, size).then((names) => expect(names).toEqual(['20', '50', '100']));
    expect(screen.queryByRole('button', { name: /more/ })).toBeNull();
  });

  it('gives the page pressed, and reads the last page’s range to the total', () => {
    const { onPage, again } = pager(37);
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(onPage).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.pager.next }));
    expect(onPage).toHaveBeenCalledTimes(2);
    again({ page: 2 });
    expect(screen.getByText('21–37 / 37')).toBeDefined();
    // a page past the last reads as the last
    again({ page: 9 });
    expect(screen.getByText('21–37 / 37')).toBeDefined();
  });

  it('gives the size chosen, and draws no page numbers where one page holds every row', async () => {
    const { onSize, again } = pager(37);
    await choose(user, screen.getByRole('combobox', { name: 'Rows per page' }), '50');
    expect(onSize).toHaveBeenCalledWith(50);
    again({ pageSize: 50 });
    expect(screen.getByText('1–37 / 37')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Page 2' })).toBeNull();
  });

  it('on a phone draws one “more” button with the count left, and no numbers or size', () => {
    atWidth('phone');
    const { onMore, again } = pager(37);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByText(/ \/ 37/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show 17 more' }));
    expect(onMore).toHaveBeenCalledTimes(1);
    again({ shown: 40 });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says the words in Vietnamese', () => {
    atWidth('phone');
    const view = draw(
      <Pager
        total={37}
        page={1}
        pageSize={20}
        shown={20}
        onPage={vi.fn()}
        onSize={vi.fn()}
        onMore={vi.fn()}
      />,
      'vi',
    );
    expect(screen.getByRole('button', { name: 'Xem thêm 17' })).toBeDefined();
    view.unmount();
  });

  it('the gallery’s samples answer their presses: a page, a size back to page 1, and a phone’s “more”', async () => {
    expect(PagerStates.map((state) => state.name)).toEqual([
      'Pages',
      'On a phone',
      'Narrowed to one page',
    ]);
    const view = draw(PagerStates[0].node);
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(screen.getByText('21–37 / 37')).toBeDefined();
    await choose(user, screen.getByRole('combobox', { name: 'Rows per page' }), '50');
    expect(screen.getByText('1–37 / 37')).toBeDefined();
    view.unmount();
    atWidth('phone');
    draw(PagerStates[1].node);
    fireEvent.click(screen.getByRole('button', { name: 'Show 17 more' }));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
