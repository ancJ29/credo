import { describe, expect, it } from 'vitest';
import { groupsShown } from './paging';

const groups = [
  { key: 'a', title: 'A · 2', rows: [1, 2] },
  { key: 'b', title: 'B · 2', rows: [3, 4] },
];

describe('groupsShown', () => {
  it('cuts the groups’ rows at the count, in the groups’ order, a group keeping its title', () => {
    expect(groupsShown(groups, 3)).toEqual([groups[0], { ...groups[1], rows: [3] }]);
    expect(groupsShown(groups, 10)).toEqual(groups);
  });

  it('drops a group whose rows all lie past the cut, and every group at a count of none', () => {
    expect(groupsShown(groups, 2)).toEqual([groups[0]]);
    expect(groupsShown(groups, 0)).toEqual([]);
  });
});
