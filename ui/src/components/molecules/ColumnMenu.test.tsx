import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ROLES } from '../../design-system/tokens';
import { DataTable } from './DataTable';
import { ColumnMenu, type ColumnFormula, type ColumnValues } from './ColumnMenu';

const options = [
  { value: 'probation', label: 'Probation' },
  { value: 'permanent', label: 'Permanent' },
  { value: '~', label: '(Blanks)' },
];
const values = (more: Partial<ColumnValues> = {}): ColumnValues => ({
  options,
  chosen: [],
  ...more,
});
const formula = (more: Partial<ColumnFormula> = {}): ColumnFormula => ({
  typed: '',
  kind: 'date',
  understood: (text) => text.startsWith('>'),
  ...more,
});
const button = (name: string) => screen.getByRole('button', { name });
const ticked = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name }).checked;

describe('ColumnMenu', () => {
  it('8: the button is grey at rest and in the theme colour once set, its name and its icon saying the order or the filter', () => {
    const { rerender } = draw(<ColumnMenu column="Staff" sort={null} onSort={vi.fn()} />);
    expect(button('Sort by Staff').style.color).toContain(ROLES['text-muted']);
    const icon = () => button('Sort by Staff').querySelector('svg')!.getAttribute('class');
    const rest = icon();

    rerender(<ColumnMenu column="Staff" sort="up" onSort={vi.fn()} />);
    expect(button('Sort by Staff (A → Z)').style.color).toContain(ROLES['brand-text']);
    expect(button('Sort by Staff (A → Z)').querySelector('svg')!.getAttribute('class')).not.toBe(
      rest,
    );
    rerender(<ColumnMenu column="Staff" sort="down" onSort={vi.fn()} />);
    expect(button('Sort by Staff (Z → A)')).toBeTruthy();

    rerender(<ColumnMenu column="Contract" values={values()} />);
    expect(button('Filter by Contract').style.color).toContain(ROLES['text-muted']);
    rerender(<ColumnMenu column="Contract" values={values({ chosen: ['probation'] })} />);
    expect(button('Filter by Contract (filtered)').style.color).toContain(ROLES['brand-text']);
    rerender(<ColumnMenu column="Day" formula={formula({ typed: '>0' })} />);
    expect(button('Filter by Day (filtered)')).toBeTruthy();
  });

  it('8: a sort is picked in the dropdown, which closes, and cleared from the same dropdown', async () => {
    const change = vi.fn();
    const { rerender } = draw(<ColumnMenu column="Staff" sort={null} onSort={change} />);
    await userEvent.click(button('Sort by Staff'));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Sort A → Z',
      'Sort Z → A',
    ]);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sort Z → A' }));
    expect(change).toHaveBeenCalledWith('down');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

    rerender(<ColumnMenu column="Staff" sort="down" onSort={change} />);
    await userEvent.click(button('Sort by Staff (Z → A)'));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Sort A → Z',
      'Sort Z → A',
      'Clear sort',
    ]);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear sort' }));
    expect(change).toHaveBeenLastCalledWith(null);
  });

  it('8: the value list starts with everything ticked, the ticks are a draft Apply keeps, and everything ticked clears the filter', async () => {
    const apply = vi.fn();
    draw(<ColumnMenu column="Contract" values={values()} onValues={apply} />);
    await userEvent.click(button('Filter by Contract'));
    expect(ticked('(Select all)')).toBe(true);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Permanent' }));
    expect(ticked('(Select all)')).toBe(false);
    await userEvent.click(button('Apply'));
    expect(apply).toHaveBeenLastCalledWith(['probation', '~']);
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());

    // reopened, the draft is dropped; all ticked again and applied clears
    await userEvent.click(button('Filter by Contract'));
    expect(ticked('Permanent')).toBe(true);
    await userEvent.click(button('Apply'));
    expect(apply).toHaveBeenLastCalledWith([]);
  });

  it('8: with nothing ticked Apply is off; select all ticks and unticks; a search finds a part of a value, with no accents or case, and Apply keeps the ticked among those shown', async () => {
    const apply = vi.fn();
    draw(<ColumnMenu column="Contract" values={values()} onValues={apply} />);
    await userEvent.click(button('Filter by Contract'));
    await userEvent.click(screen.getByRole('checkbox', { name: '(Select all)' }));
    expect(button('Apply').hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByRole('checkbox', { name: '(Select all)' }));
    expect(button('Apply').hasAttribute('disabled')).toBe(false);

    await userEvent.type(screen.getByRole('textbox', { name: 'Search values' }), 'PERM');
    expect(screen.queryByRole('checkbox', { name: 'Probation' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Permanent' })).toBeTruthy();
    await userEvent.click(button('Apply'));
    expect(apply).toHaveBeenLastCalledWith(['permanent']);
  });

  it('8: a search that finds nothing says so; Enter applies, but not while a syllable is being typed', async () => {
    const apply = vi.fn();
    draw(
      <ColumnMenu column="Contract" values={values({ chosen: ['probation'] })} onValues={apply} />,
    );
    await userEvent.click(button('Filter by Contract (filtered)'));
    const box = screen.getByRole('textbox', { name: 'Search values' });
    await userEvent.type(box, 'zzz');
    expect(screen.getByText('No matching values')).toBeTruthy();
    await userEvent.clear(box);

    fireEvent.compositionStart(box);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(apply).not.toHaveBeenCalled();
    fireEvent.compositionEnd(box);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(apply).toHaveBeenCalledWith(['probation']);
  });

  it('8: Enter with nothing ticked applies nothing and keeps the dropdown', async () => {
    const apply = vi.fn();
    draw(<ColumnMenu column="Contract" values={values()} onValues={apply} />);
    await userEvent.click(button('Filter by Contract'));
    await userEvent.click(screen.getByRole('checkbox', { name: '(Select all)' }));
    expect(ticked('Probation')).toBe(false);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(apply).not.toHaveBeenCalled();
    expect(button('Apply').hasAttribute('disabled')).toBe(true);
  });

  it('8: Clear filter is there where a filter is set, and clears it', async () => {
    const apply = vi.fn();
    draw(
      <ColumnMenu column="Contract" values={values({ chosen: ['probation'] })} onValues={apply} />,
    );
    await userEvent.click(button('Filter by Contract (filtered)'));
    await userEvent.click(button('Clear filter'));
    expect(apply).toHaveBeenCalledWith([]);
  });

  it('8: a formula is applied with Apply or Enter; one not understood keeps the dropdown open with its message and changes nothing; an empty one clears', async () => {
    const apply = vi.fn();
    draw(
      <ColumnMenu column="Day" formula={formula({ typed: '>=01/01/2025' })} onFormula={apply} />,
    );
    await userEvent.click(button('Filter by Day (filtered)'));
    for (const line of [
      'Signs: =  <>  >  <  >=  <=',
      'Example: >=01/01/2025 and <01/01/2026',
      '= is a blank cell, <> a filled one',
    ])
      expect(screen.getByText(line, { normalizer: (text) => text })).toBeTruthy();
    const box = screen.getByRole('textbox', { name: 'Formula' });
    await userEvent.clear(box);
    await userEvent.type(box, 'nonsense');
    await userEvent.click(button('Apply'));
    expect(screen.getByText('This formula is not understood')).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();

    await userEvent.clear(box);
    await userEvent.type(box, '>5');
    expect(screen.queryByText('This formula is not understood')).toBeNull();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(apply).toHaveBeenLastCalledWith('>5');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Formula' })).toBeNull());

    await userEvent.click(button('Filter by Day (filtered)'));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Formula' }));
    await userEvent.click(button('Apply'));
    expect(apply).toHaveBeenLastCalledWith('');
  });

  it('8: Clear filter is there where a formula is set, and clears it', async () => {
    const apply = vi.fn();
    draw(
      <ColumnMenu column="Day" formula={formula({ typed: '>=01/01/2025' })} onFormula={apply} />,
    );
    await userEvent.click(button('Filter by Day (filtered)'));
    await userEvent.click(button('Clear filter'));
    expect(apply).toHaveBeenCalledWith('');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Formula' })).toBeNull());
  });

  it('8: a filter dropdown in a table with widths has the button that puts every width back, off while none is set, and it closes the dropdown', async () => {
    const KEY = 'credo.columns.minh-phat.filter-menu';
    window.localStorage.clear();
    draw(
      <DataTable
        columns={[
          {
            heading: 'Product',
            control: <ColumnMenu column="Product" values={values()} onValues={vi.fn()} />,
          },
          { heading: 'Qty' },
        ]}
        rows={[{ key: 'a', cells: ['x', 'y'] }]}
        storeAs={KEY}
      />,
    );
    await userEvent.click(button('Filter by Product'));
    expect(button('Reset column widths').hasAttribute('disabled')).toBe(true);
    await userEvent.keyboard('{Escape}');

    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize column Qty' }), {
      key: 'ArrowRight',
    });
    expect(window.localStorage.getItem(KEY)).not.toBeNull();
    await userEvent.click(button('Filter by Product'));
    await userEvent.click(button('Reset column widths'));
    expect(window.localStorage.getItem(KEY)).toBeNull();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Reset column widths' })).toBeNull(),
    );
  });

  it('8: a number column’s example is the number one', async () => {
    draw(<ColumnMenu column="Days" formula={formula({ kind: 'number' })} />);
    await userEvent.click(button('Filter by Days'));
    expect(screen.getByText('Example: >0 or <0')).toBeTruthy();
  });
});
