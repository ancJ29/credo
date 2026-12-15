import {
  ATTEMPTS,
  DEFAULT_TIMEOUT_MS,
  FUNCTION_LIMIT_MS,
  recordKeys,
  storedSignInEmailSchema,
} from '@credo/shared';
import { parsed, type TenantStorage } from './records';
import { readEmployee } from './staff-list';

/** The longest a call can run: the function's limit and the store client's own wait. An email's claim
 * its person does not name back is a failed call's, to be taken over, only once it is older than this;
 * before that its call may still be about to write the person. */
export const ADD_MAX_MS = FUNCTION_LIMIT_MS + DEFAULT_TIMEOUT_MS;

/** What a claim of an email comes to: the tag of the record it wrote, or why it wrote
 * none. `taken`: the person who holds it names it back. `busy`: it may be a running call's, whose
 * person is not written yet, so it is neither taken nor free and is to be tried again. */
export type Claim = { tag: string } | 'taken' | 'busy';

/** Claims a key (an email's) for a person, before the person is written. What stands under the key
 * is judged by `standing`: the time its claim was made at, or `'taken'` where its person names it back.
 * A claim older than the longest a call runs is a failed call's, taken over with the tag it was read
 * at. */
async function claim(
  storage: TenantStorage,
  key: string,
  record: unknown,
  now: () => number,
  standing: (data: unknown) => Promise<number | 'taken'>,
): Promise<Claim> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const put = await storage.putRecord(key, record, null);
    if (put !== 'moved') return put;
    const found = await storage.getRecord(key);
    if (!found) continue;
    const at = await standing(found.data);
    if (at === 'taken') return 'taken';
    if (now() - at <= ADD_MAX_MS) return 'busy';
    const over = await storage.putRecord(key, record, found.tag);
    if (over !== 'moved') return over;
  }
  return 'busy';
}

/** Claims an email for a person, before their record holds it. */
export const claimEmail = (
  storage: TenantStorage,
  email: string,
  employeeId: string,
  now: () => number,
) =>
  claim(
    storage,
    recordKeys.tenant(storage.tenantId).signInEmail(email),
    { employeeId, at: now() },
    now,
    async (data) => {
      const held = parsed(storedSignInEmailSchema, 'an email', { data });
      const holder = await readEmployee(storage, held.employeeId);
      return holder?.email === email ? 'taken' : held.at;
    },
  );
