import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { PersonPermissions } from './PersonPermissions';

const drawn = (editing: boolean) =>
  draw(
    <PersonPermissions
      own={{}}
      below={[{ 'staff.canView': true }]}
      from={{ department: { name: 'Office', layer: { 'staff.canView': true } }, position: null }}
      changed={false}
      busy={false}
      onChange={vi.fn()}
      onUndo={vi.fn()}
      onSave={vi.fn()}
      editing={editing}
    />,
  );

describe('PersonPermissions on a phone', () => {
  it('reads each permission as its name and its state with its source, no choice, until the record edits', () => {
    atWidth('phone');
    drawn(false);

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('draws the three-way choice of every permission while the record edits', () => {
    atWidth('phone');
    drawn(true);

    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
  });

  it('keeps the choices on a PC, editing or not', () => {
    drawn(false);

    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
  });
});
