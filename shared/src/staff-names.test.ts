import { describe, expect, it } from 'vitest';
import { nameStaffRequestSchema, STAFF_NAMES_MAX } from './staff-names';

const id = (n: number) => String(n).padStart(26, '0');
const named = (n: number) => ({ id: id(n), name: `Người ${n}` });

describe('the quick naming request', () => {
  it('holds one person once, and refuses the same person twice in one call', () => {
    expect(nameStaffRequestSchema.safeParse({ names: [named(1), named(2)] }).success).toBe(true);
    expect(nameStaffRequestSchema.safeParse({ names: [named(1), named(1)] }).success).toBe(false);
  });

  it('holds none, and more than the most, as no request', () => {
    expect(nameStaffRequestSchema.safeParse({ names: [] }).success).toBe(false);
    const most = Array.from({ length: STAFF_NAMES_MAX }, (_, at) => named(at + 1));
    expect(nameStaffRequestSchema.safeParse({ names: most }).success).toBe(true);
    expect(
      nameStaffRequestSchema.safeParse({ names: [...most, named(STAFF_NAMES_MAX + 1)] }).success,
    ).toBe(false);
  });
});
