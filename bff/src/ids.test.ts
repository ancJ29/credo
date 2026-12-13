import { idSchema } from '@credo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from './ids';

afterEach(() => void vi.useRealTimers());

describe('The ids the back end makes', () => {
  it('a hundred of one millisecond are all different and in the order made, each in an id’s form', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 13) });
    const made = Array.from({ length: 100 }, () => newId());

    expect(new Set(made).size).toBe(100);
    expect([...made].sort()).toEqual(made);
    expect(new Set(made.map((id) => id.slice(0, 10))).size).toBe(1);
    expect(made.every((id) => idSchema.safeParse(id).success)).toBe(true);
  });
});
