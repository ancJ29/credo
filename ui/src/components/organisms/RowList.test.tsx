import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { OpenableRow } from '../molecules/OpenableRow';
import { RowList } from './RowList';

const row = (name: string) => (
  <OpenableRow key={name} name={name} open={false} onToggle={vi.fn()} openLabel={`Edit ${name}`} />
);

describe('RowList', () => {
  it('draws its rows in order with a line between them, and the add act under them', async () => {
    const onAdd = vi.fn();
    draw(
      <RowList
        rows={[row('Kho'), row('Giao hang'), row('Ban hang')]}
        addLabel="Add"
        onAdd={onAdd}
        empty="None"
      />,
    );

    expect(
      screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Edit Kho', 'Edit Giao hang', 'Edit Ban hang']);
    expect(screen.getAllByRole('separator')).toHaveLength(2);
    expect(screen.queryByText('None')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('says so in place of its rows when it has none, and still offers the add', () => {
    draw(<RowList rows={[]} addLabel="Add" onAdd={vi.fn()} empty="None yet" />);

    expect(screen.getByText('None yet')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add' })).toBeDefined();
  });

  it('names the column of its rows ticks above them only when it is given the words', () => {
    const { rerender } = draw(
      <RowList rows={[row('Kho')]} addLabel="Add" onAdd={vi.fn()} empty="None" />,
    );
    expect(screen.queryByText('In the list')).toBeNull();

    rerender(
      <RowList
        rows={[row('Kho')]}
        addLabel="Add"
        onAdd={vi.fn()}
        empty="None"
        tickHead="In the list"
      />,
    );
    expect(screen.getByText('In the list')).toBeDefined();
  });

  it('draws no add where it is given no add label or no act, the rows and their lines as ever', () => {
    const { rerender } = draw(<RowList rows={[row('Kho')]} empty="None" />);
    expect(screen.getByRole('button', { name: 'Edit Kho' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();

    rerender(<RowList rows={[row('Kho')]} addLabel="Add" empty="None" />);
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    rerender(<RowList rows={[row('Kho')]} onAdd={vi.fn()} empty="None" />);
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
  });
});
