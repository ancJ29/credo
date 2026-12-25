import { clientCodeSchema } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { allCopies, copyOfCode } from './mapping';

describe('the mapping', () => {
  it('codes are valid and unique, and labels follow the walks rule', () => {
    const copies = allCopies();
    expect(copies).toHaveLength(6);
    expect(new Set(copies.map((c) => c.code)).size).toBe(copies.length);
    for (const copy of copies) {
      expect(clientCodeSchema.safeParse(copy.code).success).toBe(true);
      expect(copy.partner).toMatch(/^[a-z0-9-]{1,20}$/);
    }
    expect(new Set(copies.map((c) => c.partner))).toEqual(new Set(['p1', 'p2', 'p3']));
  });

  it('a code never shows a partner label, and is the company without marks and a number', () => {
    const labels = allCopies().map((c) => c.partner);
    const slug = (name: string) =>
      name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replaceAll(' ', '-');
    for (const copy of allCopies()) {
      for (const label of labels) expect(copy.code).not.toContain(label);
      expect(copy.code).toMatch(new RegExp(`^${slug(copy.company)}-[0-9]$`));
    }
  });

  it('two partners naming one client hold two copies of the same company', () => {
    const a = allCopies().filter((c) => c.client === 'A');
    expect(a).toHaveLength(3);
    expect(new Set(a.map((c) => c.code)).size).toBe(3);
    expect(new Set(a.map((c) => c.company)).size).toBe(1);
  });

  it('a code outside the mapping names no copy', () => {
    expect(copyOfCode('vat-lieu-quang-tin-dat-1')?.partner).toBe('p1');
    expect(copyOfCode('acme')).toBeUndefined();
  });
});
