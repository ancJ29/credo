import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { ROLES } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { DataTable } from './DataTable';
import { ColumnMenu, type ColumnFormula, type ColumnValues } from './ColumnMenu';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en.column;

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

  it('8: a sort is one icon, no menu: each press turns the order on to A to Z, Z to A, then none, and a hover names it', async () => {
    const change = vi.fn();
    const { rerender } = draw(<ColumnMenu column="Staff" sort={null} onSort={change} />);
    await userEvent.click(button('Sort by Staff'));
    expect(change).toHaveBeenLastCalledWith('up');
    expect(screen.queryByRole('menu')).toBeNull();

    rerender(<ColumnMenu column="Staff" sort="up" onSort={change} />);
    await userEvent.click(button('Sort by Staff (A → Z)'));
    expect(change).toHaveBeenLastCalledWith('down');

    rerender(<ColumnMenu column="Staff" sort="down" onSort={change} />);
    await userEvent.click(button('Sort by Staff (Z → A)'));
    expect(change).toHaveBeenLastCalledWith(null);
    expect(change).toHaveBeenCalledTimes(3);

    await userEvent.hover(button('Sort by Staff (Z → A)'));
    expect((await screen.findByRole('tooltip')).textContent).toBe('Sort by Staff (Z → A)');
  });

  it('8: on a phone a sort’s hover names nothing, its button keeping its name', async () => {
    atWidth('phone');
    draw(<ColumnMenu column="Staff" sort={null} onSort={vi.fn()} />);

    await userEvent.hover(button('Sort by Staff'));

    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('8: Enter and Space press the sort, and a sort without a handler is pressed harmlessly', async () => {
    const change = vi.fn();
    const { rerender } = draw(<ColumnMenu column="Staff" sort={null} onSort={change} />);
    button('Sort by Staff').focus();
    await userEvent.keyboard('{Enter}');
    expect(change).toHaveBeenLastCalledWith('up');
    await userEvent.keyboard(' ');
    expect(change).toHaveBeenCalledTimes(2);
    rerender(<ColumnMenu column="Staff" sort={null} />);
    await userEvent.click(button('Sort by Staff'));
    expect(change).toHaveBeenCalledTimes(2);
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

    await user.type(screen.getByRole('textbox', { name: 'Search values' }), 'PERM');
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
    await user.type(box, 'zzz');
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
    for (const line of ['Example: >=01/01/2025 and <01/01/2026', '= empty, <> not empty'])
      expect(screen.getByText(line, { normalizer: (text) => text })).toBeTruthy();
    const box = screen.getByRole('textbox', { name: words.formula });
    await userEvent.clear(box);
    await user.type(box, 'nonsense');
    await userEvent.click(button('Apply'));
    expect(screen.getByText('This formula is not understood')).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();

    await userEvent.clear(box);
    await user.type(box, '>5');
    expect(screen.queryByText('This formula is not understood')).toBeNull();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(apply).toHaveBeenLastCalledWith('>5');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: words.formula })).toBeNull());

    await userEvent.click(button('Filter by Day (filtered)'));
    await userEvent.clear(screen.getByRole('textbox', { name: words.formula }));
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
    await waitFor(() => expect(screen.queryByRole('textbox', { name: words.formula })).toBeNull());
  });

  it('8: a filter dropdown holds no width reset, even in a table with widths, and its Clear filter sits beside Apply, off while nothing is set', async () => {
    const widths = vi.fn();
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
        onWidths={widths}
      />,
    );
    await userEvent.click(button('Filter by Product'));
    expect(screen.queryByRole('button', { name: 'Reset column widths' })).toBeNull();
    expect(button('Clear filter').hasAttribute('disabled')).toBe(true);
    expect(button('Clear filter').nextElementSibling).toBe(button('Apply'));
  });

  it('8: a number column’s example is the number one', async () => {
    draw(<ColumnMenu column="Days" formula={formula({ kind: 'number' })} />);
    await userEvent.click(button('Filter by Days'));
    expect(screen.getByText('Example: >0 or <0')).toBeTruthy();
  });
});
