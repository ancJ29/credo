import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TFunction } from 'i18next';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { BLANK, type Criteria, criteriaOf } from '../staffFilter';
import { anySet, cleared, StaffFilterChips, staffFilters } from './staffFilters';

const words = DICTIONARIES.en;
const bare = criteriaOf(new URLSearchParams());
const shown = {
  setup: DEMO_STAFF_SETUP,
  language: 'en' as const,
  columns: DEMO_STAFF_SETUP.customFields!.filter((field) => field.inList),
  drawn: [],
};
const filtersOf = (criteria: Partial<Criteria>, setup = DEMO_STAFF_SETUP) =>
  staffFilters(
    { ...bare, ...criteria },
    DEMO_EMPLOYEES,
    { ...shown, setup },
    ((key: string) => key) as TFunction,
  );

describe('the one list of the staff’s filters', () => {
  it('every filter but the status narrows, and one act clears them all', () => {
    expect(anySet(filtersOf({}))).toBe(false);
    expect(anySet(filtersOf({ status: 'inactive' }))).toBe(false);
    for (const one of [
      { department: DEMO_STAFF_SETUP.departments[0].id },
      { position: BLANK },
      { values: { contract: ['probation'] } },
      { formulas: { started: '>=01/01/2024' } },
    ])
      expect(anySet(filtersOf(one)), JSON.stringify(one)).toBe(true);

    const set: Criteria = {
      ...bare,
      q: 'lan',
      department: BLANK,
      position: BLANK,
      status: 'all',
      values: { contract: ['probation', BLANK] },
      formulas: { started: '>=01/01/2024' },
    };
    expect(cleared(filtersOf(set), set)).toEqual({
      department: '',
      position: '',
      values: {},
      formulas: {},
    });
  });

  it('a company with no department and no position has no filter of either', () => {
    const none = { ...DEMO_STAFF_SETUP, departments: [], positions: [] };
    expect(filtersOf({}, none).filter(({ by }) => by === 'unit')).toEqual([]);
  });

  it('a name’s order is a chip, and its remove takes the order away', async () => {
    const narrow = vi.fn();
    draw(<StaffFilterChips filters={[]} sort={{ by: 'name', down: false }} narrow={narrow} />);
    const name = words.column.sortedUp.replace('{{column}}', words.staff.colPerson);
    await userEvent.click(
      screen.getByRole('button', { name: words.staff.filterRemove.replace('{{name}}', name) }),
    );
    expect(narrow).toHaveBeenCalledWith({ sort: null });
  });
});
