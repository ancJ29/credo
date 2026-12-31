import { describe, expect, it } from 'vitest';
import { mayDelete, MEMO_DELETE_MS, memoRequestSchema, withoutMemos } from './order-memos';
import type { OrderMemo } from './orders';

const memo = (id: string | null): OrderMemo => ({
  id: '01JABCDEFGHJKMNPQRSTVWXYZ0',
  at: 1000,
  by: { id, code: null, name: 'Lê Thị Mỹ Duyên' },
  text: 'x',
});
const WRITER = '01JABCDEFGHJKMNPQRSTVWXYZ1';

describe('who may delete a memo', () => {
  it('is its writer, up to 5 minutes after it was written', () => {
    expect(MEMO_DELETE_MS).toBe(300_000);
    expect(mayDelete(memo(WRITER), WRITER, 1000 + MEMO_DELETE_MS)).toBe(true);
    expect(mayDelete(memo(WRITER), WRITER, 1001 + MEMO_DELETE_MS)).toBe(false);
  });

  it('is nobody else: the owner with no person wrote only the memos that name nobody', () => {
    expect(mayDelete(memo(WRITER), '01JABCDEFGHJKMNPQRSTVWXYZ2', 1000)).toBe(false);
    expect(mayDelete(memo(WRITER), null, 1000)).toBe(false);
    expect(mayDelete(memo(null), null, 1000)).toBe(true);
    expect(mayDelete(memo(null), WRITER, 1000)).toBe(false);
  });
});

describe('a memo asked for', () => {
  it('holds 1 to 500 characters, trimmed, with its line breaks', () => {
    const asked = (text: string) =>
      memoRequestSchema.safeParse({ id: '01JABCDEFGHJKMNPQRSTVWXYZ0', text });
    expect(asked('  \n ').success).toBe(false);
    expect(asked(' một\nhai ').data?.text).toBe('một\nhai');
    expect(asked('a'.repeat(500)).success).toBe(true);
    expect(asked('a'.repeat(501)).success).toBe(false);
  });
});

describe('what a person who may not see orders is sent', () => {
  const entry = { v: 'V', record: { id: 'a' }, memos: [memo(WRITER)] };

  it('is every entry without its memos, however deep', () => {
    const answer = { order: { ...entry, copy: 1 }, records: [entry], memos: 'a field of another' };
    expect(withoutMemos(answer, false)).toEqual({
      order: { v: 'V', record: { id: 'a' }, copy: 1 },
      records: [{ v: 'V', record: { id: 'a' } }],
      memos: 'a field of another',
    });
  });

  it('is the answer itself for who may', () => {
    expect(withoutMemos(entry, true)).toBe(entry);
  });
});
