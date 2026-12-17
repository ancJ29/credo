import { documentNumberingSchema, GIVEN_MAX, recordKeys } from '@credo/shared';
import { parsed, rewrite, type TenantStorage } from './records';

/** The numbering record as it stands, and the tag it was read at (none before the first number). */
async function readNumbering(storage: TenantStorage) {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).documentNumbering);
  const held = found
    ? parsed(documentNumberingSchema, 'the numbering', found)
    : { orders: 0, requests: 0 };
  return { tag: found?.tag ?? null, held };
}

/** The next number of a kind, raised in the numbering record over the tag it was read at before
 * any record carries it; a record that moved is read again, a few times at most (503). A number
 * lost to a failed write is never given again. An order's add has the number it was given kept with its
 * id and day, in the same write, the last `GIVEN_MAX` of them: so one id has one number for good, and an
 * id seen again, by a retry or by a press at the same moment, is given what it was. */
export async function nextNumber(
  storage: TenantStorage,
  kind: 'orders' | 'requests',
  add?: { id: string; day: string },
) {
  return await rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).documentNumbering,
    () => readNumbering(storage),
    ({ held }) => {
      const standing = add && held.given?.find(({ id }) => id === add.id);
      if (standing) return { answer: standing };
      const number = held[kind] + 1;
      const given = add && [...(held.given ?? []), { ...add, number }].slice(-GIVEN_MAX);
      return {
        next: { ...held, [kind]: number, ...(given ? { given } : {}) },
        answer: { number },
      };
    },
    'the numbering moved on each of its tries',
  );
}
