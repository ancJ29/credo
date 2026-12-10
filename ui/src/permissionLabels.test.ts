import { PERMISSIONS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { NEEDS } from './permissionLabels';

describe('NEEDS', () => {
  it('has a line for every permission, and none needs itself or a permission outside the catalogue', () => {
    expect(Object.keys(NEEDS).sort()).toEqual([...PERMISSIONS].sort());
    for (const id of PERMISSIONS) {
      const need = NEEDS[id];
      expect(need).not.toBe(id);
      if (need !== null) expect(PERMISSIONS).toContain(need);
    }
  });
});
