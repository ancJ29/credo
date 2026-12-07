import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
import { RecordSections } from '../components/organisms/SectionCard';
import { PersonPermissions } from './PersonPermissions';

const drawn = (editing: boolean) =>
  draw(
    <RecordSections editing={editing}>
      <PersonPermissions
        own={{}}
        below={[{ 'staff.canView': true }]}
        from={{ department: { name: 'Office', layer: { 'staff.canView': true } }, position: null }}
        fields={[]}
        busy={false}
        onChange={vi.fn()}
        onUndo={vi.fn()}
        onSave={vi.fn()}
        editing={editing}
      />
    </RecordSections>,
  );

describe('PersonPermissions on a phone', () => {
  it('reads each permission as its name and its state with its source, no choice, until the record edits', async () => {
    atWidth('phone');
    drawn(false);
    // a folded area holds nothing a test can find, so the area is unfolded first
    await userEvent.click(
      within(
        screen.getByRole('heading', {
          level: 3,
          name: new RegExp(`^${words.permissions.area.staff}`),
        }),
      ).getByRole('button'),
    );

    expect(screen.getByText(words.permissions.staff_canView)).toBeTruthy();
    expect(screen.getAllByText(words.permissions.allowed).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(words.permissions.fromDepartment.replace('{{name}}', 'Office')).length,
    ).toBeGreaterThan(0);
    // a folded area keeps its content in the tree, hidden: look at the hidden too
    expect(screen.queryAllByRole('radio', { hidden: true })).toHaveLength(0);
  });

  it('draws the three-way choice of every permission while the record edits', () => {
    atWidth('phone');
    drawn(true);

    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
  });

  it('says which icon is which once above the areas while the record edits, and not before', () => {
    atWidth('phone');
    const { unmount } = drawn(false);
    expect(screen.queryAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(0);
    unmount();
    drawn(true);
    expect(screen.getAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(1);
  });

  it('keeps the choices on a PC, editing or not', () => {
    drawn(false);

    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
  });
});
