import { PERMISSIONS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './i18n';
import { NEEDS, rightsBoxes } from './permissionLabels';

const translate = (language: 'vi' | 'en') => (key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (at, part) => (at as Record<string, unknown>)[part],
      DICTIONARIES[language],
    ) as string;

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

describe('rightsBoxes', () => {
  it.each(['vi', 'en'] as const)(
    'names each right by words that start with its short word, as the tick is read out (%s)',
    (language) => {
      const boxes = rightsBoxes(translate(language) as never);
      // the orders' rights: "Thêm" and "Sửa và xác nhận" start their names, as the other ticks' short words do
      const rights = boxes
        .filter(({ area }) => area === 'orders')
        .flatMap(({ first, second }) => [...first, ...second]);
      expect(rights).toHaveLength(PERMISSIONS.filter((id) => id.startsWith('orders.')).length);
      for (const { name, short } of rights)
        expect([short, name.startsWith(short)]).toEqual([short, true]);
    },
  );
});
