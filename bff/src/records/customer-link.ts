import { createHmac, hkdfSync, randomBytes } from 'node:crypto';
import {
  type Customer,
  LINK_MS,
  recordKeys,
  type StoredCustomerLink,
  storedCustomerLinkSchema,
  storedOf,
  trackingHandle,
  trackingOn,
} from '@credo/shared';
import { constantTimeEqual } from '../calling/constant-time';
import { CUSTOMER_LIST } from './lists';
import { parsed, rewrite, type TenantStorage } from './records';
import { readSettings } from './settings';
import { readWhole } from './whole';

/** The key a customer's link is made under, derived from the BFF's own service key with a purpose of its own. */
export const linkKeyFrom = (serviceKey: string) =>
  Buffer.from(hkdfSync('sha256', serviceKey, '', 'credo customer link', 32));

const keyOf = (storage: TenantStorage, customerId: string) =>
  recordKeys.tenant(storage.tenantId).customerLink(customerId);

const linkSchema = storedOf(storedCustomerLinkSchema);
const read = (found: { data: unknown }) => parsed(linkSchema, 'a customer’s link', found);

/** The secret of a link: never stored, made again from the record's generation each time it is shown or checked. */
const secretOf = (storage: TenantStorage, key: Buffer, customerId: string, generation: string) =>
  createHmac('sha256', key)
    .update(`${storage.tenantId}.${customerId}.${generation}`)
    .digest('base64url');

/** The customer's link, as its sender is given it: what follows `#`, and its end, moved to `LINK_DAYS` from now. A
 * link that holds is the same one again; an ended one, or none, is made anew, so that what was forwarded and ran
 * out stays shut. */
export async function giveLink(
  storage: TenantStorage,
  key: Buffer,
  customerId: string,
  now: number,
): Promise<{ handle: string; endsAt: number }> {
  const at = keyOf(storage, customerId);
  const link = await rewrite<{ data: unknown; tag: string } | null, StoredCustomerLink>(
    storage,
    at,
    () => storage.getRecord(at),
    (found) => {
      const held = found ? read(found) : null;
      const next = {
        generation:
          held && held.endsAt > now ? held.generation : randomBytes(16).toString('base64url'),
        endsAt: now + LINK_MS,
      };
      return { next, answer: next };
    },
    'the customer’s link record moved on every attempt to write it',
  );
  const secret = secretOf(storage, key, customerId, link.generation);
  return { handle: `${customerId}.${secret}`, endsAt: link.endsAt };
}

/** The link turned off: nothing opens with it, and the next one is another. */
export async function removeLink(storage: TenantStorage, customerId: string) {
  await storage.removeRecord(keyOf(storage, customerId));
}

/** The customer a link opens, or null: its secret right and not ended, the company giving links, and the customer
 * still in the list. The customer is named by nothing else in the call. */
export async function customerOfLink(
  storage: TenantStorage,
  key: Buffer,
  handle: unknown,
  now: number,
): Promise<Customer | null> {
  const given = typeof handle === 'string' ? trackingHandle(handle) : null;
  if (!given) return null;
  const found = await storage.getRecord(keyOf(storage, given.customerId));
  if (!found) return null;
  const link = read(found);
  const secret = secretOf(storage, key, given.customerId, link.generation);
  if (!constantTimeEqual(Buffer.from(given.secret), Buffer.from(secret)) || link.endsAt <= now)
    return null;
  const config = (await readSettings(storage))?.part('config')?.record;
  if (!config || !trackingOn(config)) return null;
  const { records } = await readWhole(storage, CUSTOMER_LIST);
  return records.find(({ record }) => record.id === given.customerId)?.record ?? null;
}
