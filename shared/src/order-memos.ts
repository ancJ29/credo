import { z } from 'zod';
import { idSchema } from './ids';
import { noteSchema, type OrderMemo } from './orders';
import { type Plain, walked } from './walked';

/** The rules of an order's memos, for the back end, the fake and the page. A memo's own shape stands with the
 * order's in `orders.ts`, whose day's list holds it. */

/** How long after a memo is written its writer may still delete it. */
export const MEMO_DELETE_MS = 5 * 60_000;

/** What the back end marks a refusal with: the company keeps no memos, the order holds the most, or the time
 * to delete has passed. */
export const MEMOS_OFF = 'memos-off';
export const MEMOS_FULL = 'memos-full';
export const MEMO_LATE = 'memo-late';

/** A memo as the page asks for it to be written. */
export const memoRequestSchema = z.strictObject({ id: idSchema, text: noteSchema });
export type MemoRequest = z.infer<typeof memoRequestSchema>;

/** Whether the person (`null`: the owner's account with no person) may delete the memo at `now`: its writer
 * alone, up to {@link MEMO_DELETE_MS} after it was written. */
export const mayDelete = (memo: OrderMemo, personId: string | null, now: number) =>
  memo.by.id === personId && now - memo.at <= MEMO_DELETE_MS;

/** A day's list entry without its memos. */
const bare = (entry: Plain): Plain => {
  if (!('memos' in entry && 'v' in entry && 'record' in entry)) return entry;
  const { memos: _memos, ...rest } = entry;
  return rest;
};

/**
 * What a person is sent of `value`: every entry of a day's orders in it (however deep, in a write's answer or a
 * conflict's current record) without its memos, where they may not see orders (`sent` false). Else `value`
 * itself.
 */
export function withoutMemos<T>(value: T, sent: boolean): T {
  return sent ? value : (walked(value, bare) as T);
}
